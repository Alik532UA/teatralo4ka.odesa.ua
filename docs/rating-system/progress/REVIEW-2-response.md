# REVIEW-2 — відповідь і звіт про виправлення

> **Дата:** 2027-01-01
> **Базовий коміт:** `0b1f8577` (`v0.0.1050`), робоча копія не закомічена й не запушена (правило 0.1).
> **Правила роботи:** усі правки `.github/workflows/deploy.yml` наведено нижче для підтвердження власником до коміту. Жодного деплою у справжній Firebase.

## 1. Статус за пунктами N-01…N-08

| ID | Пріоритет | Статус | Що зроблено й доказ |
|---|---|---|---|
| **N-01** | P0 | **ЗАКРИТО (очікує погодження workflow-правки власником до коміту)** | Створено `scripts/ratings/check-functions-typecheck.mjs`: якщо немає `functions/node_modules`, виводить зрозумілу помилку `«Спершу виконайте: npm ci --prefix functions»` і завершується з кодом 1. Оновлено `package.json` (`check:functions`). Додано крок `npm ci --prefix functions --prefer-offline --no-audit --fund=false` у `.github/workflows/deploy.yml` (тільки в job `build`, де запускається `npm run check`; у `deep-checks.yml`/`lighthouse.yml` `npm run check` не викликається). `functions/package-lock.json` готовий до коміту. |
| **N-02** | P0 | **ЗАКРИТО** | У `kit.config.js` хости локальних емуляторів (`http://127.0.0.1:8184`, `:9196`, `:5101`, `http://localhost:8184`, `:9196`, `:5101`) додаються в CSP `connect-src` **лише** при `RATINGS_E2E_EMULATORS=1` (через крос-платформний `scripts/ratings/build-e2e.mjs`, рішення `A-22`). Перевірено, що продакшн-збірка `build/ratings/index.html` НЕ містить `127.0.0.1:8184` (`False`). Додано 2 додаткові сценарії (`NA`/слоти та відкликання сесії у 2 контекстах). **Результат `npm run test:e2e:ratings`: 12 passed (1.1m)** у `chromium` і `mobile-375`. |
| **N-03** | P0 | **ЗАКРИТО** | У `playwright.config.ts` додано `testIgnore: /ratings\//` для `setup` і `testIgnore: [/\.setup\.ts$/, /ratings\//]` для `chromium` і `mobile`. Доказ: `npx playwright test --list` → **`ratings_in_main_playwright=0`**; `npm run check:tests` → `🔎 маска include: 195 файлів у прогоні vitest, 46 у e2e/`. |
| **N-04** | P1 | **ЧАСТКОВО (зменшено, але базовий Firebase-чанк і ліниві PDF-чанки лишаються)** | Знайдено причину росту на `/`: у `vite.config.ts` `manualChunks` обʼєднував **усі** пакети Firebase в один спільний чанк (`B0j9sYPd.js`, 562 КБ, включно з `@firebase/functions` і `@firebase/app-check`). Виокремлено `@firebase/functions`, `firebase/functions`, `@firebase/app-check`, `firebase/app-check` у власний чанк `firebase-ratings`. **Заміри до / після:** головна **341 → 334 КБ** (−7 КБ brotli), Firebase SDK у критичному шляху **136 → 128 КБ** (−8 КБ brotli; `562 → 531 КБ` сирих). Залишок **+12 КБ** на головній (проти `116 КБ` у `23600d85`) дають рейтингові експорти всередині спільних пакетів `@firebase/firestore`/`@firebase/auth` (persistent cache, custom token, emulators), які зараз не діляться між маршрутами, бо основний сайт уже тягне спільний `firebase` чанк у `build/index.html`. Загальний JS **1703 КБ** (+465 КБ проти `1237 КБ`) пояснюється лінивими чанками генерації PDF (`pdf-lib` + `@pdf-lib/fontkit`: `BPdXov7E.js` 1 129 КБ + `DkfVcmZM.js` 648 КБ сирих), які вантажаться лише на екрані табелів через `await import(...)`. |
| **N-05** | P1 | **ЗАКРИТО** | `package.json` → `test:ratings:functions` запускає `scripts/ratings/run-functions-tests.mjs`, який **завжди** виконує `npm run build:ratings:functions` перед стартом емуляторів. |
| **N-06** | P2 | **ЗАКРИТО (SEC-12 за журналами); SEC-13 — відкритий** | `scripts/ratings/run-functions-tests.mjs` збирає повний `stdout` + `stderr` емулятора й перевіряє, що жоден використаний або щойно виданий PIN (записаний тимчасово в `.temp/ratings-test-pins.json` і видалений одразу після сканування) не зустрічається в логах. Доказ: `PASS SEC-12 (logs): 0 plaintext PINs found across 29445 chars of emulator logs (6 PINs checked).` SEC-13 лишається в списку «не перевірено» до створення реального проєкту. |
| **N-07** | P2 | **ЗАКРИТО** | Додано `scripts/ratings/check-prod-target.mjs` у `postbuild` (`package.json`): попереджає, коли `ratings-target.json` вказує на `demo-*`, і падає з кодом 1 при `RATINGS_REQUIRE_PROD=1` (рішення `A-21`). Доказ у `npm run build`: `⚠️  Рейтингова система налаштована на демо-проєкт "demo-ratings" (не для бойового запуску).` |
| **N-08** | P2 | **ЗАКРИТО** | У `IMPLEMENTATION-report.md` прибрано згадку про `https://*.cloudfunctions.net`. У `REVIEW-1-response.md` статус `F-01` змінено на `ЧАСТКОВО (уточнено в REVIEW-2 / N-01)`. Додано `A-21`, `A-22` у `decisions.md`. |

