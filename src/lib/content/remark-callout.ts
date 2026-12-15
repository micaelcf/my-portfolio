import type { Blockquote, Paragraph, Root } from 'mdast';
import { visit } from 'unist-util-visit';

export type CalloutType = 'note' | 'tip' | 'warning';
export type CalloutLabels = Record<CalloutType, string>;

// GFM alert marker: `[!NOTE]` alone on the first line of a blockquote. The line may end with a
// hard break (trailing spaces or `\`), which mdast parses as a separate `break` node.
const MARKER = /^\[!(note|tip|warning)\][\t ]*(?:\r?\n|$)/i;

/**
 * Turns `> [!NOTE]`, `> [!TIP]` and `> [!WARNING]` blockquotes into
 * `<aside class="callout callout-<type>">` led by a localized `<p class="callout-title">`.
 * Unknown markers stay plain blockquotes.
 */
export default function remarkCallout(options: { labels: CalloutLabels }) {
	return (tree: Root) => {
		visit(tree, 'blockquote', (node: Blockquote) => {
			const first = node.children[0];
			if (first?.type !== 'paragraph') return;
			const head = first.children[0];
			if (head?.type !== 'text') return;
			const match = MARKER.exec(head.value);
			if (!match) return;
			const rest = head.value.slice(match[0].length);
			if (rest === '') {
				const next = first.children[1];
				const hardBreak = !match[0].endsWith('\n') && next?.type === 'break';
				// `[!NOTE]` directly followed by inline markup on the same line is not a marker.
				if (!match[0].endsWith('\n') && next !== undefined && !hardBreak) return;
				first.children.splice(0, hardBreak ? 2 : 1);
			} else {
				head.value = rest;
			}
			if (first.children.length === 0) node.children.shift();

			const type = match[1].toLowerCase() as CalloutType;

			const title: Paragraph = {
				type: 'paragraph',
				children: [{ type: 'text', value: options.labels[type] }],
				data: { hProperties: { className: ['callout-title'] } }
			};
			node.children.unshift(title);
			node.data = {
				...node.data,
				hName: 'aside',
				hProperties: { className: ['callout', `callout-${type}`] }
			};
		});
	};
}
