import * as v from 'valibot';

// Messages are created inside the functions so wuchale translates them in the current locale
// (a module-level string would freeze to the locale of the first request on the server).

const SINGLE_LINE = /^[^\r\n]*$/;

/** What the browser submits (hidden fields included). */
export type ContactInput = {
	name: string;
	email: string;
	message: string;
	locale: 'en' | 'pt-BR';
	token?: string;
	website?: string;
};

/** Validated, trimmed submission handed to `handleContact`. */
export type ContactData = Required<ContactInput>;

/** The contact form schema with messages in the current locale (client preflight + server). */
export function contactSchema(): v.GenericSchema<ContactInput, ContactData> {
	return v.object({
		// CR/LF is checked before trimming, so a trailing newline cannot slip through.
		name: v.pipe(
			v.string(),
			v.regex(SINGLE_LINE, 'Your name must fit on one line.'),
			v.trim(),
			v.minLength(1, 'Please enter your name.'),
			v.maxLength(100, 'Your name is too long (100 characters at most).')
		),
		email: v.pipe(
			v.string(),
			v.regex(SINGLE_LINE, 'Your email must fit on one line.'),
			v.trim(),
			v.minLength(1, 'Please enter your email.'),
			v.email('Please enter a valid email address.'),
			v.maxLength(254, 'Your email is too long.')
		),
		message: v.pipe(
			v.string(),
			v.trim(),
			v.minLength(10, 'Your message is too short (10 characters at least).'),
			v.maxLength(5000, 'Your message is too long (5000 characters at most).')
		),
		locale: v.picklist(['en', 'pt-BR']),
		token: v.optional(v.string(), ''),
		// Honeypot: any value is accepted here so the handler can reject bots silently.
		website: v.optional(v.string(), '')
	});
}

/** The only rejection a visitor sees from the server (contract/contact.md step 4). */
export function rateLimitedMessage(): string {
	return 'Too many messages from your network. Please try again later.';
}
