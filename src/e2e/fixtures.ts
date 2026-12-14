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

type SessionCookie = {
	name: string;
	value: string;
	path: string;
	httpOnly: boolean;
	secure: boolean;
	sameSite: 'Lax';
	expires: number;
};

/**
 * `test.use({ asOwner: true })` signs every browser context in as the seeded owner: the cookie from
 * `.data/e2e-session.json` (written by `scripts/seed.ts --target e2e` in global setup) is added for
 * the origin that context actually browses (Obscura's vSwitch URL or localhost for Edge).
 */
export const test = base.extend<{ asOwner: boolean }, object>({
	asOwner: [false, { option: true }],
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
	context: async ({ context, browser, contextOptions, baseURL, asOwner }, use, testInfo) => {
		const obscura = testInfo.project.name === 'obscura';
		const origin = obscura ? obscuraBaseUrl() : (baseURL ?? 'http://localhost:4173');
		const active = obscura
			? await browser.newContext({ ...contextOptions, baseURL: origin })
			: context;
		if (asOwner) {
			const cookie = JSON.parse(readFileSync('.data/e2e-session.json', 'utf8')) as SessionCookie;
			const { path: _path, ...rest } = cookie;
			await active.addCookies([{ ...rest, url: origin }]);
		}
		await use(active);
		if (obscura) await active.close();
	}
});

export { expect };
