import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { describe, expect, it } from 'vite-plus/test';
import { acquireRunLock } from './run-lock.ts';

const POLL_MS = 20;

/** A port nothing listens on, so a test never contends with a real e2e run's lock. */
async function freePort(): Promise<number> {
	const probe = createServer().listen(0, '127.0.0.1');
	await once(probe, 'listening');
	const address = probe.address();
	if (typeof address !== 'object' || address === null) throw new Error('probe has no TCP address');
	probe.close();
	await once(probe, 'close');
	return address.port;
}

describe('acquireRunLock', () => {
	it('grants the lock to one holder at a time', async () => {
		const port = await freePort();
		let inside = 0;
		let maxInside = 0;
		await Promise.all(
			Array.from({ length: 5 }, async () => {
				const lock = await acquireRunLock({ port, pollMs: POLL_MS });
				inside += 1;
				maxInside = Math.max(maxInside, inside);
				await sleep(3 * POLL_MS);
				inside -= 1;
				lock.close();
			})
		);
		expect(maxInside).toBe(1);
	});

	it('never takes a live holder’s lock and gets it once the holder dies without releasing', async () => {
		const port = await freePort();
		const module = new URL('./run-lock.ts', import.meta.url).href;
		// Another process takes the lock, reports it, then hangs until it is killed (no cleanup).
		const holder = spawn(
			process.execPath,
			[
				'--input-type=module',
				'-e',
				`import { acquireRunLock } from ${JSON.stringify(module)};
				 await acquireRunLock({ port: ${port} });
				 console.log('held');
				 setInterval(() => {}, 1 << 30);`
			],
			{ stdio: ['ignore', 'pipe', 'inherit'] }
		);
		try {
			const { promise: output, resolve } = Promise.withResolvers<string>();
			holder.stdout.once('data', (chunk: Buffer) => resolve(chunk.toString()));
			expect(await output).toContain('held');

			let waited = false;
			let acquired = false;
			const contender = acquireRunLock({
				port,
				pollMs: POLL_MS,
				onWait: () => {
					waited = true;
				}
			}).then((lock) => {
				acquired = true;
				return lock;
			});
			await sleep(10 * POLL_MS);
			expect(waited).toBe(true);
			expect(acquired).toBe(false);

			holder.kill('SIGKILL');
			await once(holder, 'exit');
			const lock = await contender;
			lock.close();
		} finally {
			holder.kill('SIGKILL');
		}
	});
});
