<script lang="ts">
  import { onMount } from 'svelte';
  import { staticAsset } from '#lib/utils/asset';
  import { slide } from 'svelte/transition';
  import { asset } from '$app/paths';
  import { t } from 'svelte-i18n';
  import { imageSize, type LocalImage } from '#lib/config/localImages';

  /**
   * Герб малюється на висоту 20 px, а ширину бере з власної пропорції. Без
   * `width`/`height` до завантаження ця ширина дорівнює нулю, і підпис поруч
   * зсувається рівно в мить, коли файл приходить, — CLS у рядку, що й так їде.
   */
  const CREST = '/moment-of-silence/Lesser_Coat_of_Arms_of_Ukraine_(bw).svg' satisfies LocalImage;
  const crestSize = imageSize(CREST);

  let {
    visible = false,
    mode = 'time',
    startTime = '09:00',
    endTime = '09:03',
    preview = false,
    enableSound = false,
    show = $bindable(false)
  } = $props();

  let audioElement = $state<HTMLAudioElement | null>(null);

  function checkTime() {
    if (preview) {
      show = true;
      return;
    }
    
    if (!visible) {
      show = false;
      return;
    }

    if (mode === 'always') {
      show = true;
      return;
    }

    const now = new Date();
    const kyivTime = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Kyiv',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(now);

    show = kyivTime >= startTime && kyivTime < endTime;
  }

  onMount(() => {
    checkTime();
    const interval = setInterval(checkTime, 1000);
    return () => clearInterval(interval);
  });

  $effect(() => {
    // Явне читання станів створює залежність $effect — це не мертвий вираз.
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    void visible, void mode, void startTime, void endTime, void preview;
    checkTime();
  });

  $effect(() => {
    if (show && enableSound && audioElement) {
      audioElement.play().catch(err => {
        console.warn('Ticker audio playback failed:', err);
      });
    } else if (audioElement) {
      audioElement.pause();
      audioElement.currentTime = 0;
    }
  });
</script>

{#if show}
<div class="ticker-header" data-testid="ticker-header" transition:slide={{ duration: 250 }}>
  {#if enableSound}
    <audio 
      bind:this={audioElement} 
      src={asset('audio/metronome.m4a')} 
      loop 
      preload="auto"
    ></audio>
  {/if}
  
  <div class="ticker-track">
    <!-- Duplicate content for seamless loop -->
    <div class="ticker-content">
      {#each { length: 4 } as _, i (i)}
        <div class="ticker-item">
          <img src={staticAsset(CREST)} alt={$t('ticker.coatOfArms')} width={crestSize.width} height={crestSize.height}>
          <p>{$t('ticker.title')}</p>
        </div>
      {/each}
    </div>
    <div class="ticker-content" aria-hidden="true">
      {#each { length: 4 } as _, i (i)}
        <div class="ticker-item">
          <img src={staticAsset(CREST)} alt={$t('ticker.coatOfArms')} width={crestSize.width} height={crestSize.height}>
          <p>{$t('ticker.title')}</p>
        </div>
      {/each}
    </div>
  </div>
</div>
{/if}

<style>
.ticker-header {
  background: #212121;
  overflow: hidden;
  height: 65px;
  position: relative;
  width: 100%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
}

.ticker-track {
  display: flex;
  width: max-content;
  /* Use 3D transform for GPU acceleration */
  transform: translate3d(0, 0, 0);
  animation: ticker-move 40s linear infinite;
  will-change: transform;
}

.ticker-content {
  display: flex;
  align-items: center;
  gap: 4rem;
  padding-right: 4rem;
}

.ticker-item {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  white-space: nowrap;
}

p {
  /*
   * Шрифт САЙТУ, а не власний. Тут стояло `'Roboto', sans-serif` — а Roboto у
   * проєкті ніде не підключений: жодного `@font-face`, жодного Google Fonts.
   * Тобто рядок мовчки падав у системний sans-serif, і біжучий рядок був
   * ЄДИНИМ місцем сайту не в e-Ukraine — на Android схожим, на Windows і Mac
   * помітно чужим.
   *
   * Вага 600 лишається, хоч файлів у e-Ukraine два — 400 і 700. Це не
   * синтетичне потовщення: за правилом добору ваг для запиту 600 браузер
   * спершу шукає вагу ≥ 600 і бере справжній 700.
   */
  font-family: var(--font-main);
  color: #ffffff;
  text-transform: uppercase;
  margin: 0;
  font-size: 1.2rem;
  font-weight: 600;
  letter-spacing: 0.05em;
}

img {
  height: 20px;
  /*
   * `width: auto` явно: атрибути `width`/`height` у тезі задають розмір у
   * пікселях, і без цього рядка герб намалювався б на 330 px завширшки. Разом
   * із заданою висотою браузер бере пропорцію з атрибутів і виводить ~14 px —
   * ту саму ширину, що й після завантаження файлу, але ВІДРАЗУ.
   */
  width: auto;
  display: block;
}

@keyframes ticker-move {
  from {
    transform: translate3d(0, 0, 0);
  }
  to {
    /* Move by exactly half the track width (one content block) */
    transform: translate3d(-50%, 0, 0);
  }
}

/* Pause animation if user prefers reduced motion */
@media (prefers-reduced-motion: reduce) {
  .ticker-track {
    animation-play-state: paused;
  }
}
</style>
