import { SvelteSet } from 'svelte/reactivity';
import { DUTIES, REQUIRED_VIDEO_IDS, type GuideRole } from '#lib/data/teacherGuide';
import {
	afterFill,
	afterStart,
	initialState,
	jumpTarget,
	previousStep,
	type Experience,
	type GuideState,
	type GuideStep
} from '#lib/data/teacherGuideFlow';
import { clearProgress, loadProgress, saveProgress } from '#lib/services/teacherGuideProgress';

/**
 * Стан опитувальника: поточний крок і відповіді (зберігаються в браузері) та два
 * поля повідомлення (НЕ зберігаються: прізвище й групи вводяться щоразу).
 *
 * Екземпляр створює сторінка, а не модуль: стан цього екрана нікому більше не
 * потрібен. `restore()` викликається в `onMount`, бо під prerender у Node
 * сховища немає, а читати його під час першого рендера означало б розбіжність
 * між HTML і гідрацією.
 */
export class TeacherGuideController {
	state = $state<GuideState>(initialState());
	surname = $state('');
	groups = $state('');

	/** Дані з браузера вже підтягнуті (до цього показується крок «start»). */
	restored = $state(false);

	restore(): void {
		this.state = loadProgress();
		this.restored = true;
	}

	private commit(patch: Partial<GuideState>): void {
		this.state = { ...this.state, ...patch };
		saveProgress(this.state);
	}

	goTo(step: GuideStep): void {
		this.commit({ step });
	}

	back(): void {
		this.commit({ step: previousStep(this.state) });
	}

	/** Натискання на пройдений пункт степера. Невідомий або майбутній крок ігнорується. */
	jumpTo(id: string): void {
		const target = jumpTarget(this.state, id);
		if (target) this.commit({ step: target });
	}

	restart(): void {
		clearProgress();
		this.state = initialState();
		this.surname = '';
		this.groups = '';
	}

	answerStart(experience: Experience): void {
		this.commit({ experience, step: afterStart(experience) });
	}

	toggleVideo(id: string): void {
		const watched = this.state.watched.includes(id)
			? this.state.watched.filter((x) => x !== id)
			: [...this.state.watched, id];
		this.commit({ watched });
	}

	continueToAccess(): void {
		this.commit({ step: 'access' });
	}

	/** «Так, я переглянув(ла) кожне відео» у вікні підтвердження: позначає решту й іде далі. */
	confirmVideos(): void {
		const watched = [...new SvelteSet([...this.state.watched, ...REQUIRED_VIDEO_IDS])];
		this.commit({ watched, step: 'access' });
	}

	formSent(): void {
		this.commit({ requested: true, step: 'fill' });
	}

	/** Зміна ролі скидає галочки: обов'язки в ролей різні. */
	chooseRole(role: GuideRole): void {
		if (this.state.role === role) return;
		this.commit({ role, duties: [] });
	}

	toggleDuty(id: string): void {
		const role = this.state.role;
		if (!role || !DUTIES[role].some((d) => d.id === id)) return;
		const duties = this.state.duties.includes(id)
			? this.state.duties.filter((x) => x !== id)
			: [...this.state.duties, id];
		this.commit({ duties });
	}

	filled(): void {
		if (!this.state.role) return;
		this.commit({ step: afterFill(this.state.role) });
	}

	/** «Так, усе це заповнено» у вікні підтвердження: ставить решту галочок і іде далі. */
	confirmDuties(): void {
		const role = this.state.role;
		if (!role) return;
		this.commit({ duties: DUTIES[role].map((d) => d.id), step: afterFill(role) });
	}
}
