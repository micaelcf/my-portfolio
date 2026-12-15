import { isHttpError } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vite-plus/test';
import * as inbox from './admin-inbox.remote.ts';
import * as integrations from './admin-integrations.remote.ts';
import * as media from './admin-media.remote.ts';

type Schema = {
	'~standard': {
		validate: (
			value: unknown
		) =>
			| { value: unknown; issues?: undefined }
			| { issues: readonly unknown[] }
			| Promise<{ value: unknown; issues?: undefined } | { issues: readonly unknown[] }>;
	};
};
type Handler = (arg: unknown, issue: unknown) => unknown;

/**
 * Stand-ins for `query` / `command` / `form` that behave like Kit's remote endpoint: the argument
 * is validated against the function's schema first (an invalid sample fails the test instead of
 * looking like a guarded call), then the handler runs inside a request whose `locals` has no user.
 * The DB is unreachable: a handler that touches it before `requireOwner()` fails with a non-401.
 */
vi.mock('$app/server', () => {
	const issue = new Proxy({}, { get: () => (message: string) => ({ message }) });
	// Kit's remote-module transform checks `fn.__.type` on every export.
	const remote = (type: string) => (schemaOrHandler: Schema | Handler, maybeHandler?: Handler) => {
		const handler = maybeHandler ?? (schemaOrHandler as Handler);
		const schema = maybeHandler ? (schemaOrHandler as Schema) : null;
		const call = async (arg: unknown) => {
			let value = arg;
			if (schema) {
				const result = await schema['~standard'].validate(arg);
				if (result.issues) throw new Error(`invalid sample: ${JSON.stringify(result.issues)}`);
				value = result.value;
			}
			return handler(value, issue);
		};
		return Object.assign(call, { __: { type } });
	};
	return {
		getRequestEvent: () => ({ locals: {} }),
		query: remote('query'),
		command: remote('command'),
		form: remote('form')
	};
});
vi.mock('#lib/server/db/index.ts', () => ({
	get db(): never {
		throw new Error('the database was reached without a session');
	}
}));
vi.mock('$app/env', () => ({ dev: false }));
vi.mock('$app/env/private', () => ({
	BETTER_AUTH_SECRET: 'b'.repeat(48),
	INTEGRATIONS_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString('base64'),
	BYPASS_TOKEN: 't'.repeat(32),
	ORIGIN: 'http://localhost'
}));

const ID = '0b6f8f2e-3c1a-4f6e-9a39-6f1f3f4c2d10';

/** A schema-valid argument for every export; an export missing here fails the test. */
const samples: Record<string, unknown> = {
	listMedia: {},
	deleteMedia: ID,
	getResumes: undefined,
	setResume: { locale: 'pt-BR', assetId: ID },
	listMessages: { archived: false },
	getMessage: ID,
	markRead: ID,
	setArchived: { id: ID, archived: true },
	deleteMessage: ID,
	getIntegrations: undefined,
	saveOpenAI: { baseUrl: 'https://api.example.com/v1', model: 'gpt-x', _apiKey: 'sk-test-1234' },
	saveResend: { fromAddress: 'me@example.com', toAddress: 'me@example.com', _apiKey: 're_1234' },
	testConnection: 'openai'
};

const modules = { media, inbox, integrations };
const exported = Object.entries(modules).flatMap(([module, exports]) =>
	Object.entries<unknown>(exports).map(([name, fn]) => ({ module, name, fn }))
);

describe('admin ops remote functions', () => {
	it('owner only: every export of the three modules has a sample argument', () => {
		expect(exported.map((e) => e.name).sort()).toEqual(Object.keys(samples).sort());
	});

	it.each(exported)(
		'owner only: $module.$name rejects with 401 without a session',
		async ({ name, fn }) => {
			expect(typeof fn).toBe('function');
			let thrown: unknown;
			try {
				await (fn as (arg: unknown) => unknown)(samples[name]);
			} catch (e) {
				thrown = e;
			}
			// Anything but a 401 HttpError is reported as itself.
			expect(isHttpError(thrown, 401) ? 401 : thrown).toBe(401);
		}
	);
});
