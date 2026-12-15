<script lang="ts">
	import { MotionDiv } from '@humanspeak/svelte-motion';
	import { Dialog } from 'bits-ui';
</script>

<MotionDiv data-testid="motion-box" initial={{ y: 8 }} animate={{ y: 0 }}>motion</MotionDiv>

<Dialog.Root>
	<Dialog.Trigger>Open dialog</Dialog.Trigger>
	<Dialog.Portal>
		<Dialog.Content>
			<Dialog.Title>Smoke</Dialog.Title>
			<p>Dialog body</p>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
