/**
 * Cross-process lock for the runs that own port 4173, the build output and the `portfolio_e2e`
 * reseed (`scripts/e2e.ts`, `scripts/lighthouse.mjs`).
 *
 * The lock is a TCP listener on 127.0.0.1: the kernel grants a port to exactly one listener and
 * frees it when the holder exits or crashes. There is no lock file whose owner has to be published
 * or whose stale owner has to be reclaimed, so no contender can ever take a live holder's lock.
 */
import { createServer, type Server } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

/** Clear of Vite's dev (5173+), preview (4173+) and HMR (24678) ports. */
export const RUN_LOCK_PORT = 24173;

/** Listens on `port`, or resolves `null` when another listener holds it. */
function listen(port: number): Promise<Server | null> {
	const { promise, resolve, reject } = Promise.withResolvers<Server | null>();
	const server = createServer();
	server.once('error', (error: NodeJS.ErrnoException) => {
		if (error.code === 'EADDRINUSE') resolve(null);
		else reject(error);
	});
	server.listen(port, '127.0.0.1', () => resolve(server));
	return promise;
}

/**
 * Resolves once this process holds the lock, polling while another one does (`onWait` runs once,
 * on the first miss). `close()` the returned server to release it early; exiting releases it too.
 */
export async function acquireRunLock({
	onWait,
	port = RUN_LOCK_PORT,
	pollMs = 2_000
}: { onWait?: () => void; port?: number; pollMs?: number } = {}): Promise<Server> {
	let waiting = false;
	for (;;) {
		const server = await listen(port);
		if (server) {
			// The lock never keeps the process alive on its own.
			server.unref();
			return server;
		}
		if (!waiting) onWait?.();
		waiting = true;
		await sleep(pollMs);
	}
}
