<script lang="ts">
	import { onMount } from 'svelte';
	import { mountStarfield, type StarfieldHandle } from './engine/starfieldHost';

	let {
		color = '#cfe4ff',
		paused = false
	}: {
		color?: string;
		paused?: boolean;
	} = $props();

	let canvas: HTMLCanvasElement;
	let field: StarfieldHandle | undefined;

	// Значення читаються ОКРЕМИМ рядком: інакше при ще порожньому `field` ефект
	// лишився б без залежностей і більше не запускався.
	$effect(() => {
		const колір = color;
		field?.setColor(колір);
	});

	$effect(() => {
		const увімкнено = !paused;
		field?.setActive(увімкнено);
	});

	onMount(() => {
		field = mountStarfield(canvas, color, !paused);
		return () => field?.destroy();
	});
</script>

<canvas bind:this={canvas} class="starfield"></canvas>

<style>
	.starfield {
		display: block;
		width: 100%;
		height: 100%;
		/* Зірки — оформлення: кліки мусять доходити до портретів під ними. */
		pointer-events: none;
		background: transparent;
	}
</style>
