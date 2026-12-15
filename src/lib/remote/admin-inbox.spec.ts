import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { contactMessage } from '#lib/server/db/schema.ts';
import { createTestDb, type TestDb } from '#lib/server/db/test-db.ts';
import { markRead, setArchived, type InboxMessage } from './admin-inbox.remote.ts';

const state = vi.hoisted(() => ({
	testDb: undefined as unknown as TestDb,
	/** What each server-side `query(arg).refresh()` sent back to the client, in order. */
	refreshed: [] as Promise<unknown>[]
}));

/**
 * Kit's remote functions reduced to what a command does on the server: `command` runs its
 * handler; `query(arg).refresh()` re-runs the query handler, which is what the client receives in
 * the same flight; `requested(...).refreshAll()` covers the list instances the client named.
 */
vi.mock('$app/server', () => ({
	query: (_schema: unknown, handler: (arg: unknown) => unknown) =>
		Object.assign(
			(arg: unknown) => ({
				refresh: () => state.refreshed.push(Promise.resolve(handler(arg)))
			}),
			{
				__: { type: 'query' }
			}
		),
	command: (_schema: unknown, handler: (arg: unknown) => unknown) =>
		Object.assign(handler, { __: { type: 'command' } }),
	requested: () => ({ refreshAll: () => Promise.resolve() })
}));
vi.mock('#lib/server/auth/guard.ts', () => ({ requireOwner: () => {} }));
vi.mock('#lib/server/db/index.ts', () => ({
	get db() {
		return state.testDb.db;
	}
}));

beforeAll(async () => {
	state.testDb = await createTestDb();
}, 60_000);
afterAll(async () => {
	await state.testDb?.close();
});
beforeEach(async () => {
	await state.testDb.db.delete(contactMessage);
	state.refreshed.length = 0;
});

async function insertUnread(): Promise<string> {
	const [row] = await state.testDb.db
		.insert(contactMessage)
		.values({
			name: 'Ana Souza',
			email: 'ana@example.com',
			message: 'Hello!',
			locale: 'pt-BR',
			ipHash: 'a'.repeat(64),
			notified: true
		})
		.returning({ id: contactMessage.id });
	return row.id;
}

async function refreshedMessages(): Promise<InboxMessage[]> {
	return (await Promise.all(state.refreshed)) as InboxMessage[];
}

describe('inbox commands refresh the open message', () => {
	it('markRead sends the message back as read', async () => {
		const id = await insertUnread();

		await markRead(id);

		const [message, ...rest] = await refreshedMessages();
		expect(rest).toEqual([]);
		expect(message).toMatchObject({ id, read: true, archived: false });
	});

	it('setArchived sends the message back as archived', async () => {
		const id = await insertUnread();

		await setArchived({ id, archived: true });

		const [message] = await refreshedMessages();
		expect(message).toMatchObject({ id, archived: true });
	});
});
