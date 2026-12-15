import { isHttpError } from '@sveltejs/kit';
import type { User } from 'better-auth';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { OpenAIConfig } from '#lib/server/integrations.ts';
import { POST } from './+server.ts';

const t = vi.hoisted(() => ({
	locals: {} as { user?: User },
	openai: null as OpenAIConfig | null
}));
vi.mock('$app/server', () => ({ getRequestEvent: () => ({ locals: t.locals }) }));
vi.mock('#lib/server/integrations.ts', () => ({ getOpenAI: () => Promise.resolve(t.openai) }));

const owner: User = {
	id: 'u1',
	name: 'Owner',
	email: 'owner@example.com',
	emailVerified: true,
	image: null,
	createdAt: new Date(0),
	updatedAt: new Date(0)
};
const config: OpenAIConfig = {
	baseUrl: 'https://llm.example.test/v1',
	model: 'gpt-test-mini',
	apiKey: 'sk-secret-key-0123456789abcdef'
};
const UPSTREAM_BODY = 'upstream exploded: internal trace id 77f3, account sk-leaky';

type Handler = typeof POST;

/** Calls the handler like Kit would, returning the response or the thrown HTTP error. */
async function call(payload: unknown, upstream: typeof fetch) {
	const request = new Request('http://localhost/api/admin/translate', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(payload)
	});
	const event = { request, fetch: upstream } as unknown as Parameters<Handler>[0];
	try {
		return { response: await POST(event), error: null };
	} catch (e) {
		if (!isHttpError(e)) throw e;
		return { response: null, error: e };
	}
}

const completion = (content: string) =>
	Response.json({ choices: [{ index: 0, message: { role: 'assistant', content } }] });

beforeEach(() => {
	t.locals = { user: owner };
	t.openai = config;
});

describe('POST /api/admin/translate', () => {
	it('calls {baseUrl}/chat/completions with the configured model and returns { text }', async () => {
		const upstream = vi.fn<typeof fetch>(() => Promise.resolve(completion('Olá, mundo')));
		const { response } = await call({ text: 'Hello, world', kind: 'plain' }, upstream);

		expect(response?.status).toBe(200);
		expect(await response?.json()).toEqual({ text: 'Olá, mundo' });
		expect(upstream).toHaveBeenCalledOnce();
		const [url, init] = upstream.mock.calls[0];
		expect(url).toBe('https://llm.example.test/v1/chat/completions');
		expect(init?.method).toBe('POST');
		expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${config.apiKey}`);
		const body = init?.body;
		if (typeof body !== 'string') throw new Error('Expected a JSON string body');
		const sent = JSON.parse(body) as {
			model: string;
			messages: { role: string; content: string }[];
		};
		expect(sent.model).toBe('gpt-test-mini');
		expect(sent.messages.at(-1)).toEqual({ role: 'user', content: 'Hello, world' });
	});

	it('upstream 500 → 502 without the API key or the upstream body', async () => {
		const upstream = vi.fn<typeof fetch>(() =>
			Promise.resolve(new Response(UPSTREAM_BODY, { status: 500 }))
		);
		const { response, error } = await call({ text: '## Hi', kind: 'markdown' }, upstream);

		expect(response).toBeNull();
		expect(error?.status).toBe(502);
		const exposed = JSON.stringify(error?.body);
		expect(exposed).not.toContain(config.apiKey);
		expect(exposed).not.toContain(UPSTREAM_BODY);
		expect(exposed).not.toContain('sk-leaky');
	});

	it('an empty or whitespace-only completion → 502, never an empty translation', async () => {
		for (const content of ['', '  \n ']) {
			const upstream = vi.fn<typeof fetch>(() => Promise.resolve(completion(content)));
			const { response, error } = await call({ text: 'Hello', kind: 'plain' }, upstream);

			expect(response).toBeNull();
			expect(error?.status).toBe(502);
		}
	});

	it('no integration → 409 and no upstream call', async () => {
		t.openai = null;
		const upstream = vi.fn<typeof fetch>(() => Promise.resolve(completion('x')));
		const { error } = await call({ text: 'Hello', kind: 'plain' }, upstream);

		expect(error?.status).toBe(409);
		expect(upstream).not.toHaveBeenCalled();
	});

	it('no session → 401 and no upstream call', async () => {
		t.locals = {};
		const upstream = vi.fn<typeof fetch>(() => Promise.resolve(completion('x')));
		const { error } = await call({ text: 'Hello', kind: 'plain' }, upstream);

		expect(error?.status).toBe(401);
		expect(upstream).not.toHaveBeenCalled();
	});
});
