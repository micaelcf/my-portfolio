import type { Blockquote, Paragraph, Root } from 'mdast';
import { visit } from 'unist-util-visit';

export type CalloutType = 'note' | 'tip' | 'warning';
export type CalloutLabels = Record<CalloutType, string>;

// GFM alert marker: `[!NOTE]` alone on the first line of a blockquote.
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
			// `[!NOTE]` directly followed by inline markup on the same line is not a marker.
			if (rest === '' && !match[0].endsWith('\n') && first.children.length > 1) return;

			const type = match[1].toLowerCase() as CalloutType;
			if (rest === '') first.children.shift();
			else head.value = rest;
			if (first.children.length === 0) node.children.shift();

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