## 2. Зміна workflow для погодження власником (N-01)

```diff
diff --git a/.github/workflows/deploy.yml b/.github/workflows/deploy.yml
index be71bbf3..dcb0c875 100644
--- a/.github/workflows/deploy.yml
+++ b/.github/workflows/deploy.yml
@@ -144,6 +144,10 @@ jobs:
         id: install
         run: npm ci --prefer-offline --no-audit --fund=false
 
+      - name: Install ratings functions dependencies
+        if: ${{ steps.install.outcome == 'success' }}
+        run: npm ci --prefix functions --prefer-offline --no-audit --fund=false
+
       # --- Незалежні гейти якості (CI-CD-AND-TOOLS-v10 § 1.8) ---
       - name: Types and Svelte check
         if: ${{ steps.install.outcome == 'success' }}
```

## 3. Повні виводи перевірок

### 3.1. `npm run test:e2e:ratings` (12/12 PASS)
```
  ok  1 [chromium] › e2e\ratings\ratings.spec.ts:11:2 › Рейтинги ОТШ — викладач і адмін › login roster renders, passes axe, and rejects wrong PIN with countdown (5.5s)
  ok  2 [chromium] › e2e\ratings\ratings.spec.ts:29:2 › Рейтинги ОТШ — викладач і адмін › teacher logs in, edits linked fields, sees autosave, and checks mobile width (7.3s)
  ok  3 [chromium] › e2e\ratings\ratings.spec.ts:55:2 › Рейтинги ОТШ — викладач і адмін › offline edit triggers logout guard and persists queued record (1.8s)
  ok  4 [chromium] › e2e\ratings\ratings.spec.ts:73:2 › Рейтинги ОТШ — викладач і адмін › admin logs in, issues PIN once, freezes semester (12.3s)
  ok  5 [chromium] › e2e\ratings\ratings.spec.ts:93:2 › Рейтинги ОТШ — викладач і адмін › teacher toggles NA and opens slot view (4.1s)
  ok  6 [chromium] › e2e\ratings\ratings.spec.ts:111:2 › Рейтинги ОТШ — викладач і адмін › admin reset-all revokes active teacher session across two contexts (6.9s)
  ok  7 [mobile-375] › e2e\ratings\ratings.spec.ts:11:2 › Рейтинги ОТШ — викладач і адмін › login roster renders, passes axe, and rejects wrong PIN with countdown (2.4s)
  ok  8 [mobile-375] › e2e\ratings\ratings.spec.ts:29:2 › Рейтинги ОТШ — викладач і адмін › teacher logs in, edits linked fields, sees autosave, and checks mobile width (3.1s)
  ok  9 [mobile-375] › e2e\ratings\ratings.spec.ts:55:2 › Рейтинги ОТШ — викладач і адмін › offline edit triggers logout guard and persists queued record (3.1s)
  ok 10 [mobile-375] › e2e\ratings\ratings.spec.ts:73:2 › Рейтинги ОТШ — викладач і адмін › admin logs in, issues PIN once, freezes semester (3.9s)
  ok 11 [mobile-375] › e2e\ratings\ratings.spec.ts:93:2 › Рейтинги ОТШ — викладач і адмін › teacher toggles NA and opens slot view (5.1s)
  ok 12 [mobile-375] › e2e\ratings\ratings.spec.ts:111:2 › Рейтинги ОТШ — викладач і адмін › admin reset-all revokes active teacher session across two contexts (4.9s)

  12 passed (1.1m)
+  Script exited successfully (code 0)
```

