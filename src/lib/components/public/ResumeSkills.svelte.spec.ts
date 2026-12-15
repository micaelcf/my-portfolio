import { page } from 'vite-plus/test/browser';
import { describe, expect, it } from 'vite-plus/test';
import { render } from 'vitest-browser-svelte';
import ResumeSkills from './ResumeSkills.svelte';

describe('ResumeSkills', () => {
	it('renders a skill listed twice (content saved before the editor deduplicated) as two chips', async () => {
		await render(ResumeSkills, {
			props: { groups: [{ name: 'Frontend', skills: ['Svelte', 'CSS', 'Svelte'] }] }
		});

		await expect.element(page.getByRole('heading', { name: 'Frontend' })).toBeInTheDocument();
		expect(page.getByText('Svelte', { exact: true }).elements()).toHaveLength(2);
		expect(page.getByText('CSS', { exact: true }).elements()).toHaveLength(1);
	});
});
