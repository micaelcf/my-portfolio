import { error } from '@sveltejs/kit';
import { and, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import * as v from 'valibot';
import { command, query, requested } from '$app/server';
import { requireOwner } from '#lib/server/auth/guard.ts';
import { db } from '#lib/server/db/index.ts';
import { contactMessage } from '#lib/server/db/schema.ts';

export type InboxItem = {
	id: string;
	name: string;
	email: string;
	createdAt: string; // ISO 8601
	read: boolean;
	notified: boolean;
};

export type InboxMessage = InboxItem & {
	message: string;
	locale: string;
	archived: boolean;
};

const messageId = v.pipe(v.string(), v.uuid());

/**
 * Every mutation changes how a message appears in the lists. The client names the list instances
 * it holds or will show next (inbox and archived), so they never show a stale read/archived state.
 */
const LIST_INSTANCES = 2;

/** Newest first. The default view hides archived messages; `archived: true` shows only them. */
export const listMessages = query(v.object({ archived: v.boolean() }), async ({ archived }) => {
	requireOwner();
	const rows = await db
		.select({
			id: contactMessage.id,
			name: contactMessage.name,
			email: contactMessage.email,
			createdAt: contactMessage.createdAt,
			readAt: contactMessage.readAt,
			notified: contactMessage.notified
		})
		.from(contactMessage)
		.where(archived ? isNotNull(contactMessage.archivedAt) : isNull(contactMessage.archivedAt))
		.orderBy(desc(contactMessage.createdAt));
	return rows.map(({ readAt, createdAt, ...row }): InboxItem => ({
		...row,
		createdAt: createdAt.toISOString(),
		read: readAt !== null
	}));
});

export const getMessage = query(messageId, async (id): Promise<InboxMessage> => {
	requireOwner();
	const [row] = await db
		.select({
			id: contactMessage.id,
			name: contactMessage.name,
			email: contactMessage.email,
			message: contactMessage.message,
			locale: contactMessage.locale,
			createdAt: contactMessage.createdAt,
			readAt: contactMessage.readAt,
			archivedAt: contactMessage.archivedAt,
			notified: contactMessage.notified
		})
		.from(contactMessage)
		.where(eq(contactMessage.id, id));
	if (!row) error(404, 'Message not found');
	const { readAt, archivedAt, createdAt, ...rest } = row;
	return {
		...rest,
		createdAt: createdAt.toISOString(),
		read: readAt !== null,
		archived: archivedAt !== null
	};
});

/** Called when the detail view opens. Keeps the first read time. */
export const markRead = command(messageId, async (id) => {
	requireOwner();
	await db
		.update(contactMessage)
		.set({ readAt: new Date() })
		.where(and(eq(contactMessage.id, id), isNull(contactMessage.readAt)));
	void getMessage(id).refresh();
	await requested(listMessages, LIST_INSTANCES).refreshAll();
});

export const setArchived = command(
	v.object({ id: messageId, archived: v.boolean() }),
	async ({ id, archived }) => {
		requireOwner();
		const rows = await db
			.update(contactMessage)
			.set({ archivedAt: archived ? new Date() : null })
			.where(eq(contactMessage.id, id))
			.returning({ id: contactMessage.id });
		if (rows.length === 0) error(404, 'Message not found');
		void getMessage(id).refresh();
		await requested(listMessages, LIST_INSTANCES).refreshAll();
	}
);

/** Hard delete; the UI confirms first. */
export const deleteMessage = command(messageId, async (id) => {
	requireOwner();
	const rows = await db
		.delete(contactMessage)
		.where(eq(contactMessage.id, id))
		.returning({ id: contactMessage.id });
	if (rows.length === 0) error(404, 'Message not found');
	await requested(listMessages, LIST_INSTANCES).refreshAll();
});
