import { toast } from 'svelte-sonner';

/** Lists stay on screen long enough to be read. */
export const LIST_TOAST_MS = 15_000;

/** An experience that published projects still link cannot be unpublished or deleted. */
export function notifyLinkedProjects(action: 'unpublish' | 'delete', slugs: string[]): void {
	toast.error(`Cannot ${action}: published projects still link this experience`, {
		description: `Unpublish or relink these projects first: ${slugs.join(', ')}`,
		duration: LIST_TOAST_MS
	});
}

/** Success toast, or a warning naming every public path whose revalidation failed. */
export function notifyRevalidated(message: string, failed: string[]): void {
	if (failed.length === 0) {
		toast.success(message);
		return;
	}
	toast.warning(`${message}, but ${failed.length} page(s) were not revalidated`, {
		description: `${failed.join(', ')}. Use “Revalidate everything” on the dashboard to retry.`,
		duration: LIST_TOAST_MS
	});
}
