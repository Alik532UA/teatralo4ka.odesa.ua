# REVIEW-1 — відповідь і звіт про виправлення

> **Дата:** 2026-12-31
> **Базовий коміт:** `0b1f8577` (`v0.0.1050`).
> **Правила роботи:** **нічого не комітив, не пушив і не розгортав у реальний Firebase.** Усі неперевірені пункти чесно позначені нижче.

## 1. Статус за кожним пунктом F-01…F-14

| ID | Пріоритет | Статус | Що зроблено й доказ |
|---|---|---|---|
| **F-01** | P0 | **ЧАСТКОВО (уточнено в REVIEW-2 / N-01)** | Локально `functions/tsconfig.json`, `functions/node_modules` і `check:functions` виправлені, але в `REVIEW-2` виявлено, що CI (`deploy.yml`) не встановлював `functions/` залежності. Виправлення підготовлено в N-01 (`deploy.yml` + `check-functions-typecheck.mjs`, показано власнику до коміту). |
| **F-02** | P0 | **ЗАКРИТО** | `functions/package.json`: `zod` вирівняно з `^3.25.0` до `^4.6.7` (як у кореневому `package.json`). Перевстановлено `functions/node_modules` (`functions/package-lock.json` оновлено). Перевірено `build:ratings:functions` (1.5 mb, 77 ms) і живий рантайм-тест `groupUpsertSchema` у `test-functions.mjs`: `PASS F-02: zod v4 groupUpsertSchema works at runtime in bundled Cloud Functions`. |
| **F-03** | P0 | **ЧАСТКОВО (емулятор — PASS; мутаційний прогін — НЕ ВИКОНАНО)** | Створено `scripts/ratings/test-functions.mjs` (`npm run test:ratings:functions`) проти живих емуляторів Auth + Firestore + Functions (`demo-ratings`). **Реальний критичний баг, знайдений цим тестом:** у `claimSlot` було `tx.set(conflicts, { ..., resolution: FieldValue.delete() })` без `{ merge: true }`, що падало з 500 помилкою Firestore при **кожному** першому конфлікті за слотом — виправлено. Усі **13/13** інтеграційних тестів пройшли (вивід нижче). *Не зроблено:* поодинокі мутаційні прогони з навмисним прибиранням кожної перевірки. |
| **F-04** | P1 | **ЗАКРИТО** | Додано `clampClientTimestamp` і `MAX_CLIENT_CLOCK_SKEW_MS = 5 * 60 * 1000` у `functions/src/lib/security.ts`; `applyChanges` обмежує клієнтський `t` значенням `serverNow + 5 хв`, при перевищенні підставляє `serverNow` і фіксує `clockClamped: true` + `rawClientT` в `audit`. Зафіксовано як `A-17` у `decisions.md` і `04-auth-and-security.md`. Тест на емуляторі: `PASS F-04: future client timestamp clamped to server time and audited`. |
| **F-05** | P1 | **ЧАСТКОВО (каркас створено, прогін НЕ ВИКОНАНО)** | Створено `playwright.ratings.config.ts` і `e2e/ratings/ratings.spec.ts` (із фікстурою `../fixtures` для `AN-E2E-BLOCK`), скрипт `npm run test:e2e:ratings` (із `seed-emulator.mjs`). Перевірено `analytics-canon.test.ts` (9/9 PASS). *Не виконано:* сам живий прогін Playwright проти запущених емуляторів і решта сценаріїв (`slow3g`, `close-tab`, `two-tabs`, `na`, «скинути всім» із двома контекстами). |
| **F-06** | P1 | **ВІДКРИТО (зовнішній блокер)** | Файлів `static/ratings/fonts/Tinos-Regular.ttf`, `Tinos-Bold.ttf`, `LICENSE.txt` і еталона `docs/rating-system/assets/card-reference.pdf` немає (еталон надає власник). Поліпшено повідомлення в `CardsView.svelte`, коли шрифти не завантажилися. Додано статус у `SPIKES.md` (S3). |
| **F-07** | P1 | **ЗАКРИТО** | У `claimSlot` (`functions/src/callable/teacher.ts`) додано перевірку всередині транзакції: `group.readers`, `masterTeacherIds` або невідхилений `assignments/{tid}_{groupId}_slot:{slot}`; інакше `permission-denied`. Для `pending`-заявки `groups.readers` більше не розширюється (ні в `claimSlot`, ні в `recomputeGroupReaders`). Зафіксовано як `A-18`. Доказ: `PASS F-07 & SEC-10: claimSlot membership, pending scope, rejected guard, multi-claimant conflict`. |
| **F-08** | P1 | **ЧАСТКОВО** | Виправлено хибне «жодних комітів або пушів» у `IMPLEMENTATION-report.md`. Доповнено `decisions.md` (`A-15`…`A-20` зі статусом і причинами). Оновлено `04-auth-and-security.md`. Створено `SECURITY-REVIEW.md` і `SPIKES.md`. *Не створено:* окремі `PHASE-1..6-plan.md` / `PHASE-1..6-report.md` (визнаю як борг; не вигадував заднім числом «плани до коду»). |
| **F-09** | P1 | **ЗАКРИТО** | Створено єдине джерело `src/lib/ratings/firebase/ratings-target.json` (`projectId`, `region`); `kit.config.js` і `ratingsConfig.ts` беруть звідти точний хост `https://europe-central2-demo-ratings.cloudfunctions.net` замість `https://*.cloudfunctions.net`. Додано перевірку відсутності `*.cloudfunctions.net` у `check-functions.mjs`. Зафіксовано як `A-19`. |
| **F-10** | P1 | **ВІДКРИТО (рішення власника)** | Відкат зміни з журналу, переведення учня між групами та CSV-імпорт учнів не реалізувалися в цьому проході — потребують рішення власника (реалізувати до пілоту чи перенести у v1.1). |
| **F-11** | P2 | **ЗАКРИТО** | Запис `audit` (`cell.change`, `change.rejected`) у `applyChanges` перенесено всередину тієї самої транзакції Firestore (`tx.set(firestore.collection('audit').doc(), buildAuditDoc(...))`). Зафіксовано як `A-20`. Доказ: `PASS F-11: applyChanges writes audit entry inside the same transaction`. |
| **F-12** | P2 | **ПІДТВЕРДЖЕНО** | `npm run lint` → 0 errors, 2 warnings у `ArticleForm.svelte:174` та `admin/submissions/+page.svelte:65`. Через `git show 650947dd` підтверджено, що обидва рядки додані в коміті `650947dd` (`2026-12-31 17:27:29 +0200`), тобто **до** комітів системи рейтингів. Файли не змінював. |
| **F-13** | P2 | **ЗАФІКСОВАНО** | На машині встановлено лише Node `v25.4.0` (Node 24 LTS відсутній) і Java `21.0.10 LTS` (попередження `firebase-tools` про Java < 25 у майбутньому `firebase-tools@16`). `functions/` встановлювалося з `npm_config_engine_strict=false` без зміни `.npmrc`. |
| **F-14** | P2 | **ЗАКРИТО** | `scripts/ratings/check-functions.mjs` і документацію (`IMPLEMENTATION-report.md`, `SECURITY-REVIEW.md`) явно позначено як **додатковий статичний/юніт-лінтер**, а не набір тестів безпеки. |

