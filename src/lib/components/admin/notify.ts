import { toast } from 'svelte-sonner';

/** Lists stay on screen long enough to be read. */
export const LIST_TOAST_MS = 15_000;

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
