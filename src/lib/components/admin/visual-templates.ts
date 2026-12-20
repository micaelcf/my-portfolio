/**
 * Starting points the case-study editor inserts. Each one is a working visual in the house style
 * (ByteByteGo-like cards, icons, steps and packets); docs/voice/visuals.md explains the parts.
 */
export const VISUAL_TEMPLATES = [
	{
		id: 'flow',
		label: 'Flow',
		text: `\`\`\`diagram wide A request, step by step
<svg viewBox="0 0 720 170">
  <title>Browser, API and database</title>
  <edge d="M200 80 H270" class="c1" packet="1.6" label="POST" lx="235" ly="64"/>
  <edge d="M450 80 H520" class="accent" packet="1.6" delay="0.8"/>
  <node x="20" y="40" w="180" h="80" icon="browser" label="Browser" sub="the user clicks" class="c1"/>
  <node x="270" y="40" w="180" h="80" icon="server" label="API" sub="validates, writes" class="accent"/>
  <node x="520" y="40" w="180" h="80" icon="database" label="Database" sub="one transaction" class="c5"/>
  <step n="1" x="34" y="40" class="c1"/>
  <step n="2" x="284" y="40"/>
  <step n="3" x="534" y="40" class="c5"/>
</svg>
\`\`\``
	},
	{
		id: 'architecture',
		label: 'Architecture',
		text: `\`\`\`diagram wide What runs where
<svg viewBox="0 0 720 260">
  <title>Clients, the backend and its stores</title>
  <edge d="M170 130 H250" class="c1" packet="1.8"/>
  <edge d="M470 100 H540" class="c5" packet="1.8" delay="0.6"/>
  <edge d="M470 160 H540" class="c3" packet="1.8" delay="1.2"/>
  <node x="20" y="90" w="150" h="80" icon="users" label="Clients" sub="web and mobile" class="c1"/>
  <group x="250" y="40" w="220" h="190" label="Backend" icon="server" class="c2"/>
  <node x="270" y="70" w="180" h="56" icon="code" label="API" class="c2"/>
  <node x="270" y="146" w="180" h="56" icon="process" label="Worker" class="c2"/>
  <node x="540" y="70" w="160" h="56" icon="database" label="Database" class="c5"/>
  <node x="540" y="140" w="160" h="56" icon="layers" label="Queue" class="c3"/>
</svg>
\`\`\``
	},
	{
		id: 'sequence',
		label: 'Sequence',
		text: `\`\`\`diagram Who talks to whom, in order
<svg viewBox="0 0 720 280">
  <title>Client, API and worker over time</title>
  <line x1="120" y1="84" x2="120" y2="264" class="ghost"/>
  <line x1="360" y1="84" x2="360" y2="264" class="ghost"/>
  <line x1="600" y1="84" x2="600" y2="264" class="ghost"/>
  <node x="40" y="20" w="160" h="56" icon="browser" label="Client" class="c1"/>
  <node x="280" y="20" w="160" h="56" icon="server" label="API" class="c2"/>
  <node x="520" y="20" w="160" h="56" icon="process" label="Worker" class="c5"/>
  <edge d="M120 120 H352" class="c1" label="POST /jobs" lx="236" ly="110"/>
  <edge d="M360 160 H128" class="dash" label="202 Accepted" lx="244" ly="150"/>
  <edge d="M360 200 H592" class="c5" packet="1.6" label="enqueue" lx="476" ly="190"/>
  <edge d="M600 240 H128" class="ok" packet="2" label="result, live" lx="364" ly="230"/>
  <step n="1" x="100" y="120" class="c1"/>
  <step n="2" x="380" y="160" class="c2"/>
  <step n="3" x="380" y="200" class="c5"/>
  <step n="4" x="620" y="240" class="ok"/>
</svg>
\`\`\``
	},
	{
		id: 'compare',
		label: 'Before / after',
		text: `\`\`\`diagram wide Before and after
<svg viewBox="0 0 720 220">
  <title>The old way and the new way</title>
  <edge d="M340 110 H380" class="accent" packet="1.4"/>
  <group x="16" y="26" w="320" h="180" label="Before" icon="warning" class="bad"/>
  <node x="36" y="56" w="280" h="56" icon="edit" label="Invoices typed by hand" sub="every month end" class="bad"/>
  <node x="36" y="128" w="280" h="56" icon="clock" label="Days to close a month" sub="and errors to chase" class="bad"/>
  <group x="384" y="26" w="320" h="180" label="After" icon="check" class="ok"/>
  <node x="404" y="56" w="280" h="56" icon="invoice" label="Closed by the platform" sub="frozen at close" class="ok"/>
  <node x="404" y="128" w="280" h="56" icon="timer" label="Minutes" sub="one transaction" class="ok"/>
</svg>
\`\`\``
	},
	{
		id: 'timeline',
		label: 'Timeline',
		text: `\`\`\`diagram wide How it unfolded
<svg viewBox="0 0 720 170">
  <title>From discovery to production</title>
  <edge d="M40 60 H680" class="thick faint" head="none"/>
  <packet d="M40 60 H680" dur="4" class="accent"/>
  <step n="1" x="90" y="60" class="c1"/>
  <step n="2" x="330" y="60" class="c2"/>
  <step n="3" x="630" y="60"/>
  <node x="20" y="90" w="140" h="56" icon="search" label="Discovery" sub="week 1" class="c1"/>
  <node x="260" y="90" w="140" h="56" icon="rocket" label="First release" sub="week 3" class="c2"/>
  <node x="560" y="90" w="140" h="56" icon="check" label="Production" sub="week 6" class="accent"/>
</svg>
\`\`\``
	},
	{
		id: 'chart',
		label: 'Bar chart',
		text: `\`\`\`chart Lower is better
title: p95 latency
unit: ms
Before | 840
After | 120 | accent
\`\`\``
	}
] as const;
