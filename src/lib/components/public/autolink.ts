/**
 * An `https:` URL in running text, without the punctuation that closes its sentence, quote or
 * bracket (`(DOI https://doi.org/10.1/x).` links `https://doi.org/10.1/x`).
 */
const URL_PART = /(https:\/\/\S+?)(?=[.,;:!?'"’”»)\]}>]*(?:\s|$))/;

/** Plain text split into text runs and links (`href` set), in order; empty runs dropped. */
export function linkParts(text: string): { text: string; href: string | null }[] {
	// `split` with a capture group puts each URL at an odd index.
	return text
		.split(URL_PART)
		.flatMap((part, i) => (part === '' ? [] : [{ text: part, href: i % 2 === 1 ? part : null }]));
}
