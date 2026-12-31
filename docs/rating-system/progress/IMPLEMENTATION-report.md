# Реалізація системи рейтингових оцінок ОТШ (Етапи 0–6) — звіт

> Дата: 2026-12-31. Режим: локальний код + тести (у попередньому циклі було запушено коміти `bfd248ec`, `2f676ecf`, `2b4761c5`, `9082fc20`, `0b1f8577`).
> **Жодних** запитів чи змін у `promo-web-hub`, жодних реальних імен учнів/оцінок. Виправлення за `REVIEW-1-fixes.md` не комітилися й не пушилися.

## 1. Що реалізовано

### Етап 0 — Каркас і конфігурація
- `firebase.ratings.json` — окремий конфіг проєкту рейтингів (порти емуляторів: auth `9196`, firestore `8184`, functions `5101`, UI `4130`; runtime `nodejs22`).
- `.firebaserc` — збережено `default: "promo-web-hub"`, додано аліаси `hub`, `ratings: "demo-ratings"`, `staging: "demo-ratings-staging"`.
- `firebase/ratings/firestore.indexes.json` — індекси за `03 §4`.
- `functions/package.json`, `functions/tsconfig.json`, `scripts/ratings/build-functions.mjs` (збірка `esbuild` у `functions/lib/index.js`).
- `package.json` — додано скрипти `build:ratings:functions`, `check:ratings:functions`, `check:ratings:rules`, `emulators:ratings`; встановлено `idb`, `pdf-lib`, `@pdf-lib/fontkit`, `fflate`, dev: `fast-check`, `fake-indexeddb`, `esbuild`.

### Етап 1 — Ядро розрахунків і схеми
- `src/lib/ratings/core/`: `types.ts`, `tables.ts` (v1, включно з D-12: 16 пропущених @ 3 ур./тиж. = 20%, оцінка 3), `convert.ts`, `attendance.ts`, `columns.ts` (включно з винятками E/acting/слоти), `result.ts` (цілочисельна арифметика, без `Math.round`, `computeYear`, `explainResult`), `linked.ts`, `readiness.ts`, `index.ts`.
- `src/lib/ratings/schemas/index.ts` — суворі Zod-схеми для PIN, `FieldValue`, `applyChanges`, `cells`, `groups`, `enrollments`, `slotStatus`, `conflicts`, `years`.
- Тести: `ratingCalc.test.ts` (64 тести, включно з золотими векторами §5, `noMixTables`, `fast-check`, інваріантом відсутності заборонених імпортів і `Math.round`), `tablesParity.test.ts` (звірка з `gradingTables.ts` і `teacherGuidePercent.ts`), `schemas.test.ts`.