### 3.2. `npm run test:ratings:functions` (13/13 + SEC-12 лог-скан)
```
ALL 13 Cloud Functions emulator integration tests passed.
+  Script exited successfully (code 0)
PASS SEC-12 (logs): 0 plaintext PINs found across 29445 chars of emulator logs (6 PINs checked).
```

### 3.3. `npm run check` + `npm run test:gates`
```
svelte-check found 0 errors and 0 warnings
> otsh-ratings-functions@0.1.0 typecheck
> tsc --noEmit
🚦 швидкі гейти: 92 файлів із src, src/lib/data
🔎 маска include: 195 файлів у прогоні vitest, 46 у e2e/
 Test Files  92 passed (92)
      Tests  757 passed (757)
   Start at  01:17:27
   Duration  7.00s
```

### 3.4. `npx playwright test --list` + `npm run build`
```
ratings_in_main_playwright=0
🔎 маска include: 195 файлів у прогоні vitest, 46 у e2e/
Wrote site to "build"
✅ sitemap: 3365 сторінок (uk: 1710, en: 1655) — усі перевірені в build/
📦 код (brotli): головна 334 КБ / 200 КБ у 88 модулях, увесь клієнтський JS 1703 КБ / 1148 КБ
🔥 Firebase SDK: 128 КБ у критичному шляху головної (1 чанк(ів)), 2 чанк(ів) у бандлі
⚠️  Рейтингова система налаштована на демо-проєкт "demo-ratings" (не для бойового запуску).
build/ratings/index.html містить 127.0.0.1:8184 -> False
```

## 4. Що НЕ перевірено / лишається відкритим (чесно)

1. **N-04 (додатково):** повне повернення головної до `321 КБ` / Firebase `116 КБ` потребувало б або прибрати Firebase із критичного шляху основного сайту (успадковано з `23600d85`), або припинити групування `@firebase/firestore` та `@firebase/auth` в один `manualChunks: 'firebase'`. Оскільки основний сайт не змінювався, лишив це на рішення архітектора/власника.
2. **Додаткові E2E-сценарії з `09`/`10` §3:** `slow3g`, `close-tab`, `two-tabs`, повне створення конфлікту за слотами через UI та «скинути PIN усім» із подвійним підтвердженням `ПІДТВЕРДЖУЮ` ще не додані в `e2e/ratings/ratings.spec.ts`.
3. **F-06 (PDF-табелі):** відсутні шрифти `Tinos-*.ttf` + ліцензія, логотип і еталон `card-reference.pdf` від власника.
4. **F-10 (адмін-функції):** відкат зміни, переведення учня, CSV-імпорт — очікують рішення власника (до пілоту чи v1.1).
5. **SEC-13:** вимкнений анонімний вхід перевіряється на реальному Auth-проєкті після створення (OQ-01).
6. **N-01:** `deploy.yml` відредаговано, але НЕ запушено (правило 0.1). Потрібне підтвердження власника перед комітом.
7. **Node 24 LTS / чистий клон:** локально перевірялося на Node `v25.4.0` (у `.nvmrc` стоїть `24`).
