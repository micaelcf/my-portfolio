import { track as vercelTrack } from '@vercel/analytics';

/** The only custom events the site sends (contract/naming.md). */
export const ANALYTICS_EVENTS = [
	'theme_toggle',
	'resume_download',
	'contact_submit',
	'cursor_toggle'
] as const;

export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

export type AnalyticsProps = Record<string, string | number | boolean | null>;

const allowed: ReadonlySet<string> = new Set(ANALYTICS_EVENTS);

/** Sends a Vercel Web Analytics custom event. Client-only: call it from event handlers. */
export function track(name: AnalyticsEvent, props?: AnalyticsProps): void {
	if (!allowed.has(name)) return;
	vercelTrack(name, props);
}
