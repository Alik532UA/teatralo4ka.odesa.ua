<script lang="ts">
	import { t } from 'svelte-i18n';

	interface Props {
		/** Що саме не прочиталося — людськими словами. */
		message: string;
		onretry: () => void;
		testIdPrefix: string;
	}

	let { message, onretry, testIdPrefix }: Props = $props();
</script>

<!--
	Збій читання в адмінці. Окремий стан, а не порожній перелік чи типова форма:
	і те, й інше підштовхує зберегти поверх справжніх даних.
-->
<div class="load-failed admin-card admin-panel" role="alert" data-testid="{testIdPrefix}-load-failed-message">
	<p>{message}</p>
	<button type="button" class="btn btn-primary" onclick={onretry} data-testid="{testIdPrefix}-retry-btn">
		{$t('error.retry')}
	</button>
</div>

<style>
	.load-failed {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 1rem;
	}
</style>
