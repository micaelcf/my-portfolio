import * as devalue from 'devalue';
import { track } from '#lib/analytics.ts';
import { MAX_FILL_MS, MIN_FILL_MS } from '#lib/contact/fill-time.ts';
import { page, userEvent } from 'vite-plus/test/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import ContactForm from './ContactForm.svelte';

// The real remote form runs on the client (preflight included). Only the network is faked: the
// token source is injected, and `window.fetch` plays the remote endpoint with the server's real
// fill-time rule. Like the server, it answers success either way, so a dropped message is only
// visible in `server.dropped`.
vi.mock('#lib/analytics.ts', () => ({ track: vi.fn() }));

const MIN = 60_000;
const HOUR = 60 * MIN;
/** Longer than any wait the form may need before submitting. */
const SETTLE_MS = MIN_FILL_MS + 5_000;

type Submission = Record<string, unknown>;

/** Kit's binary form body: version byte, u32 header length, u16 file table length, devalue header. */
async function decodeRemoteForm(body: Blob): Promise<Submission> {
	const bytes = new Uint8Array(await body.arrayBuffer());
	const headerLength = new DataView(bytes.buffer).getUint32(1, true);
	const [data] = devalue.parse(new TextDecoder().decode(bytes.subarray(7, 7 + headerLength))) as [
		Submission
	];
	return data;
}

function fakeServer() {
	const issued = new Set<string>();
	const delivered: Submission[] = [];
	const dropped: string[] = [];
	let remoteCalls = 0;

	const getToken = vi.fn(() => {
		const token = `${Date.now()}.sig${issued.size}`;
		issued.add(token);
		return Promise.resolve(token);
	});

	vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
		// Server time at receipt, read before any await (the test may move the clock meanwhile).
		const receivedAt = Date.now();
		const url = String(input instanceof Request ? input.url : input);
		if (!url.includes('/_app/remote/')) return new Response(null, { status: 404 });
		remoteCalls++;
		const data = await decodeRemoteForm(init?.body as Blob);
		const token = typeof data.token === 'string' ? data.token : '';
		const age = receivedAt - Number(token.slice(0, token.indexOf('.')));
		// verifyToken's rule: a token we signed, aged MIN_FILL_MS – MAX_FILL_MS.
		if (issued.has(token) && age >= MIN_FILL_MS && age <= MAX_FILL_MS) delivered.push(data);
		else dropped.push(token);
		return Response.json({ type: 'result' });
	});

	return { getToken, delivered, dropped, remoteCalls: () => remoteCalls };
}

async function fillValid() {
	await userEvent.fill(page.getByLabelText('Name'), 'Ana Souza');
	await userEvent.fill(page.getByLabelText('Email'), 'ana@example.com');
	await userEvent.fill(
		page.getByLabelText('Message'),
		'Hello! I would like to talk about a project.'
	);
}

async function submitAndSettle() {
	await page.getByRole('button', { name: 'Send message' }).click();
	await vi.advanceTimersByTimeAsync(SETTLE_MS);
}

/** The message reached the endpoint with a token the server accepts, and the visitor was told so. */
async function expectDelivered(server: ReturnType<typeof fakeServer>) {
	await expect
		.element(page.getByRole('status'))
		.toHaveTextContent("Thanks — I'll reply within a few days.");
	expect(server.dropped, 'stale-token submit was silently dropped').toEqual([]);
	expect(server.delivered).toHaveLength(1);
	expect(server.delivered[0]).toMatchObject({
		name: 'Ana Souza',
		email: 'ana@example.com',
		locale: 'en'
	});
	expect(track).toHaveBeenCalledTimes(1);
	expect(vi.mocked(track).mock.calls[0][0]).toBe('contact_submit');
}

beforeEach(() => {
	vi.mocked(track).mockClear();
	// Timers still advance in real time (so locators keep polling); tests jump the clock on top.
	vi.useFakeTimers({
		shouldAdvanceTime: true,
		toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval']
	});
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('ContactForm', () => {
	it('fetches the fill-time token only once the form scrolls into view', async () => {
		const server = fakeServer();
		const spacer = document.body.appendChild(document.createElement('div'));
		spacer.style.height = '300vh';
		try {
			await render(ContactForm, { locale: 'en', getToken: server.getToken });
			await expect.element(page.getByLabelText('Message')).toBeInTheDocument();
			await vi.advanceTimersByTimeAsync(200);
			expect(server.getToken).not.toHaveBeenCalled();

			page.getByLabelText('Message').element().scrollIntoView();
			await vi.waitFor(() => expect(server.getToken).toHaveBeenCalledTimes(1));
		} finally {
			spacer.remove();
			window.scrollTo(0, 0);
		}
	});

	it('shows three field errors on an empty submit without any request (preflight)', async () => {
		const server = fakeServer();
		await render(ContactForm, { locale: 'en', getToken: server.getToken });

		await submitAndSettle();

		await expect.element(page.getByText('Please enter your name.')).toBeVisible();
		await expect.element(page.getByText('Please enter your email.')).toBeVisible();
		await expect
			.element(page.getByText('Your message is too short (10 characters at least).'))
			.toBeVisible();
		await expect.element(page.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
		await expect.element(page.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
		await expect.element(page.getByLabelText('Message')).toHaveAttribute('aria-invalid', 'true');
		expect(server.remoteCalls()).toBe(0);
		expect(track).not.toHaveBeenCalled();
		await expect.element(page.getByRole('status')).not.toBeInTheDocument();
	});

	it('waits until a just-issued token is old enough, then delivers', async () => {
		const server = fakeServer();
		await render(ContactForm, { locale: 'en', getToken: server.getToken });
		await vi.waitFor(() => expect(server.getToken).toHaveBeenCalledTimes(1));

		await fillValid();
		await submitAndSettle();

		await expectDelivered(server);
		expect(server.remoteCalls()).toBe(1);
	});

	it('delivers after a sleeping tab left the token stale (refresh, wait, submit)', async () => {
		const server = fakeServer();
		await render(ContactForm, { locale: 'en', getToken: server.getToken });
		await vi.waitFor(() => expect(server.getToken).toHaveBeenCalledTimes(1));
		await fillValid();

		// The laptop slept for 3 h: the clock moved, no timer ran.
		vi.setSystemTime(Date.now() + 3 * HOUR);
		await submitAndSettle();

		await expectDelivered(server);
		expect(server.getToken).toHaveBeenCalledTimes(2);
	});

	it('delivers when the token request on scroll failed', async () => {
		const server = fakeServer();
		server.getToken.mockRejectedValueOnce(new TypeError('offline'));
		await render(ContactForm, { locale: 'en', getToken: server.getToken });
		await vi.waitFor(() => expect(server.getToken).toHaveBeenCalledTimes(1));

		await fillValid();
		await submitAndSettle();

		await expectDelivered(server);
	});

	it('keeps the token fresh while the form stays open for hours', async () => {
		const server = fakeServer();
		await render(ContactForm, { locale: 'en', getToken: server.getToken });
		await vi.waitFor(() => expect(server.getToken).toHaveBeenCalledTimes(1));

		await vi.advanceTimersByTimeAsync(3 * HOUR + 5 * MIN);
		expect(server.getToken).toHaveBeenCalledTimes(4);

		await fillValid();
		await submitAndSettle();

		await expectDelivered(server);
		expect(server.getToken).toHaveBeenCalledTimes(4);
	});
});