### Етап 2 — Правила Firestore, Cloud Functions, засів
- `firebase/ratings/firestore.rules` — повні RBAC-правила за `04 §4`: `allow write: if false` скрізь, доступ за custom claims + `teacherAuth/{tid}.active` та `sv`, без жодного `request.auth != null` як єдиної умови.
- `functions/src/`:
  - `lib/env.ts`, `lib/pin.ts` (CSPRNG, scrypt + HMAC-SHA256 + `timingSafeEqual`, dummy-перевірка для SEC-07, хеш IP), `lib/auth.ts`, `lib/readers.ts`, `lib/cells.ts`.
  - `callable/auth.ts`: `loginWithPin` (експоненційний backoff 1,2,4,…,900 с, м'який ліміт IP, custom token), `confirmProfile`.
  - `callable/teacher.ts`: `setMyGroups`, `applyChanges` (ідемпотентність через `ops/{opId}`, LWW за `t`, rate-limit 60/хв, перерахунок у транзакції), `claimSlot`, `setLessonsPerWeek`, `confirmNoSlots`, `generateCardData`.
  - `callable/admin.ts`: `adminIssuePins`, `adminSetTeacher`, `adminSetAssignment`, `adminResolveConflict`, `adminFreezeSemester`, `adminRevokeSessions`, `adminUnlockTeacher`, `adminRecalculate` (dry-run + apply), `adminUpdateSettings`, `adminManageGroup`, `adminManageStudent`, `adminTriggerBackup`.
  - `scheduled/backup.ts`: `scheduledBackup` (03:30 Europe/Kyiv) + `runBackupSnapshot`.
- Скрипти: `scripts/ratings/seed-emulator.mjs` (вигадана школа, `demo-*` запобіжник), `scripts/ratings/create-admin.mjs`, `scripts/ratings/check-rules.mjs` (SEC-01…05, 10), `scripts/ratings/test-functions.mjs` (інтеграційні тести на емуляторах: SEC-05…12, 14, 15, F-02/04/07/11), `scripts/ratings/check-functions.mjs` (лише **додатковий статичний/юніт-лінтер** `pin`/`security`/`adminSchemas`, НЕ набір безпекових тестів).

### Етап 3 — Outbox і UI викладача (`/ratings/`)
- Прихований маршрут `/ratings` і `/ratings/admin` у `hidden-routes.json`, `hiddenRoutes.ts`, `kit.config.js` (без `/en/ratings/`, точний хост Cloud Functions зі спільного `src/lib/ratings/firebase/ratings-target.json` у CSP `connect-src`).
- `src/lib/services/analytics.ts` — повне вимкнення GA4 на маршруті `/ratings` (NF-09).
- `src/lib/ratings/outbox/`: `backoff.ts`, `idbStore.ts`, `flush.ts`, `outbox.test.ts` (8/8 тестів із `fake-indexeddb` і fake timers: коалесценція, debounce 1 с, maxWait 8 с, retry backoff, відновлення `inflight` з тим самим `opId`, ізоляція чужого `tid`, ліміт пакета 25).
- `src/lib/ratings/firebase/`: `ratingsConfig.ts`, `client.ts` (іменований app `'ratings'`, `persistentLocalCache` + `persistentMultipleTabManager`, запасний `memoryLocalCache`), `api.ts`.
- `src/lib/ratings/state/`: `session.svelte.ts`, `sync.svelte.ts` (Web Locks + BroadcastChannel + оверлей), `data.svelte.ts`.
- `src/lib/ratings/components/`: `LoginView`, `ConfirmProfileView`, `ChooseGroupsView`, `MyGroupsView`, `GroupStudentsView`, `GroupTableMode`, `StudentCardView`, `SubjectSection`, `LinkedField`, `SyncIndicator`, `CardsView`.
- `src/routes/ratings/+layout.ts`, `+layout.svelte`, `+page.svelte` (внутрішня маршрутизація через query-параметри, logout guard US-26).

### Етап 4 — Адмін-панель (`/ratings/admin/`)
- `src/lib/ratings/admin/`: `adminStore.svelte.ts`, `AdminOverview`, `AdminStats` (теплова карта + нагадування без імен), `AdminConflicts` (усі 4 дії), `AdminTeachers` (одноразовий показ PIN, друк карток, CSV, подвійне підтвердження «ПІДТВЕРДЖУЮ», відключення/розблокування/вихід скрізь), `AdminGroups`, `AdminAssignments`, `AdminAuditAndSecurity`, `AdminSettingsAndTools` (заморожування семестрів, перерахунок із прев'ю, цілісність, ручний резерв).
- `src/routes/ratings/admin/+page.svelte`.

### Етап 5 — Генератор табелів (PDF / ZIP)
- `src/lib/ratings/cards/`: `layout.ts` (форматування ПРІЗВИЩЕ, санітизація імен файлів, `fitSingleLine` 14→11 pt, `buildCardRows` із виключенням NA і `pending`-слотів та оцінкою `ctl`), `render.ts` (`pdf-lib` + `@pdf-lib/fontkit`, A4 альбомна 842×596 pt, детерміновані дати), `zip.ts` (`fflate`), `cards.test.ts` (5/5 зелених).

### Етап 6 — Скрипти імпорту і золотої звірки
- `scripts/ratings/import-sem1.mjs` (`--plan` / `--apply`, запобіжник `--i-am-the-owner` для не-demo проєктів, зняття UTF-8 BOM, ігнорування ручних констант підсумкової).
- `scripts/ratings/golden.mjs` (звіт `golden-diffs.md` без імен учнів, класифікація `manual-constant` / `partial-dash` / `UNEXPLAINED`).
- Перевірено на синтетичному JSON: 2/2 збіг (100.00%).

## 2. Виправлені суперечності й зауваження рев'ю (2026-12-31)

1. **`UK_ONLY_HIDDEN_ROUTES` (`A-15`):**
   - Винесено єдине джерело `/ratings` і `/ratings/admin` у `src/lib/config/hiddenRoutes.ts` для `src/beta-checklist.test.ts` і `scripts/generate-sitemap.ts`.
   - Широкий фільтр `!f.startsWith('src/lib/ratings/')` у `src/beta-checklist.test.ts` замінено точним винятком лише для 2 файлів без посилань (`src/lib/ratings/cards/render.ts` і `src/lib/ratings/firebase/client.ts`).
2. **`ChooseGroupsView.svelte` (`A-16`):**
   - Додано callable `listGroupCodes` (повертає лише `id`, `yearId`, `code`, `kind`, `subjects` без оцінок, імен учнів і `readers`); `ChooseGroupsView.svelte` тепер використовує її замість прямого запиту до `groups`.
3. **Посилення безпеки й атомарності Cloud Functions:**
   - `loginWithPin`: `scrypt` повернуто до `N=32768` (за `04 §2`), експортовано `computeBackoffSec` (тестується реально в `check-functions.mjs`), `extractClientIp` бере крайній правий IP із `x-forwarded-for`, неіснуючі `teacherId` більше не створюють `loginAttempts/{randomId}`.
   - `applyChanges`: увесь пакет і `ops/{opId}` виконуються в одній транзакції з перевіркою `existingActor === actorKey`; додано LWW (`naUpdatedAt`) для поля `na`.
   - `setMyGroups` / `claimSlot` / `confirmNoSlots` / `setLessonsPerWeek` / `generateCardData`: `assertSafeDocId` на всіх ID, перевірка існування груп і предметів, оновлення `group.readers` / `enrollments.readers` і `readers.ts` для власників слотів, очищення `resolution` при повторному відкритті конфлікту, батчинг `setLessonsPerWeek` по 400.
   - `admin.ts`: Zod-валідація для `adminManageGroup`, `adminSetTeacher`, `adminUpdateSettings`; `targetTeacherId` + перевірка присутності в `claimants` для `adminResolveConflict`; прямий `doc(groupId).get()` в `adminRecalculate`; транзакційне `sv++`; батчинг по 400 без `cRef.get()` у циклі.
   - `backup.ts`: розширено список колекцій (`years`, `settings`, `subjects`, `teachers`, `students`, `groups`, `enrollments`, `assignments`, `slotStatus`, `cells`, `conflicts`) без `teacherAuth`.
   - `adminStore.svelte.ts`: фільтр `where('yearId', '==', this.yearId)` для річних колекцій і гарантований `id: d.id`; `session.svelte.ts`: очищення стану викладача при вході адміна й точніші повідомлення для lockout / мережевих помилок.
4. **Відкриті зовнішні пункти (потребують середовища/власника):**
   - Файли шрифтів `Tinos-Regular.ttf`, `Tinos-Bold.ttf`, `LICENSE.txt` у `static/ratings/fonts/` (недоступні без зовнішнього завантаження).
   - Node 25.4.0 локально vs `engine-strict=true` (встановлення виконувалося без зміни `.npmrc`).

## 3. Що НЕ виконано / потребує дій власника

- Створення реальних хмарних проєктів Firebase (OQ-01, OQ-17), Blaze, бюджетних сповіщень, reCAPTCHA-ключів App Check, Secret Manager `PIN_PEPPER`.
- Розгортання Cloud Functions, правил та індексів у реальний проєкт.
- Файли шрифтів `Tinos-Regular.ttf`, `Tinos-Bold.ttf`, `LICENSE.txt` у `static/ratings/fonts/` та знеособлений еталон `docs/rating-system/assets/card-reference.pdf`.
- Реальний експорт 41 Google Таблиці у `.private/exports/` (Apps Script) для повної золотої звірки Етапу 6.
- Живий прогін `npm run check:ratings:rules` у поточному середовищі був перерваний перезапуском сервера під час першого завантаження `firebase-tools@15` через `npx` — варто перезапустити локально після кешування CLI.
- Playwright E2E сценарії (`e2e/ratings/*`) проти запущених емуляторів + `npm run build` перевіряються окремо після додавання шрифтів Tinos і запуску емуляторів.
- Етап 7 (пілот) і Етап 8 (повний запуск) — операційні етапи власника.
- Кнопка «Відкотити цю зміну» в `AdminAuditAndSecurity` і ручне перенесення учня між групами / CSV-імпорт списків учнів в `AdminGroups` — каркас готовий, деталізація для наступної ітерації.

## 4. Команди для перевірки

```bash
npm run check
npm run lint
npm run check:ratings:functions
npm run build:ratings:functions
npx vitest run src/lib/ratings/
npm run check:ratings:rules   # потребує мережі/кешу firebase-tools@15 та Java
npm test
npm run build
```
