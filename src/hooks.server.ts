import { json, redirect, type RequestEvent } from '@sveltejs/kit';
import { sequence, type Handle, type ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { loadLocales, runWithLocale } from 'wuchale/load-utils/server';
import { auth } from '#lib/server/auth.ts';
import { LOCALES, localeFromPath } from '#lib/i18n/locale.ts';
import * as main from './locales/main.loader.server.svelte.js';

export const init: ServerInit = async () => {
	await loadLocales(main.key, main.loadCount, main.loadCatalog, [...LOCALES]);
};

/** Locale from the URL prefix; backoffice and API are English. Sets `<html lang>`. */
export const handleI18n: Handle = async ({ event, resolve }) => {
	const p = event.url.pathname;
	const backoffice = p === '/admin' || p.startsWith('/admin/') || p.startsWith('/api/');
	const locale = backoffice ? 'en' : localeFromPath(p);
	return await runWithLocale(locale, () =>
		resolve(event, { transformPageChunk: ({ html }) => html.replace('%lang%', locale) })
	);
};

/** Only backoffice, auth API and remote calls ever touch the session (public ISR pages never do). */
export function needsSession(event: Pick<RequestEvent, 'url' | 'isRemoteRequest'>): boolean {
	const p = event.url.pathname;
	return (
		event.isRemoteRequest ||
		p === '/admin' ||
		p.startsWith('/admin/') ||
		p.startsWith('/api/auth/') ||
		p.startsWith('/api/admin/')
	);
}

export const handleAuth: Handle = async ({ event, resolve }) => {
	if (!needsSession(event)) return resolve(event);
	const session = await auth.api.getSession({ headers: event.request.headers });
	if (session) {
		event.locals.session = session.session;
		event.locals.user = session.user;
	}
	return svelteKitHandler({ event, resolve, auth, building });
};

export const guardAdmin: Handle = ({ event, resolve }) => {
	const p = event.url.pathname;
	if (!event.locals.user) {
		if ((p === '/admin' || p.startsWith('/admin/')) && p !== '/admin/login') {
			redirect(303, '/admin/login');
		}
		if (p.startsWith('/api/admin/')) {
			return json({ message: 'Unauthorized' }, { status: 401 });
		}
	}
	return resolve(event);
};

export const handle: Handle = sequence(handleI18n, handleAuth, guardAdmin);
