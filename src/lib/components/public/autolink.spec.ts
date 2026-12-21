import { describe, expect, it } from 'vite-plus/test';
import { linkParts } from './autolink.ts';

const hrefs = (text: string) => linkParts(text).flatMap((part) => part.href ?? []);

describe('linkParts', () => {
	it('links https URLs and keeps the text around them, in order', () => {
		expect(linkParts('Paper (DOI https://doi.org/10.1504/IJSNET.2022.122579). Its')).toEqual([
			{ text: 'Paper (DOI ', href: null },
			{
				text: 'https://doi.org/10.1504/IJSNET.2022.122579',
				href: 'https://doi.org/10.1504/IJSNET.2022.122579'
			},
			{ text: '). Its', href: null }
		]);
	});

	it('leaves closing punctuation, quotes and brackets out of the link', () => {
		expect(hrefs('See https://a.example/x.')).toEqual(['https://a.example/x']);
		expect(hrefs('"https://a.example/x", then')).toEqual(['https://a.example/x']);
		expect(hrefs('[https://a.example/x]')).toEqual(['https://a.example/x']);
		expect(hrefs('(https://a.example/x)!')).toEqual(['https://a.example/x']);
		expect(hrefs('“https://a.example/x”')).toEqual(['https://a.example/x']);
		expect(hrefs('end https://a.example/x?')).toEqual(['https://a.example/x']);
	});

	it('keeps punctuation inside a URL and links several URLs', () => {
		expect(hrefs('https://a.example/v1.2/x?q=1&r=2 and https://b.example/wiki/A_(b)_c.')).toEqual([
			'https://a.example/v1.2/x?q=1&r=2',
			'https://b.example/wiki/A_(b)_c'
		]);
	});

	it('links nothing in text without an https URL', () => {
		expect(linkParts('No link, http://plain.example only.')).toEqual([
			{ text: 'No link, http://plain.example only.', href: null }
		]);
	});
});
