/**
 * Flags the mechanical breaks of docs/voice/voice.md (hard rules) in published text: em dashes,
 * bold-led bullets, banned words, setup/payoff and the rest a regex can see. Judgment calls
 * (rhythm, rule of three, landing sentences) stay with the writer.
 *
 *   vp run voice:lint                     # content/projects/*.md and *.ts
 *   vpx scripts/voice-lint.ts <file…>     # any files (.md bodies, .ts content, .txt drafts)
 *
 * Code is skipped (fenced blocks and inline code), except ```diagram and ```chart blocks, whose
 * labels are published text. Exits 1 when anything is flagged.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

type Rule = { name: string; pattern: RegExp };

const shared: Rule[] = [
	{ name: 'em dash', pattern: /—/g },
	{ name: 'spaced en dash used as a dash', pattern: / – /g },
	{ name: 'bold-led bullet', pattern: /^[ \t]*(?:[-*]|\d+\.)[ \t]+\*\*[^*\n]+\*\*/gm },
	{ name: 'emoji', pattern: /\p{Extended_Pictographic}/gu }
];

const en: Rule[] = [
	{
		name: 'antithesis',
		pattern:
			/\b(?:not just|not only|isn't just|is not just|more than just|it's not (?:about )?\w+(?: \w+)?, it's)\b/gi
	},
	{
		name: 'filler intensifier',
		pattern: /\b(?:genuinely|really|truly|actually|literally|incredibly)\b/gi
	},
	{
		name: 'corporate verb',
		pattern:
			/\b(?:leverag\w*|utiliz\w*|underscor\w*|facilitat\w*|empower\w*|streamlin\w*|showcas\w*|delv\w*|foster\w*|reflect(?:s|ed|ing)?)\b/gi
	},
	{
		name: 'buzzword',
		pattern:
			/\b(?:robust|seamless(?:ly)?|cutting[- ]edge|pivotal|crucial|game[- ]changer|world[- ]class|state[- ]of[- ]the[- ]art|best[- ]in[- ]class|testament|synergy)\b/gi
	},
	{
		name: 'performed enthusiasm',
		pattern: /\b(?:excited to|thrilled|passionate about|super excited)\b/gi
	},
	{
		name: 'throat-clearing',
		pattern:
			/\b(?:it's worth noting|it is worth noting|let's dive|dive into|in today's|needless to say|at the end of the day)\b/gi
	},
	{ name: 'hedging qualifier', pattern: /\b(?:arguably|somewhat|it could be said)\b/gi },
	{
		name: 'setup and payoff',
		pattern:
			/\b(?:the result|the catch|the twist|the kicker|the answer)\?|\bhere's the thing\b|\bthe deciding argument:/gi
	}
];

/** `\b` is ASCII-only in JS: Portuguese words end in letters like "ó" and "í". */
const words = (alternatives: string) =>
	new RegExp(`(?<!\\p{L})(?:${alternatives})(?!\\p{L})`, 'giu');

const pt: Rule[] = [
	{ name: 'antítese', pattern: words('não é só|não é apenas|não apenas|mais do que apenas') },
	{
		name: 'muleta',
		pattern: words('vale ressaltar|vale destacar|em suma|é importante notar|no mundo de hoje')
	},
	{
		name: 'palavra de efeito',
		pattern: words(
			'robust[oa]s?|alavanc\\p{L}*|crucial|cruciais|de ponta(?! a ponta)|incrível|incríveis|revolucionári\\p{L}+|potencializ\\p{L}+'
		)
	},
	{ name: 'intensificador', pattern: words('realmente|genuinamente|verdadeiramente|literalmente') },
	{
		name: 'entusiasmo encenado',
		pattern: words('animado em compartilhar|feliz em anunciar|apaixonado por')
	}
];

/** Blanks code so line numbers survive: fenced blocks (except visuals) and inline code. */
function prose(text: string): string {
	return text
		.replace(/^(```+)(\w*)[^\n]*\n[\s\S]*?^\1\s*$/gm, (block, _fence, lang: string) =>
			lang === 'diagram' || lang === 'chart'
				? block.replace(/<[^>]*>/g, (tag) => ' '.repeat(tag.length))
				: block.replace(/[^\n]/g, ' ')
		)
		.replace(/`[^`\n]+`/g, (code) => ' '.repeat(code.length));
}

function lint(file: string): string[] {
	const text = prose(readFileSync(file, 'utf8'));
	const rules = [...shared, ...(basename(file).includes('.pt-BR.') ? pt : en)];
	const found: string[] = [];
	for (const { name, pattern } of rules) {
		for (const match of text.matchAll(pattern)) {
			const line = text.slice(0, match.index).split('\n').length;
			const excerpt = text.split('\n')[line - 1].trim().slice(0, 100);
			found.push(`${file}:${line}  ${name}: "${match[0].trim()}"  ${excerpt}`);
		}
	}
	const questions = text.match(/\b(?:Why|Por quê)\?\s+(?:Because|Porque)\b/gi)?.length ?? 0;
	if (questions > 2) found.push(`${file}  self-asked question used ${questions} times (max 2)`);
	return found;
}

const args = process.argv.slice(2);
const dir = 'content/projects';
const files =
	args.length > 0
		? args
		: readdirSync(dir)
				.filter((name) => /\.(?:md|ts)$/.test(name) && name !== 'index.ts')
				.map((name) => join(dir, name));

const problems = files.flatMap(lint);
for (const problem of problems) console.log(problem);
console.log(
	problems.length === 0
		? `voice:lint: ${files.length} files clean`
		: `voice:lint: ${problems.length} problems in ${files.length} files`
);
process.exitCode = problems.length === 0 ? 0 : 1;
