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

const LOCALE_ALIAS = /^\/(en|pt-br)(\/.*)?$/i;

/**
 * The hreflang codes the site publishes, guessed as URL prefixes: `/en/*` → the unprefixed path,
 * `/pt-BR/*` (any case) → `/pt/*`, path and query kept. Everything else is untouched. On Vercel
 * the CDN answers these first (vercel.ts: a 308 from here would be ISR-cached without its
 * query); this one serves local dev and `vp preview`.
 */
export const handleLocaleAliases: Handle = ({ event, resolve }) => {
	const match = LOCALE_ALIAS.exec(event.url.pathname);
	if (!match) return resolve(event);
	// One leading slash only: `/en//evil.com` must not become the protocol-relative `//evil.com`.
	const tail = (match[2] ?? '').replace(/^[/\\]+/, '');
	const rest = tail ? `/${tail}` : '';
	const path = match[1].toLowerCase() === 'en' ? rest || '/' : `/pt${rest}`;
	return new Response(null, { status: 308, headers: { location: path + event.url.search } });
};

/**
 * Hardening headers, set on the response here so ISR stores them with the page. Framing and
 * feature policy only matter to documents; nothing in the app is framed (no iframes, admin
 * included). No CSP yet: ISR freezes the HTML, so per-request nonces can't work, and hash mode
 * (`kit.csp`) needs the inline theme script, analytics and the cursor checked under it first.
 */
export const handleSecurityHeaders: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	const headers = response.headers;
	if (!headers.has('x-content-type-options')) headers.set('x-content-type-options', 'nosniff');
	headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	if (headers.get('content-type')?.startsWith('text/html')) {
		headers.set('x-frame-options', 'DENY');
		headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
	}
	return response;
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

export const handle: Handle = sequence(
	handleSecurityHeaders,
	handleLocaleAliases,
	handleI18n,
	handleAuth,
	guardAdmin
);
