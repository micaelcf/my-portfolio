import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { startDock } from './dock.ts';

/** Captures requestAnimationFrame so frames run only on `run`, 16 ms apart. */
function fakeFrames() {
	const queue = new Map<number, FrameRequestCallback>();
	let id = 0;
	let now = 1000;
	vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
		queue.set(++id, callback);
		return id;
	});
	vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((handle) => {
		queue.delete(handle);
	});
	return {
		run(frames: number) {
			for (let f = 0; f < frames; f++) {
				now += 16;
				const callbacks = [...queue.values()];
				queue.clear();
				for (const callback of callbacks) callback(now);
			}
		}
	};
}

const spans = (text: string, attribute: string) =>
	text
		.split('')
		.map((char) => (char === ' ' ? ' ' : `<span ${attribute}>${char}</span>`))
		.join('');

/** A hero with a greeting around the name, a dock slot and the aside name, plus room to scroll. */
function mountHome(): HTMLElement {
	const root = document.createElement('div');
	root.innerHTML = `
		<section data-hero style="position:relative;height:600px">
			<h1 style="width:420px;margin:0;font:40px/1 sans-serif">
				<span data-greeting>Hi </span><span data-hero-name>${spans('Ana Lu', 'class="letter" style="display:inline-block"')}</span>.
			</h1>
			<span data-hero-slot style="position:absolute;left:300px;top:120px;width:100px;height:100px"></span>
			<div data-dock-portrait style="position:absolute;left:300px;top:120px;width:100px;height:100px;transform-origin:0 0"></div>
		</section>
		<aside style="position:sticky;top:0;display:flex;align-items:center;gap:12px;height:64px">
			<span data-dock-slot style="display:block;width:40px;height:40px"></span>
			<p data-aside-name style="margin:0;font:20px/1 sans-serif">${spans('Ana Lu', 'data-aside-letter')}</p>
		</aside>
		<div style="height:3000px"></div>`;
	document.body.append(root);
	return root;
}

const query = (root: HTMLElement, selector: string) => root.querySelector<HTMLElement>(selector)!;
const centre = (el: Element) => {
	const r = el.getBoundingClientRect();
	return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

let cleanup: (() => void)[] = [];

afterEach(() => {
	for (const done of cleanup.splice(0)) done();
	window.scrollTo(0, 0);
	vi.restoreAllMocks();
});

describe('name flight', () => {
	it('lands every letter on its twin after the greeting re-wraps the name (locale switch)', () => {
		const frames = fakeFrames();
		const root = mountHome();
		const stop = startDock(
			{
				hero: query(root, '[data-hero]'),
				heroSlot: query(root, '[data-hero-slot]'),
				dockSlot: query(root, '[data-dock-slot]'),
				portrait: query(root, '[data-dock-portrait]'),
				heroName: query(root, '[data-hero-name]'),
				asideName: query(root, '[data-aside-name]')
			},
			() => {}
		);
		cleanup = [stop, () => root.remove()];
		const letters = [...root.querySelectorAll('[data-hero-name] .letter')];
		const before = centre(letters[0]);

		// The pt greeting is longer: the name moves onto its own line, yet none of its nodes change.
		query(root, '[data-greeting]').textContent = 'Olá, eu sou a pessoa chamada ';
		expect(centre(letters[0]).y).toBeGreaterThan(before.y);

		window.scrollTo(0, 1000);
		window.dispatchEvent(new Event('scroll'));
		frames.run(240);

		const twins = [...root.querySelectorAll('[data-aside-letter]')];
		letters.forEach((letter, i) => {
			const from = centre(letter);
			const to = centre(twins[i]);
			expect(Math.abs(from.x - to.x)).toBeLessThan(0.5);
			expect(Math.abs(from.y - to.y)).toBeLessThan(0.5);
		});
	});
});
