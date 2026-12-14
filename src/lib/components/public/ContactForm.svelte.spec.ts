import { track } from '#lib/analytics.ts';
import { page, userEvent } from 'vite-plus/test/browser';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import ContactForm from './ContactForm.svelte';

// The real remote form runs on the client (preflight included); only the network is faked:
// `window.fetch` answers the remote endpoint, and the token source is injected.
vi.mock('#lib/analytics.ts', () => ({ track: vi.fn() }));

let fetchSpy: MockInstance<typeof fetch>;

/** Calls to SvelteKit's remote-function endpoint (the only network a contact submit makes). */
const remoteCalls = () =>
	fetchSpy.mock.calls.filter(([input]) =>
		String(input instanceof Request ? input.url : input).includes('/_app/remote/')
	);

beforeEach(() => {
	vi.mocked(track).mockClear();
	fetchSpy = vi
		.spyOn(window, 'fetch')
		.mockImplementation(() => Promise.resolve(Response.json({ type: 'result' })));
});

afterEach(() => {
	fetchSpy.mockRestore();
});

const tokenSource = () => vi.fn(() => Promise.resolve(`${Date.now() - 10_000}.signature`));

describe('ContactForm', () => {
	it('fetches the fill-time token only once the form scrolls into view', async () => {
		const spacer = document.body.appendChild(document.createElement('div'));
		spacer.style.height = '300vh';
		try {
			const getToken = tokenSource();
			await render(ContactForm, { locale: 'en', getToken });
			const settled = Promise.withResolvers<void>();
			setTimeout(settled.resolve, 200);
			await settled.promise;
			expect(getToken).not.toHaveBeenCalled();

			page.getByLabelText('Message').element().scrollIntoView();
			await vi.waitFor(() => expect(getToken).toHaveBeenCalledTimes(1));
		} finally {
			spacer.remove();
			window.scrollTo(0, 0);
		}
	});

	it('shows three field errors on an empty submit without any request (preflight)', async () => {
		await render(ContactForm, { locale: 'en', getToken: tokenSource() });

		await page.getByRole('button', { name: 'Send message' }).click();

		await expect.element(page.getByText('Please enter your name.')).toBeVisible();
		await expect.element(page.getByText('Please enter your email.')).toBeVisible();
		await expect
			.element(page.getByText('Your message is too short (10 characters at least).'))
			.toBeVisible();
		await expect.element(page.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
		await expect.element(page.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
		await expect.element(page.getByLabelText('Message')).toHaveAttribute('aria-invalid', 'true');
		expect(remoteCalls()).toHaveLength(0);
		expect(track).not.toHaveBeenCalled();
		await expect.element(page.getByRole('status')).not.toBeInTheDocument();
	});

	it('submits a valid message once, shows the success state and tracks contact_submit', async () => {
		const getToken = tokenSource();
		await render(ContactForm, { locale: 'en', getToken });

		await userEvent.fill(page.getByLabelText('Name'), 'Ana Souza');
		await userEvent.fill(page.getByLabelText('Email'), 'ana@example.com');
		await userEvent.fill(
			page.getByLabelText('Message'),
			'Hello! I would like to talk about a project.'
		);
		await page.getByRole('button', { name: 'Send message' }).click();

		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent("Thanks — I'll reply within a few days.");
		expect(remoteCalls()).toHaveLength(1);
		expect(remoteCalls()[0][1]?.method).toBe('POST');
		expect(getToken).toHaveBeenCalledTimes(1);
		expect(track).toHaveBeenCalledTimes(1);
		expect(vi.mocked(track).mock.calls[0][0]).toBe('contact_submit');
	});
});
