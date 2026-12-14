export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

const base =
	'inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap select-none transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50';

const variants: Record<ButtonVariant, string> = {
	primary: 'bg-accent text-on-accent hover:bg-accent/90',
	secondary: 'border border-border bg-surface text-fg hover:bg-surface-2',
	ghost: 'text-fg hover:bg-surface-2'
};

const sizes: Record<ButtonSize, string> = {
	sm: 'h-8 px-3 text-sm',
	md: 'h-10 px-5 text-sm',
	lg: 'h-12 px-6 text-base'
};

/** Button look, shared by `<Button>` and anything that must look like one. */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
	return `${base} ${variants[variant]} ${sizes[size]}`;
}

/** Shared look for text fields. */
export const fieldClasses =
	'w-full rounded-lg border border-border bg-surface px-3 py-2 text-fg placeholder:text-faint transition-colors duration-150 hover:border-muted focus-visible:border-accent disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-red-500';