## 2. Повні виводи ключових команд

### 2.1. `npm run check` (включно з `check:functions` → `tsc --noEmit`)
```
> teatralo4ka.odesa.ua@0.0.1050 check
> svelte-kit sync && svelte-check --tsconfig ./tsconfig.json && npm run check:functions

Loading svelte-check in workspace: c:\Users\alik5\Documents\GitHub\external-sites\teatralo4ka.odesa.ua
Getting Svelte diagnostics...

svelte-check found 0 errors and 0 warnings

> teatralo4ka.odesa.ua@0.0.1050 check:functions
> npm --prefix functions run typecheck

> otsh-ratings-functions@0.1.0 typecheck
> tsc --noEmit

CHECK=0
```

### 2.2. `npm run test:ratings:functions` (емулятори Auth + Firestore + Functions)
```
PASS SEC-07: unknown/disabled/wrong-PIN identical response and no loginAttempts spam
PASS SEC-08: valid PIN rejected during lockout across devices
PASS SEC-06: exponential backoff 1s -> 2s -> 4s and reset on success
PASS F-11: applyChanges writes audit entry inside the same transaction
PASS F-04: future client timestamp clamped to server time and audited
PASS SEC-09: applyChanges golden vector, idempotency, foreign opId, LWW, non-writer, rejected slot, invalid field, frozen
PASS SEC-14: batch cap (25) and selections cap (200) enforced
PASS F-07 & SEC-10: claimSlot membership, pending scope, rejected guard, multi-claimant conflict
PASS F-02: zod v4 groupUpsertSchema works at runtime in bundled Cloud Functions
PASS SEC-11: all 12 exported admin* functions reject teacher token
PASS SEC-05: adminIssuePins increments sv and invalidates old token immediately
PASS SEC-12: 0 plaintext PINs found across 27 audit documents
PASS SEC-15: cold-open read budget OK (teacher=32<=60, master=113<=140)

ALL 13 Cloud Functions emulator integration tests passed.
+  Script exited successfully (code 0)
```

