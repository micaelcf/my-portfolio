import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { test as base, expect } from '@playwright/test';

/**
 * I2: the `obscura` project drives the Podman Obscura browser over CDP; the `edge` project
 * (tests tagged `@chromium`) launches the installed Edge. Playwright never downloads browsers.
 *
 * `baseURL` (localhost) serves the host-side `request` fixture. Obscura runs inside the Podman
 * (WSL) VM: `host.containers.internal` resolves to the rootless gateway, which does not forward to
 * Windows, so its browser contexts use the Windows host's address on the WSL vSwitch instead
 * (read at runtime because it can change across reboots). `OBSCURA_APP_URL` overrides it.
 */
function obscuraBaseUrl(): string {
	if (process.env.OBSCURA_APP_URL) return process.env.OBSCURA_APP_URL;
	const wsl = Object.entries(networkInterfaces()).find(([name]) => /wsl/i.test(name))?.[1];
	const ipv4 = wsl?.find((address) => address.family === 'IPv4')?.address;
	if (!ipv4) throw new Error('No WSL vSwitch interface found; set OBSCURA_APP_URL');
	return `http://${ipv4}:4173`;
}

export const test = base.extend<object, object>({
	browser: [
		async ({ playwright }, use, workerInfo) => {
			const browser =
				workerInfo.project.name === 'obscura'
					? await playwright.chromium.connectOverCDP(
							process.env.OBSCURA_CDP_URL ?? 'ws://127.0.0.1:9223',
							{ headers: { Authorization: `Bearer ${process.env.OBSCURA_CDP_TOKEN ?? ''}` } }
						)
					: await playwright.chromium.launch({ channel: 'msedge' });
			await use(browser);
			await browser.close();
		},
		{ scope: 'worker' }
	],
	context: async ({ context, browser, contextOptions }, use, testInfo) => {
		if (testInfo.project.name !== 'obscura') return use(context);
		const obscuraContext = await browser.newContext({
			...contextOptions,
			baseURL: obscuraBaseUrl()
		});
		await use(obscuraContext);
		await obscuraContext.close();
	}
});

export { expect };

/** Owner session cookie written by `scripts/seed.ts --target e2e`, for admin e2e. */
export function ownerSessionCookie(url: string) {
	const cookie = JSON.parse(readFileSync('.data/e2e-session.json', 'utf8')) as {
		name: string;
		value: string;
		httpOnly: boolean;
		secure: boolean;
		sameSite: 'Lax';
		expires: number;
	};
	return { ...cookie, url };
}
