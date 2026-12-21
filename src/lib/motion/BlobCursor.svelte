<!--
	BlobCursor: a liquid three.js blob that follows the pointer inside its parent, with a gooey
	tail, click splashes, drips and regrowth.

	Svelte 5 port of React Bits "BlobCursor" by David Haz (https://reactbits.dev), from
	`src/ts-default/Animations/BlobCursor/BlobCursor.tsx` + `BlobCursor.css` at DavidHDev/react-bits
	commit ed33ebe4. React Bits is licensed MIT + Commons Clause
	(https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md).

	Parity: every prop, default, clamp, constant, shader, physics step and the energy-based rAF sleep
	match upstream. `class`/`style` replace `className`/`style`. Prop changes re-run upstream's
	`apply()` live (material, color, hideCursor) without recreating the renderer; `blend` is a
	`style:` directive so a changing `style` prop cannot wipe it. Two load-time changes leave the
	output alone: no frame draws before `renderer.compileAsync` has linked every program it needs
	(shadow pass included, again after any settings change), and the PMREM environment is
	baked only once a physical material is in use (`ink` never needs it).

	Additive props: `cursorTarget` is the element whose `style.cursor` `hideCursor` sets to `none`
	(default: the root's parent, as upstream; changing it while hidden restores the old element
	first). `attach` is a selector of goo targets (`goo-targets.ts`): the head bridges to the nearest
	through a smooth union in the same SDF field, and every target near it is carved out, so the
	liquid flows behind them up to their edges. `toneMapped={false}` paints `ink` in exactly `color`.
	`hotspot="top-left"` rests the head down-right of the pointer, so the pointer sits on its rim and
	what it is about to click stays uncovered.
	One additive output: every rendered frame publishes the head (viewport px centre and radius, and
	its on-screen colour) to `cursor-head.ts`.
	Props, settings, constants and shaders live in `blob-cursor.ts`.
-->
<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import * as THREE from 'three';
	import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
	import {
		CORE,
		acesFilmic,
		DROP_LIFE,
		HEAD_BLEND,
		HEAD_RADIUS,
		HOTSPOT_LEAD,
		INTERACTIVE,
		MAX_DROPS,
		MAX_PARTS,
		MAX_TRAIL,
		SURFACE,
		clamp,
		createBody,
		mix,
		resolveSettings,
		sculpt
	} from './blob-cursor.ts';
	import type { BlobCursorProps, Body, Drop, Part } from './blob-cursor.ts';
	import { cursorHead } from './cursor-head.ts';
	import { GOO_BLEND, GOO_MAX, GOO_POLAR, GOO_REACH, GOO_SEGS, GooTracker } from './goo-targets.ts';
	import { prefersReducedMotion } from './preferences.ts';

	let props: BlobCursorProps = $props();

	/** Upstream's `settingsRef`: the per-frame code reads the current value. */
	const settings = $derived(resolveSettings(props));

	/**
	 * Upstream's mount effect. It reads no reactive state synchronously, so it runs once per root;
	 * prop changes reach the scene through the nested `$effect(apply)` (upstream's `applyRef`).
	 */
	const blobCursor: Attachment<HTMLDivElement> = (root) => {
		let renderer: THREE.WebGLRenderer;
		try {
			renderer = new THREE.WebGLRenderer({
				alpha: true,
				antialias: true,
				premultipliedAlpha: true
			});
		} catch {
			return undefined;
		}
		renderer.setClearColor(0x000000, 0);
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = 1;
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = THREE.VSMShadowMap;
		renderer.shadowMap.autoUpdate = true;
		const canvas = renderer.domElement;
		canvas.className = 'blob-cursor-canvas';
		canvas.setAttribute('aria-hidden', 'true');
		root.appendChild(canvas);

		const scene = new THREE.Scene();
		// Image-based lighting reaches only the physical materials, so the PMREM bake (its own
		// synchronous shader compiles and dozens of passes) waits until one is in use: `ink` (flat)
		// never pays for it.
		let environment: THREE.WebGLRenderTarget | undefined;
		const bakeEnvironment = () => {
			if (environment) return;
			const pmrem = new THREE.PMREMGenerator(renderer);
			environment = pmrem.fromScene(new RoomEnvironment(), 0.03);
			pmrem.dispose();
			scene.environment = environment.texture;
		};
		scene.environmentRotation.set(-0.9, 0.35, 0);

		const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 6000);
		camera.position.set(0, 0, 2000);

		const key = new THREE.DirectionalLight(0xffffff, 1.4);
		key.castShadow = true;
		key.shadow.mapSize.set(2048, 2048);
		key.shadow.radius = 14;
		key.shadow.blurSamples = 20;
		key.shadow.bias = -0.0004;
		scene.add(key, key.target);

		const field = {
			blobSeg: { value: new Float32Array(MAX_PARTS * 4) },
			blobInfo: { value: new Float32Array(MAX_PARTS * 4) },
			blobCount: { value: 0 },
			blobHeadEnd: { value: 0 },
			blobTubeEnd: { value: 0 },
			blobJoin: { value: 0 },
			blobLift: { value: 1 },
			blobTop: { value: 1 },
			blobRef: { value: 1 },
			blobDepth: {
				value: new THREE.Vector2(
					(camera.position.z - camera.near) / (camera.far - camera.near),
					1 / (camera.far - camera.near)
				)
			},
			blobGoo: { value: new Float32Array(GOO_MAX * 4) },
			blobGooInfo: { value: new Float32Array(GOO_MAX * 4) },
			blobGooCount: { value: 0 },
			blobGooPolar: { value: new Float32Array(GOO_POLAR) },
			blobGooPolarCount: { value: 0 },
			blobGooSegs: { value: new Float32Array(GOO_SEGS * 4) },
			blobGooSegCount: { value: 0 },
			blobGooSegRadius: { value: 0 }
		};
		const coat = (shader: THREE.WebGLProgramParametersWithUniforms) =>
			sculpt(shader, field, SURFACE);
		const blobPhysical = new THREE.MeshPhysicalMaterial({ transparent: true });
		const blobFlat = new THREE.MeshBasicMaterial({ transparent: true });
		blobPhysical.onBeforeCompile = coat;
		blobFlat.onBeforeCompile = coat;
		const cast = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
		cast.onBeforeCompile = (shader) =>
			sculpt(shader, field, 'if (blobShape(vBlobSpot, 0.0).x > 0.0) discard;');
		const sprayPhysical = new THREE.MeshPhysicalMaterial();
		const sprayFlat = new THREE.MeshBasicMaterial();
		const blob = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(
			new THREE.PlaneGeometry(1, 1),
			blobPhysical
		);
		blob.castShadow = true;
		blob.frustumCulled = false;
		blob.customDepthMaterial = cast;
		scene.add(blob);

		const ground = new THREE.Mesh(
			new THREE.PlaneGeometry(1, 1),
			new THREE.ShadowMaterial({ opacity: 0.22 })
		);
		ground.receiveShadow = true;
		scene.add(ground);

		const sphere = new THREE.SphereGeometry(1, 32, 24);
		const spray = new THREE.InstancedMesh<THREE.SphereGeometry, THREE.Material>(
			sphere,
			sprayPhysical,
			MAX_DROPS
		);
		spray.castShadow = true;
		spray.frustumCulled = false;
		spray.count = 0;
		scene.add(spray);

		// `compileAsync` walks the main pass only. The shadow pass draws every caster (and, under VSM,
		// the receiving ground) with a depth material into a render target: the blob with `cast`, the
		// drops and the ground with three's internal `MeshDepthMaterial`, whose programs these fresh
		// ones share (same cache key). Compiled against `shadowTarget`, as that pass renders them.
		const shadowTarget = new THREE.WebGLRenderTarget(1, 1);
		const dropDepth = new THREE.MeshDepthMaterial();
		const groundDepth = new THREE.MeshDepthMaterial();
		const dropProxy = new THREE.InstancedMesh(sphere, dropDepth, 1);
		const shadowPass = new THREE.Scene().add(
			new THREE.Mesh(blob.geometry, cast),
			dropProxy,
			new THREE.Mesh(ground.geometry, groundDepth)
		);
		/**
		 * Links every program the next frame can draw off the main thread
		 * (`KHR_parallel_shader_compile`); programs already linked resolve at once. A synchronous
		 * compile inside `render` would block a frame for hundreds of ms, under whatever the
		 * visitor clicks then. The main pass goes first: compiling sets up the lights state the
		 * shadow pass then keys its programs on.
		 */
		const warm = () => {
			const passes = [renderer.compileAsync(scene, camera)];
			renderer.setRenderTarget(shadowTarget);
			passes.push(renderer.compileAsync(shadowPass, key.shadow.camera, scene));
			renderer.setRenderTarget(null);
			return Promise.all(passes);
		};
		const placement = new THREE.Matrix4();
		const spin = new THREE.Quaternion();
		const stretchAxis = new THREE.Vector3();
		const xAxis = new THREE.Vector3(1, 0, 0);
		const spot = new THREE.Vector3();
		const extent = new THREE.Vector3();

		const reducedMotion = prefersReducedMotion();
		const view = { width: 1, height: 1 };
		const pointer = { x: 0, y: 0, inside: false, down: false, hover: false, seen: false };
		const anchor = createBody();
		const core = Array.from({ length: CORE }, (_, i) => ({
			...createBody(),
			spread: i / (CORE - 1),
			angle: (i / CORE) * Math.PI * 2,
			shape: 0,
			tx: 0,
			ty: 0,
			grow: 1
		}));
		const chain = Array.from({ length: MAX_TRAIL }, createBody);
		const drops: Drop[] = [];
		const swell = { value: 0, velocity: 0 };
		const mass = { value: 1, wait: 0 };
		const seeds = Array.from({ length: 4 }, () => Math.random() * Math.PI * 2);
		let clock = Math.random() * 60;
		let dripping = 0;
		let raf = 0;
		let last = 0;
		let alive = true;
		/** No frame while `warm` runs for the current settings (see `apply`). */
		let ready = false;
		let warmRun = 0;
		let calm = 0;
		// Upstream's `restoreCursor` closure, split so a changed `cursorTarget` can be detected.
		let cursorHost: HTMLElement | null = null;
		let cursorBefore = '';
		let scanDue = false;

		const restoreCursor = () => {
			if (!cursorHost) return;
			cursorHost.style.cursor = cursorBefore;
			cursorHost = null;
		};

		let resizePending = false;
		const applyResize = () => {
			view.width = Math.max(1, root.clientWidth);
			view.height = Math.max(1, root.clientHeight);
			renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
			renderer.setSize(view.width, view.height, false);
			camera.left = -view.width / 2;
			camera.right = view.width / 2;
			camera.top = view.height / 2;
			camera.bottom = -view.height / 2;
			camera.updateProjectionMatrix();
			const reach = Math.max(view.width, view.height) * 0.75;
			const frustum = key.shadow.camera;
			frustum.left = -reach;
			frustum.right = reach;
			frustum.top = reach;
			frustum.bottom = -reach;
			frustum.near = 1;
			frustum.far = reach * 6;
			frustum.updateProjectionMatrix();
			ground.scale.set(view.width * 1.5, view.height * 1.5, 1);
		};

		const resize = () => {
			resizePending = true;
			start();
		};

		const apply = () => {
			const s = settings;
			const tint = new THREE.Color();
			try {
				tint.set(s.color);
			} catch {
				tint.set('#ffffff');
			}
			for (const physical of [blobPhysical, sprayPhysical]) {
				physical.color.copy(tint);
				physical.metalness = 0;
				physical.roughness = 0.2;
				physical.clearcoat = 0;
				physical.clearcoatRoughness = 0;
				physical.iridescence = 0;
				physical.envMapIntensity = 1;
				if (s.material === 'chrome') {
					physical.metalness = 1;
					physical.roughness = mix(0.3, 0.04, s.shine);
					physical.envMapIntensity = mix(0.9, 1.3, s.shine);
				} else if (s.material === 'jelly') {
					physical.roughness = mix(0.5, 0.18, s.shine);
					physical.clearcoat = 1;
					physical.clearcoatRoughness = mix(0.25, 0.02, s.shine);
					physical.envMapIntensity = mix(0.5, 0.9, s.shine);
				} else if (s.material === 'pearl') {
					physical.metalness = 0.35;
					physical.roughness = mix(0.4, 0.1, s.shine);
					physical.clearcoat = 1;
					physical.clearcoatRoughness = 0.05;
					physical.iridescence = 1;
					physical.iridescenceIOR = 1.75;
					physical.iridescenceThicknessRange = [240, 820];
					physical.envMapIntensity = 1.15;
				}
				physical.needsUpdate = true;
			}
			blobFlat.color.copy(tint);
			sprayFlat.color.copy(tint);
			const toneMapped = props.toneMapped !== false;
			for (const flat of [blobFlat, sprayFlat]) {
				if (flat.toneMapped === toneMapped) continue;
				flat.toneMapped = toneMapped;
				flat.needsUpdate = true;
			}
			const ink = s.material === 'ink';
			cursorHead.color =
				ink && toneMapped
					? new THREE.Color(
							...acesFilmic(tint.r, tint.g, tint.b, renderer.toneMappingExposure)
						).getStyle()
					: tint.getStyle();
			if (!ink) bakeEnvironment();
			blob.material = ink ? blobFlat : blobPhysical;
			spray.material = ink ? sprayFlat : sprayPhysical;
			ground.material.opacity = 0.22;
			// Settings can switch programs (another material, tone mapping, the environment baked
			// above): hold frames until they are linked. Unchanged programs resolve at once.
			ready = false;
			const run = ++warmRun;
			void warm().then(() => {
				if (run !== warmRun) return;
				ready = true;
				start();
			});
			const host = props.cursorTarget ?? root.parentElement;
			if (cursorHost && (!s.hideCursor || cursorHost !== host)) restoreCursor();
			if (s.hideCursor && host && !cursorHost) {
				cursorBefore = host.style.cursor;
				host.style.cursor = 'none';
				cursorHost = host;
			}
			start();
		};

		const place = (x: number, y: number) => {
			for (const body of [anchor, ...core, ...chain]) {
				body.x = x;
				body.y = y;
				body.vx = 0;
				body.vy = 0;
			}
		};

		const locate = (event: PointerEvent) => {
			const rect = root.getBoundingClientRect();
			const x = event.clientX - rect.left;
			const y = event.clientY - rect.top;
			return { x, y, inside: x >= 0 && y >= 0 && x <= rect.width && y <= rect.height };
		};

		const onMove = (event: PointerEvent) => {
			if (event.pointerType === 'touch' && !pointer.down) return;
			const spot = locate(event);
			if (spot.inside && (!pointer.inside || !pointer.seen) && swell.value < 0.05)
				place(spot.x, spot.y);
			pointer.x = spot.x;
			pointer.y = spot.y;
			pointer.inside = spot.inside;
			pointer.seen = true;
			const target = event.target instanceof Element ? event.target : null;
			pointer.hover = spot.inside && !!target?.closest(INTERACTIVE);
			scanDue = true;
			start();
		};

		/** Boxes moved (a scroll) or targets came on or off screen: look for targets again. */
		const rescan = () => {
			if (!props.attach) return;
			scanDue = true;
			start();
		};
		const goo = new GooTracker(rescan);

		/** This frame's goo targets (`goo.slots`); returns how much the attach strengths moved. */
		const updateGoo = (dt: number) => {
			const selector = props.attach;
			if (!selector) {
				goo.clear();
				return 0;
			}
			const s = settings;
			const box = root.getBoundingClientRect();
			const visible = pointer.inside && pointer.seen;
			if (!visible) goo.forget();
			else if (scanDue) {
				goo.scan(selector, box.left + pointer.x, box.top + pointer.y, (s.size / 2) * GOO_REACH);
			}
			scanDue = false;
			const head = visible ? (s.size / 2) * Math.max(swell.value, 0) * Math.cbrt(mass.value) : 0;
			return goo.update(
				box.left + pointer.x,
				box.top + pointer.y,
				box.left + anchor.x,
				box.top + anchor.y,
				head,
				dt
			);
		};

		const burst = () => {
			const s = settings;
			const radius = (s.size / 2) * Math.cbrt(mass.value);
			for (const ball of core) {
				const angle = Math.random() * Math.PI * 2;
				const push = radius * mix(4, 9, Math.random()) * mix(0.6, 1.2, s.wobble);
				ball.vx += Math.cos(angle) * push;
				ball.vy += Math.sin(angle) * push;
			}
			if (!s.splash) return;
			const size = mix(0.12, 0.42, s.splashSize);
			const speed = mix(320, 1600, s.splashSpeed);
			const offset = Math.random() * Math.PI * 2;
			const fresh: Drop[] = [];
			let lost = 0;
			for (let i = 0; i < s.splashCount; i++) {
				const angle =
					offset +
					(i / s.splashCount) * Math.PI * 2 +
					(Math.random() - 0.5) * (Math.PI / s.splashCount);
				const grain = Math.random();
				const pace = speed * mix(1.3, 0.75, grain) * mix(0.85, 1.15, Math.random());
				const r = (s.size / 2) * size * mix(0.65, 1.3, grain);
				const vx = Math.cos(angle) * pace + anchor.vx * 0.4;
				const vy = Math.sin(angle) * pace + anchor.vy * 0.4;
				lost += Math.pow(r / (s.size / 2), 3);
				fresh.push({
					x: anchor.x + Math.cos(angle) * radius * 0.35,
					y: anchor.y + Math.sin(angle) * radius * 0.35,
					vx,
					vy,
					cx: vx * 0.45,
					cy: vy * 0.45,
					r,
					share: 0,
					age: 0,
					life: DROP_LIFE,
					drag: 0.6,
					free: false,
					sink: -1
				});
			}
			const before = mass.value;
			mass.value = Math.max(0.2, before - clamp(lost * 2.4, 0.25, 0.7));
			mass.wait = 0.28;
			for (const drop of fresh) {
				drop.share = ((before - mass.value) * Math.pow(drop.r / (s.size / 2), 3)) / lost;
				if (drops.length >= MAX_DROPS) drops.shift();
				drops.push(drop);
			}
		};

		const onDown = (event: PointerEvent) => {
			const spot = locate(event);
			if (!spot.inside) return;
			if (event.pointerType === 'touch' && swell.value < 0.05) place(spot.x, spot.y);
			pointer.x = spot.x;
			pointer.y = spot.y;
			pointer.inside = true;
			pointer.seen = true;
			pointer.down = true;
			swell.velocity -= 2;
			if (!reducedMotion) burst();
			start();
		};

		const onUp = (event: PointerEvent) => {
			if (!pointer.down) return;
			pointer.down = false;
			swell.velocity += 1.2;
			if (event.pointerType === 'touch') pointer.inside = false;
			start();
		};

		const onLeave = (event: PointerEvent) => {
			if (event.relatedTarget) return;
			pointer.inside = false;
			pointer.down = false;
			start();
		};

		const onBlur = () => {
			pointer.inside = false;
			pointer.down = false;
			start();
		};

		const integrate = (
			body: Body,
			tx: number,
			ty: number,
			stiffness: number,
			damping: number,
			h: number,
			frameX = 0,
			frameY = 0
		) => {
			body.vx += ((tx - body.x) * stiffness - (body.vx - frameX) * damping) * h;
			body.vy += ((ty - body.y) * stiffness - (body.vy - frameY) * damping) * h;
			body.x += body.vx * h;
			body.y += body.vy * h;
		};

		const step = (dt: number) => {
			const s = settings;
			const radius = s.size / 2;
			const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
			const h = dt / steps;
			const anchorStiffness = reducedMotion ? 2400 : mix(1200, 160, s.lag);
			const coreStiffness = mix(900, 260, s.lag);
			const linkStiffness = mix(30000, 1500, s.stretch);
			const linkDamping = 2 * Math.sqrt(linkStiffness) * mix(0.95, 0.65, s.wobble);
			const bounce = mix(0.95, 0.4, s.wobble);
			const visible = pointer.inside && pointer.seen;
			const swellTarget = visible ? (pointer.down ? 0.86 : pointer.hover ? 1.3 : 1) : 0;
			// The head's live radius scales the lead, so its rim stays on the pointer as it swells,
			// shrinks on a press and regrows after a splash.
			const lead = props.hotspot === 'top-left' ? radius * HOTSPOT_LEAD : 0;

			if (!reducedMotion) clock += dt * 4 * Math.pow(s.morphSpeed, 1.5);
			const bend = s.morph * (0.6 + 0.4 * Math.sin(clock * 0.71 + seeds[0]));
			const bendAngle = clock * 0.23 + seeds[1];
			const fold = s.morph * 0.8 * (0.5 + 0.5 * Math.sin(clock * 0.53 + seeds[2]));
			const foldAngle = seeds[3] - clock * 0.17;
			let strain = 0;
			for (const ball of core) {
				ball.shape =
					bend * Math.cos(2 * (ball.angle - bendAngle)) +
					fold * Math.cos(3 * (ball.angle - foldAngle));
				strain += (ball.shape * ball.shape) / CORE;
			}
			const hold = 1 / (1 + 0.3 * strain);
			for (const ball of core) {
				const out = radius * clamp(0.14 + 0.75 * ball.shape, 0, 0.8) * hold;
				ball.tx = Math.cos(ball.angle) * out;
				ball.ty = Math.sin(ball.angle) * out;
				ball.grow = (1 + 0.35 * ball.shape) * hold;
			}

			for (let i = 0; i < steps; i++) {
				const offset = lead * Math.max(swell.value, 0) * Math.cbrt(mass.value);
				integrate(
					anchor,
					pointer.x + offset,
					pointer.y + offset,
					anchorStiffness,
					2 * Math.sqrt(anchorStiffness) * 0.9,
					h
				);
				for (const ball of core) {
					const k = coreStiffness * mix(1.3, 0.7, ball.spread);
					integrate(
						ball,
						anchor.x + ball.tx,
						anchor.y + ball.ty,
						k,
						2 * Math.sqrt(k) * bounce,
						h,
						anchor.vx,
						anchor.vy
					);
				}
				for (let c = 0; c < s.trail; c++) {
					const leader = c > 0 ? chain[c - 1] : anchor;
					integrate(chain[c], leader.x, leader.y, linkStiffness, linkDamping, h);
				}
				const fall = s.splashGravity * 2200;
				const inward = 1 - Math.exp(-18 * h);
				for (const drop of drops) {
					drop.age += h;
					if (drop.sink >= 0) {
						const sunk = Math.min(1, drop.sink + h / 0.14);
						mass.value = Math.min(1.35, mass.value + drop.share * (sunk - drop.sink));
						drop.sink = sunk;
						drop.x += (anchor.x - drop.x) * inward;
						drop.y += (anchor.y - drop.y) * inward;
						continue;
					}
					const ease = Math.exp(-drop.drag * h);
					drop.vx = drop.cx + (drop.vx - drop.cx) * ease;
					drop.vy = drop.cy + (drop.vy - drop.cy) * ease + fall * h;
					drop.x += drop.vx * h;
					drop.y += drop.vy * h;
				}
				swell.velocity +=
					((swellTarget - swell.value) * 300 -
						swell.velocity * 2 * Math.sqrt(300) * mix(0.8, 0.38, s.wobble)) *
					h;
				swell.value += swell.velocity * h;
				if (swell.value < 0) {
					swell.value = 0;
					swell.velocity = Math.max(0, swell.velocity);
				}
			}

			const body = radius * Math.max(swell.value, 0) * Math.cbrt(mass.value);
			const touching = (drop: Drop, bodies: Body[]) =>
				bodies.some(
					(part) =>
						part.size > 0 && Math.hypot(drop.x - part.x, drop.y - part.y) < part.size + drop.r * 0.9
				);
			const tail = s.trail > 0 ? chain[s.trail - 1] : core[CORE - 1];
			const rush = Math.hypot(anchor.vx, anchor.vy);
			if (visible && !reducedMotion)
				dripping += dt * s.drip * 26 * clamp((rush - 600) / 1800, 0, 1);
			while (dripping >= 1) {
				dripping -= 1;
				const r = radius * mix(0.07, 0.17, Math.random());
				if (Math.hypot(tail.x - anchor.x, tail.y - anchor.y) < body + r * 2) continue;
				const share = Math.pow(r / radius, 3) * 2.4;
				mass.value = Math.max(0.2, mass.value - share);
				if (drops.length >= MAX_DROPS) drops.shift();
				drops.push({
					x: tail.x + (Math.random() - 0.5) * r,
					y: tail.y + (Math.random() - 0.5) * r,
					vx: tail.vx * 0.2,
					vy: tail.vy * 0.2,
					cx: 0,
					cy: 0,
					r,
					share,
					age: 0,
					life: mix(2.5, 4, Math.random()),
					drag: 9,
					free: true,
					sink: -1
				});
			}
			for (let i = drops.length - 1; i >= 0; i--) {
				const drop = drops[i];
				if (
					drop.free &&
					drop.sink < 0 &&
					drop.age > 0.3 &&
					swell.value > 0.05 &&
					(touching(drop, core) || touching(drop, chain))
				) {
					drop.sink = 0;
					const kick = Math.min(0.5, drop.share * 4);
					for (const ball of core) {
						ball.vx += (drop.vx - anchor.vx) * kick;
						ball.vy += (drop.vy - anchor.vy) * kick;
					}
				}
				const margin = drop.r * 3;
				const outside =
					drop.x < -margin ||
					drop.y < -margin ||
					drop.x > view.width + margin ||
					drop.y > view.height + margin;
				if (outside || drop.sink >= 1 || drop.age > drop.life) drops.splice(i, 1);
			}
			if (mass.wait > 0) mass.wait -= dt;
			else mass.value += (1 - mass.value) * (1 - Math.exp(-dt * mix(0.9, 6, s.regrow)));
		};

		const build = () => {
			const s = settings;
			const full = (s.size / 2) * Math.max(swell.value, 0);
			const radius = full * Math.cbrt(mass.value);
			const present = radius >= 0.5;
			if (present) {
				const box = root.getBoundingClientRect();
				cursorHead.x = box.left + anchor.x;
				cursorHead.y = box.top + anchor.y;
				cursorHead.r = radius;
			} else cursorHead.r = 0;
			let bridge = 0;
			const gooBox = field.blobGoo.value;
			const gooInfo = field.blobGooInfo.value;
			let polar = false;
			let strokes = false;
			if (goo.slots.length > 0) {
				const box = root.getBoundingClientRect();
				goo.slots.forEach(({ shape, strength }, i) => {
					const k = GOO_BLEND * radius * strength;
					bridge = Math.max(bridge, k);
					// One polar outline (the portrait) and one strokes shape (the error digits) per frame;
					// any other falls back to its box (a circle for a blob).
					let outline = 0;
					if (!polar && shape.polar && shape.polar.length <= GOO_POLAR) {
						field.blobGooPolar.value.set(shape.polar);
						field.blobGooPolarCount.value = shape.polar.length;
						polar = true;
						outline = 1;
					} else if (!strokes && shape.strokes) {
						const segs = field.blobGooSegs.value;
						const source = shape.strokes.segments;
						const count = Math.min(source.length / 4, GOO_SEGS);
						for (let s = 0; s < count * 4; s += 2) {
							segs[s] = source[s] - box.left - view.width / 2;
							segs[s + 1] = view.height / 2 - (source[s + 1] - box.top);
						}
						field.blobGooSegCount.value = count;
						field.blobGooSegRadius.value = shape.strokes.radius;
						strokes = true;
						outline = 2;
					}
					gooBox.set(
						[
							shape.x - box.left - view.width / 2,
							view.height / 2 - (shape.y - box.top),
							shape.hx,
							shape.hy
						],
						i * 4
					);
					gooInfo.set([shape.corner, k, shape.ring ? 1 : 0, outline], i * 4);
				});
			}
			field.blobGooCount.value = goo.slots.length;
			const blend = radius * mix(0.3, 0.9, s.goo);
			const release = radius + blend;
			const lift = mix(0.3, 1, s.depth);
			const room = MAX_PARTS - CORE - s.trail;
			const parts: Part[] = [];
			const merging: Part[] = [];
			spray.count = 0;
			for (const part of core) part.size = 0;
			for (const part of chain) part.size = 0;

			for (const drop of drops) {
				const gap = Math.hypot(drop.x - anchor.x, drop.y - anchor.y);
				const rise =
					drop.free || !present ? 1 : clamp((gap - radius * 0.55) / (radius * 0.6), 0, 1);
				const fade = Math.min(
					rise * rise * (3 - 2 * rise),
					drop.age / 0.06,
					(drop.life - drop.age) / 0.9
				);
				const r = drop.r * fade * (drop.sink < 0 ? 1 : Math.cbrt(1 - drop.sink));
				if (r < 0.6) continue;
				if (
					present &&
					merging.length < room &&
					(drop.sink >= 0 || (!drop.free && gap < release + r))
				) {
					const firm =
						drop.sink >= 0 ? 0 : clamp((gap - radius * 0.6) / (release + r - radius * 0.6), 0, 1);
					merging.push([
						drop.x,
						drop.y,
						drop.x,
						drop.y,
						r,
						r,
						Math.min(blend, r * 1.2) * (1 - firm * firm * (3 - 2 * firm))
					]);
					continue;
				}
				drop.free = true;
				if (spray.count >= MAX_DROPS) continue;
				const speed = Math.hypot(drop.vx, drop.vy);
				const settle = present ? clamp((gap - release - r) / (r * 2), 0, 1) : 1;
				const pull = 1 + Math.min(speed / 2600, 0.6) * s.stretch * settle;
				stretchAxis.set(drop.vx, -drop.vy, 0);
				if (speed > 1) spin.setFromUnitVectors(xAxis, stretchAxis.normalize());
				else spin.identity();
				spot.set(drop.x - view.width / 2, view.height / 2 - drop.y, 0);
				extent.set(r * pull, r / Math.sqrt(pull), (r / Math.sqrt(pull)) * lift);
				placement.compose(spot, spin, extent);
				spray.setMatrixAt(spray.count, placement);
				spray.count++;
			}
			spray.instanceMatrix.needsUpdate = true;

			const floor = -(s.size / 2) * 0.9 * lift;
			ground.position.set(0, 0, floor);
			key.target.position.set(0, 0, floor);
			key.position.set(-0.42, 0.5, 0.76).multiplyScalar(Math.max(view.width, view.height) * 2);
			if (!present) return { blob: false, spray: spray.count > 0 };

			for (const ball of core) {
				const r = radius * HEAD_RADIUS * ball.grow;
				ball.size = r + radius * 0.3;
				parts.push([ball.x, ball.y, ball.x, ball.y, r, r, radius * HEAD_BLEND]);
			}
			const route = [anchor, ...chain.slice(0, s.trail)];
			const marks = [0];
			for (let c = 1; c < route.length; c++) {
				marks.push(
					marks[c - 1] + Math.hypot(route[c].x - route[c - 1].x, route[c].y - route[c - 1].y)
				);
			}
			const length = marks[marks.length - 1];
			const grown = clamp(length / radius, 0, 1);
			const start = radius * mix(0.6, 0.95, grown * grown * (3 - 2 * grown));
			const taper = mix(0.75, 1.6, clamp(length / (radius * 6), 0, 1));
			const thickness = (u: number) => mix(radius * 0.1, start, Math.pow(1 - u, taper));
			const sample = (distance: number) => {
				let c = 1;
				while (c < marks.length - 1 && marks[c] < distance) c++;
				const span = marks[c] - marks[c - 1];
				const t = span > 0 ? clamp((distance - marks[c - 1]) / span, 0, 1) : 0;
				return [mix(route[c - 1].x, route[c].x, t), mix(route[c - 1].y, route[c].y, t)];
			};
			for (let c = 0; c < s.trail; c++)
				chain[c].size = thickness(length > 0 ? marks[c + 1] / length : 1);
			let previous = [anchor.x, anchor.y];
			for (let m = 1; m <= s.trail; m++) {
				const next = sample((length * m) / s.trail);
				parts.push([
					previous[0],
					previous[1],
					next[0],
					next[1],
					thickness((m - 1) / s.trail),
					thickness(m / s.trail),
					radius * 0.06
				]);
				previous = next;
			}
			parts.push(...merging);

			const seg = field.blobSeg.value;
			const info = field.blobInfo.value;
			let minX = Infinity;
			let minY = Infinity;
			let maxX = -Infinity;
			let maxY = -Infinity;
			const join = radius * mix(0.2, 0.6, s.goo);
			let top = join;
			parts.forEach(([ax, ay, bx, by, r1, r2, k], i) => {
				const x1 = ax - view.width / 2;
				const y1 = view.height / 2 - ay;
				const x2 = bx - view.width / 2;
				const y2 = view.height / 2 - by;
				const reach = Math.max(r1, r2) + k;
				seg.set([x1, y1, x2, y2], i * 4);
				info.set([r1, r2, k, 0], i * 4);
				minX = Math.min(minX, x1 - reach, x2 - reach);
				maxX = Math.max(maxX, x1 + reach, x2 + reach);
				minY = Math.min(minY, y1 - reach, y2 - reach);
				maxY = Math.max(maxY, y1 + reach, y2 + reach);
				top = Math.max(top, reach);
			});
			field.blobCount.value = parts.length;
			field.blobHeadEnd.value = CORE;
			field.blobTubeEnd.value = CORE + s.trail;
			field.blobJoin.value = join;
			field.blobTop.value = top;
			field.blobRef.value = radius;
			field.blobLift.value = lift;
			// The bridge reaches at most 5/4 of its width past the body (quadratic smooth-union bound).
			const spill = bridge * 1.25;
			blob.position.set((minX + maxX) / 2, (minY + maxY) / 2, 0);
			blob.scale.set(maxX - minX + 4 + spill * 2, maxY - minY + 4 + spill * 2, 1);
			return { blob: true, spray: spray.count > 0 };
		};

		const tick = (now: number) => {
			raf = 0;
			if (resizePending) {
				resizePending = false;
				applyResize();
			}
			if (!alive || !ready) return;
			// `step` substeps at 240 Hz, so a slow frame (software WebGL renders a few per second) still
			// advances the physics by the real time; only a long hitch is cut short.
			const dt = Math.min(0.25, Math.max(1 / 240, (now - last) / 1000));
			last = now;
			step(dt);
			const gooMoved = updateGoo(dt);
			const built = build();
			const shown = built.blob || built.spray;
			const s = settings;
			blob.visible = built.blob;
			spray.visible = built.spray;
			ground.visible = shown && s.shadow;
			renderer.render(scene, camera);
			let energy =
				Math.hypot(anchor.vx, anchor.vy) +
				Math.abs(swell.velocity) * 40 +
				drops.length * 100 +
				Math.abs(1 - mass.value) * 400 +
				(gooMoved / dt) * 40;
			for (const ball of core) energy += Math.hypot(ball.vx, ball.vy);
			for (let c = 0; c < s.trail; c++) energy += Math.hypot(chain[c].vx, chain[c].vy);
			const breathing = pointer.inside && s.morph > 0 && s.morphSpeed > 0 && !reducedMotion;
			calm = energy > 1.5 || breathing ? 0 : calm + dt;
			if (!shown && !pointer.inside) return;
			if (calm > 0.4) return;
			raf = requestAnimationFrame(tick);
		};

		function start() {
			if (raf || !alive || !ready) return;
			calm = 0;
			last = performance.now();
			raf = requestAnimationFrame(tick);
		}

		const resizeObserver = new ResizeObserver(resize);
		resizeObserver.observe(root);
		window.addEventListener('pointermove', onMove, { passive: true });
		window.addEventListener('pointerdown', onDown, { passive: true });
		window.addEventListener('pointerup', onUp, { passive: true });
		window.addEventListener('pointercancel', onUp, { passive: true });
		document.addEventListener('pointerout', onLeave);
		window.addEventListener('blur', onBlur);
		window.addEventListener('scroll', rescan, { passive: true, capture: true });

		resize();
		// Runs `apply` once now and again whenever a setting it reads (or `cursorTarget`) changes.
		$effect(apply);

		return () => {
			alive = false;
			cancelAnimationFrame(raf);
			cursorHead.r = 0;
			restoreCursor();
			resizeObserver.disconnect();
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerdown', onDown);
			window.removeEventListener('pointerup', onUp);
			window.removeEventListener('pointercancel', onUp);
			document.removeEventListener('pointerout', onLeave);
			window.removeEventListener('blur', onBlur);
			window.removeEventListener('scroll', rescan, { capture: true });
			goo.clear();
			blob.geometry.dispose();
			blobPhysical.dispose();
			blobFlat.dispose();
			cast.dispose();
			sphere.dispose();
			spray.dispose();
			sprayPhysical.dispose();
			sprayFlat.dispose();
			ground.geometry.dispose();
			ground.material.dispose();
			dropProxy.dispose();
			dropDepth.dispose();
			groundDepth.dispose();
			shadowTarget.dispose();
			environment?.dispose();
			renderer.dispose();
			canvas.remove();
		};
	};
</script>

<div
	{@attach blobCursor}
	class={['blob-cursor', props.class]}
	style={props.style}
	style:mix-blend-mode={settings.blend}
></div>

<style>
	.blob-cursor {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
	}

	.blob-cursor :global(.blob-cursor-canvas) {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
