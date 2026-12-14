<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { toast, Toaster } from 'svelte-sonner';
	import { logout } from '#lib/remote/admin-content.remote.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const NAV = [
		{
			label: 'Content',
			links: [
				{ href: resolve('/admin'), label: 'Dashboard', exact: true },
				{ href: resolve('/admin/projects'), label: 'Projects' },
				{ href: resolve('/admin/experiences'), label: 'Experiences' },
				{ href: resolve('/admin/education'), label: 'Education' },
				{ href: resolve('/admin/certifications'), label: 'Certifications' },
				{ href: resolve('/admin/skills'), label: 'Skills' },
				{ href: resolve('/admin/profile'), label: 'Profile' }
			]
		},
		{
			label: 'Operations',
			links: [
				{ href: resolve('/admin/media'), label: 'Media' },
				{ href: resolve('/admin/resume'), label: 'Résumé' },
				{ href: resolve('/admin/inbox'), label: 'Inbox' },
				{ href: resolve('/admin/integrations'), label: 'Integrations' }
			]
		}
	];

	const isCurrent = (href: string, exact = false) =>
		exact
			? page.url.pathname === href
			: page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);

	let signingOut = $state(false);

	async function signOut() {
		signingOut = true;
		try {
			await logout();
			await goto(resolve('/admin/login'), { invalidateAll: true });
		} catch {
			toast.error('Signing out failed. Try again.');
		} finally {
			signingOut = false;
		}
	}
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if data.owner}
	<div class="min-h-dvh bg-bg text-fg md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
		<nav
			aria-label="Backoffice"
			class="flex flex-col gap-6 border-b border-border bg-surface p-4 md:sticky md:top-0 md:h-dvh md:border-r md:border-b-0"
		>
			<p class="font-semibold">Backoffice</p>
			{#each NAV as group (group.label)}
				<div class="grid gap-1">
					<p class="px-2 text-xs tracking-wide text-faint uppercase">{group.label}</p>
					<ul class="grid gap-0.5">
						{#each group.links as link (link.href)}
							{@const current = isCurrent(link.href, link.exact)}
							<li>
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- hrefs are resolved above -->
								<a
									href={link.href}
									aria-current={current ? 'page' : undefined}
									class={[
										'block rounded-md px-2 py-1.5 text-sm',
										current ? 'bg-surface-2 text-fg' : 'text-muted hover:bg-surface-2 hover:text-fg'
									]}>{link.label}</a
								>
							</li>
						{/each}
					</ul>
				</div>
			{/each}
			<div class="mt-auto grid gap-2 border-t border-border pt-4">
				<p class="truncate px-2 text-xs text-muted">{data.owner.name}</p>
				<button
					type="button"
					class="rounded-md px-2 py-1.5 text-left text-sm text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-50"
					disabled={signingOut}
					onclick={signOut}>{signingOut ? 'Signing out…' : 'Log out'}</button
				>
			</div>
		</nav>
		<main class="min-w-0 px-4 py-6 md:px-8">
			{@render children()}
		</main>
	</div>
{:else}
	{@render children()}
{/if}

<Toaster theme="dark" position="bottom-right" richColors closeButton />
