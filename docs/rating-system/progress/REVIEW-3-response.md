# REVIEW-3 — відповідь виконавця

> **Дата:** 2027-01-01  
> **Правила:** без коміту/пушу до команди власника; `.github/workflows/*` і файли поза зоною рейтингів (`ArticleForm.svelte`, `admin/submissions/+page.svelte`) не змінювалися; жодних імен учнів у коді/тестах/фікстурах/документах.

## 1. Статус пунктів REVIEW-3

| ID | Пріоритет | Стан | Що зроблено / що лишилося |
|---|---|---|---|
| **R3-01** | P0 | **Закрито** | `functions/src/callable/admin.ts` (`adminRecalculate`): повертає детермінований SHA-256 `diffHash`; у режимі `dryRun: false` вимагає збіг `expectedDiffHash`, вимагає замороження зачеплених семестрів і перечитує/перераховує клітинки всередині транзакцій порціями по 50. `src/lib/ratings/admin/AdminSettingsAndTools.svelte` і `api.ts` передають `expectedDiffHash`. Покрито тестом `R3-01` у `test-functions.mjs` (включно з паралельною правкою через `applyChanges`). |
| **R3-02** | P0 | **Закрито** | `functions/src/callable/admin.ts` (`adminIssuePins`): `timeoutSeconds: 300`, `memory: '512MiB'`, обмежена паралельність `5`, повертає `{ issued, failed, skipped }`, щоб частковий збій не губив уже видані PIN. В `AdminTeachers.svelte` додано відображення `failed` і кнопку «Повторити для невдалих». Тест `R3-02`: 70 синтетичних викладачів + 1 відсутній ID виконано за **11.6 с** (`issued=70, failed=0, skipped=1`). |
| **R3-03** | P0 | **Закрито** | Винесено спільний парсер у `scripts/ratings/lib/importParser.mjs` із JSDoc-типами. Без мовчазного округлення: дробові значення та числа поза діапазоном зберігають `rawNumber`, `nonInteger`, `outOfRange` і потрапляють у звіт `golden.mjs`. `import-sem1.mjs` за замовчуванням `--dry-run`, детермінований `cellId` (ідемпотентний). Додано знеособлену фікстуру `scripts/ratings/fixtures/synthetic-sem1.json` і юніт-тести `src/lib/ratings/__tests__/importGolden.test.ts` (4/4). |
| **R3-04** | P0 | **Частково (код + тест готові, інфраструктура — рішення власника)** | У `functions/src/scheduled/backup.ts` додано підтримку окремого приватного бакета (`RATINGS_BACKUP_BUCKET`), `cacheControl: 'private, max-age=0'` та метаданих строку зберігання (`RATINGS_BACKUP_RETENTION_DAYS`, типово `90`). Ідемпотентне відновлення без `teacherAuth` винесено в `functions/src/lib/backupRestore.ts` (`restoreBackupPayload`). Round-trip перевірено тестом `R3-04` в емуляторі. Створення приватного бакета, uniform bucket-level access, lifecycle і PITR у GCP + строк зберігання персональних даних — рішення власника. |
| **R3-05** | P0 | **Закрито** | `adminManageStudent` тепер в одній серверній операції (транзакція створення клітинок + оновлення `studentCount` + `recomputeGroupReaders`) створює предметні клітинки й оновлює доступи; в `AdminGroups.svelte` прибрано зайвий другий виклик `adminManageGroup`. `adminResolveConflict` перечитує клітинки претендентів у транзакції й не падає на відсутніх документах (повертає `missingCellIds` та фіксує в `audit`). Покрито тестом `R3-05`. |
| **R3-06** | P0 | **Закрито** | Додано окрему тестову конфігурацію `firebase.ratings.test.json` (`demo-ratings-test`, порти `8284` / `9296` / `5201`, UI вимкнено). `test:ratings:functions`, `check:ratings:rules` і `test:e2e:ratings` переведені на неї (`dev:ratings` і `emulators:ratings` лишаються на `demo-ratings` / `8184` / `9196` / `5101`). `ratingsConfig.ts`, `kit.config.js` і `build-e2e.mjs` підтримують env-порти (у продакшн-збірці `RATINGS_E2E_EMULATORS` вимкнено). У `run-functions-tests.mjs`: перевірка вільних портів до старту, завершення дерева процесів на Windows, очікування звільнення портів. У `test-functions.mjs`: pre-flight перевірка порожнього емулятора (`assertEmptyEmulator`). |
| **R3-07** | P0 | **Закрито** | У `test-functions.mjs` SEC-15 тепер створює і рахує читання для власної ізольованої групи (`2026-2027_SEC15-<timestamp>`). У двох поспіль прогонах на чистому `demo-ratings-test`: `teacher=31<=60`, `master=106<=140` (стабільно, без коливань +30). |
| **R3-08** | P1 | **Відкрито (потребує окремого проходу / рішення власника)** | Поточний бюджет бандлу (як і в базовій лінії до рейтингів): головна `334 КБ / 200`, весь JS `1703 КБ / 1148`, Firebase SDK `128 КБ`. Змін до `vite.config.ts` / порогів бюджету без рішення власника не робив. |
| **R3-09** | P1 | **Пропозиція (без змін у CI)** | Відповідно до правила §5, `.github/workflows/*` і `dependabot.yml` не змінював без явного дозволу власника. Окремий workflow для `test:ratings:functions` + `test:e2e:ratings` на Node 22/24 + Java 21 варто погодити окремим кроком. |
| **R3-10** | P1 | **Закрито** | Додано `src/lib/firebase/config.initOrder.test.ts` (2/2): перевірено ініціалізацію `'ratings'` до `'[DEFAULT]'` і навпаки (`'[DEFAULT]'` завжди `promo-web-hub`). |
| **R3-11** | P1 | **Відкрито (до бойового запуску)** | MFA (Identity Platform) для адмін-акаунта і перевірка SEC-13 (вимкнений анонімний вхід) можливі лише після створення бойового Firebase-проєкту. |
| **R3-12** | P1 | **Частково закрито** | В `e2e/ratings/ratings.spec.ts` додано E2E-тест подвійного підтвердження `ПІДТВЕРДЖУЮ` (перевіряється точний регістр, кнопка лишається заблокованою при неправильному вводі) + ізольовано учнів `6xx18_s3` (`chromium`) / `6xx18_s4` (`mobile-375`) у тесті перемикання `NA` із перевіркою обох станів (`NA` і `—`). Сценарії slow-3G / закриття вкладки під час синхронізації / дві вкладки / повний конфлікт через UI — лишаються на наступний крок. |
| **R3-13** | P0 (поза рейтингами) | **Не чіпав (потрібен дозвіл власника)** | `src/lib/components/admin/ArticleForm.svelte:174` і `src/routes/admin/submissions/+page.svelte:65` — поза зоною рейтингів; за прямою інструкцією REVIEW-3 не змінювалися до дозволу власника. |

