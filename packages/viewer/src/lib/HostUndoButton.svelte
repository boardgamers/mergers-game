<script lang="ts">
	import type { ViewerStore } from "./store.svelte";

	let { store }: { store: ViewerStore } = $props();
	const remaining = $derived(
		store.hostUndoState.expiresAt === null
			? null
			: Math.max(0, Math.ceil((store.hostUndoState.expiresAt - store.hostUndoState.now) / 1000))
	);
	const countdown = $derived(
		remaining === null
			? ""
			: new Intl.NumberFormat(store.locale, {
					style: "unit",
					unit: "second",
					unitDisplay: "short",
				}).format(remaining)
	);
</script>

{#if store.canHostUndo}
	<button
		type="button"
		class="actionable host-undo"
		disabled={store.hostUndoState.pending}
		onclick={() => store.requestHostUndo()}
	>
		<svg
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			aria-hidden="true"><path d="M9 4 3 10l6 6M3 10h11a7 7 0 0 1 0 14" transform="translate(0 -2)" /></svg
		>
		{store.lang.t("undo.host")}
		{#if remaining !== null}<span class="countdown">{countdown}</span>{/if}
	</button>
{/if}

<style>
	.host-undo {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-block: 8px;
		margin-inline: auto 0;
		padding: 8px 12px;
		min-height: 44px;
		background: var(--page);
		color: var(--ink);
		font: inherit;
		border: 1px solid var(--border);
		border-radius: 6px;
	}
	.countdown {
		font-variant-numeric: tabular-nums;
		opacity: 0.8;
	}
	.host-undo:disabled {
		opacity: 0.55;
		cursor: wait;
	}
</style>