### 2.3. `npm run check:ratings:rules`
```
ALL 20 ratings rules checks passed.
+  Script exited successfully (code 0)
```

### 2.4. `npm run test:gates`
```
🚦 швидкі гейти: 92 файлів із src, src/lib/data
🔎 маска include: 195 файлів у прогоні vitest, 46 у e2e/
> otsh-ratings-functions@0.1.0 typecheck
> tsc --noEmit
 Test Files  92 passed (92)
      Tests  757 passed (757)
   Start at  23:43:28
   Duration  6.10s
GATES=0
```

### 2.5. `npm run lint`
```
C:\Users\alik5\Documents\GitHub\external-sites\teatralo4ka.odesa.ua\src\lib\components\admin\ArticleForm.svelte
  174:2  warning  Unused eslint-disable directive (no problems were reported from 'svelte/prefer-svelte-reactivity')

C:\Users\alik5\Documents\GitHub\external-sites\teatralo4ka.odesa.ua\src\routes\admin\submissions\+page.svelte
  65:3  warning  Unused eslint-disable directive (no problems were reported from 'svelte/no-navigation-without-resolve')

✖ 2 problems (0 errors, 2 warnings)
```

### 2.6. `npm run build`
```
Wrote site to "build"
✔ done
✅ sitemap: 3365 сторінок (uk: 1710, en: 1655) — усі перевірені в build/
🏷️  версія у збірці: 0.0.1050 (build/app-version.json)
🛡️  інлайнових обробників немає: 3925 сторінок у build/
🔗 посилання: 576684 перевірено на 3925 сторінках, битих немає
🤖 GEO: llms.txt і групи robots.txt узгоджені зі збіркою
```
*(Зауваження з `check-bundle-budget.ts`: локально виводить попередження, що бюджет перевищено — Firebase SDK 136 КБ у критичному шляху головної, 341 КБ / 200 КБ, увесь JS 1702 КБ / 1148 КБ; **не зупиняє** локальний `build`, потребує окремого розбору.)*

## 3. Що НЕ перевірено / лишається відкритим (чесно)

1. **Мутаційні прогони F-03:** навмисне почергове вимкнення `existingActor`, `writers`, `frozen`, `backoff` і перевірки ролі адміна не запускалося.
2. **Playwright E2E (`npm run test:e2e:ratings`):** каркас і базові 4 сценарії створено, але сам живий запуск Playwright проти емуляторів не виконувався; повний список сценаріїв із `09`/`10` (`slow3g`, `close-tab`, `two-tabs`, `na`, «скинути всім» із двома контекстами) ще треба добрати.
3. **PDF-табелі (F-06):** відсутні шрифти `Tinos-*.ttf` + `LICENSE.txt` і еталон `card-reference.pdf` від власника; реальний PDF-тест на 15 учнях не запускався.
4. **SEC-13:** вимкнення `signInAnonymously` перевіряється на реальному Auth-проєкті після створення (OQ-01).
5. **F-10:** відкат зміни з журналу, переведення учня між групами, CSV-імпорт учнів — рішення власника.
6. **Node 24 LTS і Java 25 (F-13):** на цій машині встановлено Node `v25.4.0` і Java `21.0.10`.
7. **Попередження `check-bundle-budget.ts`** про `Firebase SDK 136 КБ` у критичному шляху головної — варто перевірити окремо (чи було до `bfd248ec`).
8. **Коміти/пуш:** не виконувались за правилом 0.1.

## 4. Відкриті питання до власника / архітектора

1. Підтвердити або відхилити рішення `A-15`…`A-20` у `docs/rating-system/decisions.md`.
2. Надати `docs/rating-system/assets/card-reference.pdf` (знеособлений) і погодити додавання Apache-2.0 шрифтів Tinos у `static/ratings/fonts/`.
3. F-10: реалізувати відкат / переведення учня / CSV-імпорт до пілоту чи відкласти у v1.1?
4. F-12: чи дозволити прибрати 2 зайві `eslint-disable` коментарі в `ArticleForm.svelte:174` і `admin/submissions/+page.svelte:65`?
5. Коли буде готово — дати команду на коміт і пуш змін `REVIEW-1`.
