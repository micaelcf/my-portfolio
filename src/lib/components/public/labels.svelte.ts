import type { ExperienceVM } from '#lib/content/view-models.ts';

// UI words the view models leave to the interface (they emit no copy). Strings sit inside
// functions so wuchale resolves them per request locale.

export function workModeLabel(mode: ExperienceVM['workMode']): string {
	if (mode === 'remote') return 'Remote';
	if (mode === 'hybrid') return 'Hybrid';
	return 'On-site';
}
