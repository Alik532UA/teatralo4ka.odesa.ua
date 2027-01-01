# REVIEW-4 — відповідь виконавця

> **Дата:** 2027-01-01  
> **Правила:** без коміту й пушу до окремої команди власника; `.github/workflows/deploy.yml` не змінювався; жодних імен учнів у коді/тестах/фікстурах/документах.

## 1. Статус пунктів REVIEW-4 і A-24

| ID | Пріоритет | Стан | Що зроблено |
|---|---|---|---|
| **R4-01** | P0 | **Закрито** | У `src/routes/ratings/+page.svelte` додано `data-testid="ratings-profile-retry-btn"` на кнопку «Спробувати ще раз»; у `AGENTS.md` оновлено число файлів тестів (`197` → `198`). Прогнано **повний** `npx vitest run` (усі 198 файлів). |
| **R4-02** | P1 | **Закрито** | У `playwright.ratings.config.ts` змінено `trace: 'retain-on-failure'`. У `src/lib/ratings/firebase/api.ts` додано явні таймаути на callable (`20 с` типово, `300 с` для `adminIssuePins`, `adminRecalculate`, `adminTriggerBackup`), щоб кнопка входу не висіла 70 с без зворотного звʼязку. У `src/lib/ratings/firebase/client.ts` додано `appliedPersistenceMode`, щоб уникати зайвих викликів `setPersistence`, коли режим не змінюється. У `scripts/ratings/seed-emulator.mjs` додано необовʼязковий прогрів `loginWithPin` для неіснуючого `__warmup__` (не створює `loginAttempts`). Обидва поспіль чисті прогони E2E дали **22/22 PASS**. |
| **R4-03** | P1 | **Закрито** | У `src/lib/ratings/__tests__/prodGuards.test.ts` обидва тести A-21 №1 і №2 переведено на тимчасовий файл через `RATINGS_TARGET_PATH` (не залежать від справжнього `ratings-target.json` і не зламаються при переході на бойовий проєкт). |
| **R4-04** | P2 | **Закрито** | (1) У `src/lib/ratings/state/session.svelte.ts` (`loadTeacherProfile`): якщо документа `teachers/{tid}` немає, виставляється `profileError` («Профіль викладача не знайдено. Зверніться до адміністратора.»), щоб інтерфейс не лишався назавжди на «Завантаження профілю…». (2) Пропозицію кешування профілю викладача у `localStorage` на не-спільному пристрої записано як **A-23** («потребує підтвердження власника») у `docs/rating-system/decisions.md` і задокументовано в `docs/rating-system/04-auth-and-security.md` (§8). |
| **R3-09 (A-24)** | P1 | **Закрито** | Створено `.github/workflows/ratings-ci.yml` (`permissions: contents: read`, без секретів, `node-version-file: .nvmrc` = `24`, Java `21`, кеш через `node scripts/deps-hash.mjs` + `restore-keys`, кроки `npm ci`, `npm ci --prefix functions`, `check:ratings:rules`, `test:ratings:functions`, `playwright install`, `test:e2e:ratings`, артефакт `test-results/` при падінні). Додано `/functions` у `.github/dependabot.yml` і перевірку `functions/` у `.github/workflows/deps-audit.yml` (`node ../scripts/check-audit.mjs`). **`deploy.yml` не чіпав.** |

## 2. Додаткова знахідка повного `vitest`

Перший повний прогін `npx vitest run` дав **197/198 файлів (2284/2285 PASS)** і зловив одну проблему в щойно створеному `.github/workflows/ratings-ci.yml`:
- `src/dependencies.test.ts` вимагає `node-version-file: .nvmrc` замість захардкодженого `node-version: '22'`. Виправлено на `node-version-file: .nvmrc` (у `.nvmrc` стоїть `24`, що відповідає `A-24`).

## 3. Команди, які справді запускалися

| Команда | Результат |
|---|---|
| `npx vitest run` (**повний набір**, 198 файлів) — 1-й прогін | 197/198 файлів, 2284/2285 PASS (єдиний провал: `dependencies.test.ts` у новому `ratings-ci.yml`) |
| `npx vitest run src/dependencies.test.ts src/ci.test.ts` | **2/2 файлів, 41/41 PASS** |
| `npx vitest run` (**повний набір**, 198 файлів) — 2-й прогін | **198/198 файлів, 2285/2285 PASS** (4 хв 35 с) |
| `npm run check` (`svelte-check` + `check:functions`) | **0 errors, 0 warnings** |
| `npx eslint` (цільово по всіх змінених файлах цього проходу) | **0 errors, 0 warnings** |
| `npm run test:ratings:functions` | **17/17 PASS**, SEC-12 (логи): 0 PIN серед 34 228 символів |
| `npm run check:ratings:rules` | **20/20 PASS** |
| `npm run test:e2e:ratings` — **прогін 1** | **22/22 PASS** |
| Чистий емулятор `demo-ratings-test` + `playwright test --config=playwright.ratings.config.ts` — **прогін 2 (підряд)** | **22/22 PASS** (2.0 хв) |
| `node ../scripts/check-audit.mjs` у `functions/` | exit 0 (8 moderate, поріг `high`) |

## 4. Готовність до двох комітів (A-24)

Нічого не комітив і не пушив. Після окремої команди власника:
1. **Коміт (а) — лише R3-13:** `src/lib/components/admin/ArticleForm.svelte`, `src/routes/admin/submissions/+page.svelte`.
2. **Коміт (б) — рейтинги + CI рейтингів:** решта змінених/доданих файлів (`REVIEW-3`/`REVIEW-4`/`R3-09`).
