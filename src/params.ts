import { defineParams } from '@sveltejs/kit/params';

/** `[[lang=lang]]` matches only `pt`; English has no URL prefix. */
export const params = defineParams({
	lang: (param: string) => (param === 'pt' ? 'pt' : undefined)
});