## 2. Незалежні перевірки цього проходу

| Команда | Результат |
|---|---|
| `npx vitest run src/lib/ratings/ src/lib/firebase/config.initOrder.test.ts` | **7/7 файлів, 92/92 тести PASS** (включно з `importGolden.test.ts` 4/4, `config.initOrder.test.ts` 2/2) |
| `npm run check` (`svelte-check` + `check:functions`) | **0 errors, 0 warnings** (`tsc --noEmit` PASS) |
| `npm run check:ratings:functions` | **PASS** (13 файлів, scrypt+HMAC ~138 мс) |
| `npx eslint` (усі 18 змінених/створених файлів) | **0 errors, 0 warnings** (`eslint .` зависав > 2 хв, тому проганяв цільово по змінених файлах) |
| `npm run test:ratings:functions` — **прогін 1** | **17/17 PASS**, SEC-12 (логи): 0 PIN серед 34 226 символів (76 PIN перевірено), `R3-02`: 70 викладачів за `11656ms`, `SEC-15`: `teacher=31<=60`, `master=106<=140` |
| `npm run test:ratings:functions` — **прогін 2 (підряд)** | **PASS** (код 0) |
| `npm run check:ratings:rules` | **20/20 PASS** (проти ізольованого `demo-ratings-test`) |
| `npm run test:e2e:ratings` | **14/14 PASS** (`chromium` + `mobile-375`, 2.3 хв; після ізоляції `s3`/`s4` у NA-тесті — стабільно) |
| `import-sem1.mjs --dry-run` + `golden.mjs` (синтетична фікстура) | **PASS** (`unexplained=0`, дробове `93.5` явно зафіксоване у звіті) |
| `npx playwright test --list` (основний конфіг) | **0** тестів рейтингів |
| Чистий продакшн `npm run build` (`BUDGET_SOFT=1`, без `RATINGS_E2E_EMULATORS`) | **PASS** (`sitemap: 3365`, `links: 576696`, 0 битих), у `build/ratings/index.html` **0** входжень локальних портів емуляторів (`8184`/`8284`/`9196`/`9296`/`5101`/`5201`) |
| Жива перевірка UI (`npm run dev:ratings` + `emulators:ratings`) | **0** помилок у консолі; виправлено перекриття заголовка «Рейтингові оцінки» логотипом шапки класом `.clears-logo` (`titleTop: 176px`, `logoBottom: 162px`, `hits: false`) |

## 3. Що потрібно від власника

1. **R3-13:** дозвіл окремим комітом виправити 2 попередження ESLint поза рейтингами (`ArticleForm.svelte:174`, `admin/submissions/+page.svelte:65`), щоб розблокувати CI «Deploy All Schools».
2. **R3-09:** явне «так» на окремий CI-workflow для рейтингів (`test:ratings:functions` + `test:e2e:ratings` + `functions/` у Dependabot).
3. **R3-04:** рішення щодо приватного бакета, строку зберігання бекапів/персональних даних та увімкнення PITR у GCP.
4. **Відкриті рішення з §4 REVIEW-3:** A-15, A-16, A-21, A-22, F-06 (шрифти/логотип/еталон PDF), F-10 (обсяг до пілоту vs v1.1).
5. **Коміт і пуш:** підтвердження, які саме зміни комітити (не чіпати `REVIEW-3-fixes.md` і `decisions.md`, якщо треба окремо).
