import { page } from 'vite-plus/test/browser';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import { emptyDoc } from '#lib/content/docs.ts';
import { translateToPtBr } from '../translate.ts';
import ExperienceEditor from './ExperienceEditor.svelte';
import ProjectEditor from './ProjectEditor.svelte';

vi.mock('svelte-sonner', () => ({
	toast: { error: vi.fn<() => void>(), warning: vi.fn<() => void>(), success: vi.fn<() => void>() }
}));
vi.mock('../translate.ts', () => ({ translateToPtBr: vi.fn<typeof translateToPtBr>() }));
vi.mock('#lib/remote/admin-content.remote.ts', () => ({
	resolveMedia: () => ({ current: {} }),
	saveEntry: vi.fn<() => void>(),
	publishEntry: vi.fn<() => void>(),
	unpublishEntry: vi.fn<() => void>(),
	discardEntry: vi.fn<() => void>()
}));
vi.mock('#lib/remote/admin-media.remote.ts', () => ({ listMedia: () => null }));

function pendingTranslation() {
	const { promise, resolve } = Promise.withResolvers<string | null>();
	vi.mocked(translateToPtBr).mockImplementation(() => promise);
	return resolve;
}

afterEach(() => {
	vi.clearAllMocks();
});

/**
 * Removes the first of two rows while its pt-BR translation is pending: the surviving row (the
 * second, renumbered 1) is not translating and keeps its own empty pt-BR once the reply lands.
 */
async function removeWhileTranslating(label: string, remove: string, survivorEn: string) {
	const resolve = pendingTranslation();
	await page.getByRole('button', { name: `Translate ${label} to pt-BR` }).click();
	await page.getByRole('button', { name: remove }).click();

	const translate = page.getByRole('button', { name: `Translate ${label} to pt-BR` });
	await expect.element(translate).toHaveTextContent('Translate to pt-BR');
	await expect.element(page.getByLabelText(`${label} (EN)`)).toHaveValue(survivorEn);

	resolve('Tradução da primeira');
	await expect.element(translate).toBeEnabled();
	await expect.element(page.getByLabelText(`${label} (pt-BR)`)).toHaveValue('');
}

describe('editor rows keep their identity', () => {
	it('experience highlights', async () => {
		const draft = emptyDoc('experience');
		draft.highlights = [
			{ en: 'Shipped the first one', 'pt-BR': '' },
			{ en: 'Shipped the second one', 'pt-BR': '' }
		];
		await render(ExperienceEditor, {
			props: { entry: { id: 'e1', kind: 'experience', draft, published: null, featured: false } }
		});

		await removeWhileTranslating('Highlight 1', 'Remove highlight 1', 'Shipped the second one');
		expect(page.getByRole('button', { name: /^Remove highlight/ }).elements()).toHaveLength(1);
	});

	it('project metrics', async () => {
		const draft = emptyDoc('project');
		draft.metrics = [
			{ label: { en: 'Faster builds', 'pt-BR': '' }, value: '12×' },
			{ label: { en: 'Fewer incidents', 'pt-BR': '' }, value: '-80%' }
		];
		await render(ProjectEditor, {
			props: {
				entry: { id: 'p1', kind: 'project', draft, published: null, featured: false },
				experiences: []
			}
		});

		await removeWhileTranslating('Metric 1 label', 'Remove metric 1', 'Fewer incidents');
		await expect.element(page.getByLabelText('Metric 1 value')).toHaveValue('-80%');
	});
});
