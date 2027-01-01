# 05. Архітектура

## 1. Проєкти й середовища

| Середовище | Що | Примітка |
|---|---|---|
| **Локально** | Firebase Emulator Suite: `auth`, `firestore`, `functions` (+ `storage` за потреби), проєкт `demo-ratings` | Безкоштовно, без картки, без реальних квот. Потрібні Java (Firestore-емулятор) і Node. Усі тести виконавця — тут |
| **Прод** | Новий проєкт Firebase школи (ID обирає власник, OQ-01), регіон `europe-central2`, тариф **Blaze** + бюджетне сповіщення $1–5 | Картка потрібна лише для першого розгортання функцій |
| **Staging** (рекомендовано, OQ-17) | Другий проєкт того ж типу | Щоб до пілоту перевірити справжній App Check, токени й квоти; міграція даних тренується тут |
| **Хаб** `promo-web-hub` | Лишається для школи №5 та схожих | Нові скрипти **не торкаються** хаба (трек B окремо, 08) |

Тарифи: хаб — Spark; новий проєкт — Blaze. Blaze не має жорсткого ліміту витрат, тому обов'язкові: бюджетне сповіщення,
App Check enforce, `maxInstances`, мінімум публічних точок входу (лише `loginWithPin` без автентифікації).

## 2. Склад рішення

```
┌──────────── браузер (GitHub Pages, статичний SvelteKit) ───────────┐
│  /ratings/  (SPA-оболонка: вхід, групи, картка учня, табелі)       │
│  /ratings/admin/ (адмін-панель)                                    │
│                                                                     │
│  ratingCalc (спільне ядро)  ←→  Outbox (IndexedDB)  → callable ───┐ │
│  Firestore SDK (persistent cache, лише ЧИТАННЯ) ←─ listeners       │ │
└────────────────────────────────────────────────────────────────────┼─┘
                                                                     ▼
                       Cloud Functions (2-го покоління, europe-central2)
                       applyChanges · loginWithPin · adminXxx · …  (ratingCalc те саме)
                                     │
                                     ▼
                         Firestore (rules: читання за readers/claims, запис заборонено)
```
- **Читання**: Firestore SDK з правилами + **persistent local cache** (IndexedDB) → офлайн-перегляд, миттєве відкриття.
- **Запис**: лише callable `applyChanges` (та інші); локальна черга (Outbox) на клієнті з повторами.
- **Ядро розрахунків** `src/lib/ratings/core/` — чисті TypeScript-функції без Svelte/Firebase; використовується і на клієнті, і в
  функціях (збирається `esbuild` у `functions/lib`). Єдина реалізація — єдина правда.

## 3. Структура репозиторію

```
src/routes/ratings/
  +layout.svelte  +layout.ts  (ssr=false, prerender=true → порожня оболонка; жодних динамічних маршрутів)
  +page.svelte               ← весь застосунок викладача (внутрішня навігація за параметрами адреси)
  admin/+page.svelte         ← адмін-застосунок
src/lib/ratings/
  core/            ratingCalc.ts  tables.ts  columns.ts  readiness.ts  *.test.ts      (чисте)
  schemas/         zod-схеми документів і відповідей функцій
  firebase/        config.ts (named app 'ratings')  auth.ts  db.ts  functions.ts
  state/           session.svelte.ts  outbox.svelte.ts  groups.svelte.ts  editor.svelte.ts  sync.svelte.ts
  outbox/          idbStore.ts  flush.ts  backoff.ts  (+ тести з fake timers)
  components/      LinkedField.svelte  PercentSlider.svelte  GradeChips.svelte  MissedStepper.svelte
                   SubjectSection.svelte  StudentRow.svelte  SyncIndicator.svelte  NaToggle.svelte …
  cards/           layout.ts  render.ts  fonts.ts  zip.ts  (лінивий імпорт)
  admin/           (екрани 07)
functions/
  package.json  tsconfig.json  src/index.ts  src/callable/*.ts  src/lib/*.ts   ← залежності окремо
  (збірка: scripts/ratings/build-functions.mjs: esbuild bundle, що включає ../src/lib/ratings/core)
firebase/ratings/firestore.rules  firestore.indexes.json
firebase.ratings.json            ← конфіг для нового проєкту (rules, indexes, functions, emulators)
.firebaserc                       ← додати alias: hub (promo-web-hub), ratings (<новий ID>), staging
scripts/ratings/                  create-admin.mjs  seed-emulator.mjs  import-*.mjs  recalc.mjs  backup*.mjs
e2e/ratings/                      *.spec.ts
docs/rating-system/progress/      звіти етапів
```
- Новий код **не змішується** з `src/lib/firebase/*` (хаб): окремий named-app `ratings`, щоб не ламати наявну пам'ять-кеш
  Firestore сайту (`memoryLocalCache`) і щоб розділ можна було перенести в окремий проєкт/репозиторій без розплутування.
- У `firebase.ratings.json`: `firestore.rules`, `firestore.indexes`, `functions.source = "functions"`,
  `emulators` на портах, що не перетинаються з існуючими (`9096`, `8084`, `4030`): наприклад auth `9196`, firestore `8184`,
  functions `5101`, ui `4130`.

### Маршрутизація всередині `/ratings/`
Одна сторінка-оболонка (статична), вид визначається параметрами: `?v=groups`, `?v=group&g=2026-2027_6Т-18&sem=1`,
`?v=student&g=…&s=…&sem=1`, `?v=cards&g=…`. Навігація — `pushState` (кнопка «Назад» працює), стан читається після гідрації
(як на сторінці календаря). Прямі посилання відкриваються без помилки `404.html`. Так не потрібні динамічні маршрути й
`entries()`.

## 4. Приховування розділу

Як `/teachers-grades/` (A-07): запис у `HIDDEN_ROUTES` + `hidden-routes.json` + `HIDDEN_ENTRIES` у `kit.config.js`;
`noindex, nofollow`, без canonical/hreflang, поза sitemap; посилань із сайту немає; у `robots.txt` Disallow **не** додається
(інваріант сайту). Англійського дзеркала немає (виконавець перевіряє, що збірка не створює `/en/ratings/`).

## 5. Firebase-клієнт розділу

`src/lib/ratings/firebase/config.ts`:
```ts
const app = initializeApp(ratingsConfig, 'ratings');                 // named app
const db  = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
const auth = getAuth(app);                                           // persistence: browserLocalPersistence
const functions = getFunctions(app, 'europe-central2');
// App Check: initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true })
// Емулятор: якщо import.meta.env.VITE_RATINGS_EMULATOR === '1' → connect*Emulator(...)
```
- Конфіг нового проєкту — **літерал у джерелі** (публічні значення; обґрунтування в існуючому `config.ts`), окремий файл
  `ratingsConfig.ts`. Коментар у `src/lib/firebase/config.ts` про «другу базу» оновити: тепер баз дві, і це свідоме
  рішення: хаб лишається літералом, ratings — окремий літерал.
- `persistentMultipleTabManager`: дві вкладки одного викладача не конфліктують у кеші. Якщо браузер не підтримує
  IndexedDB (приватний режим Safari) — запасний `memoryLocalCache` і **видимий банер** «без офлайн-режиму».
- `signOut` + чистка: `terminate(db)` → `clearIndexedDbPersistence(db)` при виході на «чужому пристрої» (§04 §6).

## 6. Двигун автозбереження (Outbox)

Файли: `outbox/idbStore.ts`, `outbox/flush.ts`, `state/outbox.svelte.ts`. Бібліотека `idb` (мала, ліцензія ISC) — єдина нова
залежність для цього модуля.

Дані в IndexedDB (`ratings-outbox`, версія 1), сховище `changes`, ключ `${tid}|${cellId}|${sem}|${field}`:
```
{ key, tid, cellId, sem, field, value, t, seq, state: 'queued'|'inflight'|'rejected', opId?, tries, nextAt, reason? }
```
Алгоритм:
1. **Запис у чергу** (`enqueue(change)`): перезаписує запис з тим самим ключем (злиття), `state='queued'`, `nextAt = now + commitDelayMs`.
   Паралельно оновлює локальний оверлей (`overlay[key]`), який UI накладає на дані зі снепшоту Firestore (оптимістичне відображення).
2. **Планувальник** (`flush.ts`): таймер до найближчого `nextAt` (`setTimeout`, не `rAF`/`setInterval` — див. пастку про фонові
   цикли в `AGENTS.md`). Збирає до 25 записів `queued`, `nextAt <= now`, для **поточного** `tid`, групує в один виклик `applyChanges`
   з новим `opId`; ставить `inflight`.
3. **Відповідь**: для кожної зміни — `ok`/`stale` → видаляє запис і знімає оверлей (UI береться зі снепшоту, що прийде слухачем);
   `forbidden`/`invalid`/`frozen` → `state='rejected'`, лишається видимим для користувача (US-27); мережева помилка/таймаут →
   `state='queued'`, `tries++`, `nextAt = now + backoff(tries)` (2,4,8,16,32,60 с, ±20 % джитер, далі 60 с).
4. **Тригери негайного скидання**: подія `online`; `visibilitychange` → `visible`; перед закриттям — `pagehide` (спроба один раз;
   гарантія — черга в IndexedDB); завершення вводу (`blur`) не форсує, лише скорочує `nextAt` до `now + 300 мс`.
5. **maxWait**: для кожного ключа зберігається `firstQueuedAt`; якщо `now − firstQueuedAt >= maxWaitMs (8 с)` — відправляти, навіть
   якщо користувач ще рухає (але повзунок під час перетягування викликає `enqueue` лише на відпусканні й на паузах ≥ 150 мс).
6. **Відновлення після перезавантаження**: на старті читає всі `queued/inflight` для поточного `tid`; `inflight` повертає в `queued`
   (відповідь невідома → повторний виклик із **тим самим** `opId` теж безпечний завдяки ідемпотентності).
7. **Вихід** (US-26): `pendingCount(tid) > 0` блокує без підтвердження.
8. **Мульти-вкладки**: `BroadcastChannel('ratings-outbox')`; лише одна вкладка («лідер», через Web Locks API `navigator.locks`)
   виконує flush; решта лише показує стан.
9. Чужий `tid` у черзі: записи лишаються на пристрої, **не** відправляються під іншим входом; їх видно в службовому екрані «Незбережені
   зміни іншого користувача» (з кнопкою «видалити»). Ніколи не відправляти автоматично під іншим `tid`.

Тести (Vitest + fake timers + `fake-indexeddb`): злиття, debounce, maxWait, backoff, перезавантаження, ідемпотентність,
гонка двох вкладок, вихід при непорожній черзі, чужий `tid`. Playwright: `offline` (context.setOffline), `slow3g`, `close-tab`,
`logout-guard`, `two-tabs`.

## 7. Спільне ядро й функції

- `core` не імпортує нічого з `svelte`, `firebase`, `$app`, браузера. Експортує: `tables(version)`, `columnsFor`, `convert*`, `computeResult`,
  `computeYear`, `readiness`, типи. Покрите золотими тестами (02 §9).
- `functions/` збирається `esbuild` в один файл (`--bundle --platform=node --target=node22 --format=cjs`), у `functions/package.json`
  `main: lib/index.js`. Рантайм Cloud Functions — `nodejs22` (репозиторій використовує Node 24 локально; різницю зафіксувати в
  `functions/package.json:engines` і в звіті).
- Усі функції 2-го покоління (`firebase-functions/v2`), регіон `europe-central2`, `maxInstances` 5 (admin 2), `minInstances: 0`
  (холодний старт 1–3 с прийнятний; перший виклик після простою — повільніший: у UI показується «Зберігається…», а не помилка).
- Секрет pepper: `defineSecret('PIN_PEPPER')`.
- Планові: резервна копія (`onSchedule` 03:30 за Києвом), `loginRoster` оновлюється подією.

## 8. CSP і збірка

- У `kit.config.js` (CSP) додати до `connect-src`: `https://europe-central2-<PROJECT_ID>.cloudfunctions.net` (і `https://*.cloudfunctions.net`, якщо
  SDK вибере інший хост), `https://firestore.googleapis.com` і `identitytoolkit.googleapis.com` (вже покриті `*.googleapis.com` — перевірити),
  `https://securetoken.google.com` (є). Для PDF — `worker-src`/`img-src data: blob:` за потреби.
- Інлайн-обробників і спред-атрибутів не використовувати (пастка Svelte 5 із CSP; перевіряє `check-inline-handlers.ts`).
- Бандл: `ratings` — окремий чанк, не потрапляє в бандл інших сторінок; `check-bundle-budget` розширюється власним бюджетом розділу.
- Гейти `postbuild` не повинні вимагати `ratings` у sitemap/посиланнях/lighthouse (hidden).

## 9. CI/CD

Нові перевірки (додаються до `deploy.yml` для PR і `main`), **усі на емуляторах**:
1. `npm run check:ratings:rules` — rules-unit-testing проти `firestore.rules` (SEC-01…05, 10, 14);
2. `npm run check:ratings:functions` — тести функцій на емуляторах (SEC-06…12), золоті вектори;
3. `npm run test:unit` (ядро, outbox, schemas);
4. Playwright `e2e/ratings/*` на зібраному сайті + емулятори (критичні сценарії у `deploy.yml`, повні — у `deep-checks.yml`).

Публікація (`main`): `publish-ratings` — `firebase deploy --only firestore:rules,firestore:indexes,functions --config firebase.ratings.json --project ratings`;
окремий секрет `FIREBASE_SERVICE_ACCOUNT_RATINGS`, ролі: Firebase Rules Admin, Cloud Datastore Index Admin, Cloud Functions Admin,
Service Account User, Artifact Registry Writer, Service Usage Consumer, Secret Manager Secret Accessor (мінімально необхідні, без Owner).
Перша публікація функцій — **вручну власником** (потрібен Blaze і погодження API). Після публікації — крок «звірка розгорнутого з git»
за зразком `verify-deployed-rules.mjs`.

## 10. Спостережуваність

- Функції пишуть структуровані логи (`logger`), без PII; метрики: кількість `applyChanges` за хвилину, відсоток `stale/forbidden`,
  `login.fail`, час відповіді.
- Клієнт: `errorLogger.logError` (без імен). Відхилені зміни (`forbidden`/`invalid`/`frozen`) рахує **сервер**: у `audit` пишеться
  `change.rejected` (без значень, лише тип причини). Адмін-панель «Огляд» показує агрегат: останній резерв, кількість відхилених
  змін за добу, незакриті суперечності, блокування.
- Бюджетні сповіщення — у Google Cloud Billing ($1, $5, $20).

## 11. Витрати (оцінка для 100 викладачів, 600 учнів)

| Стаття | Обсяг | Безкоштовна квота | Висновок |
|---|---|---|---|
| Виклики функцій | ≈ 60–150 тис. на семестр | 2 млн/міс | $0 |
| Читання Firestore | ≈ 20–60 тис./добу піки (кеш зменшує) | 50 тис./добу | близько до межі в піки: центи |
| Записи Firestore (клітинка + журнал) | піки ≈ 40–80 тис./добу | 20 тис./добу | можливі **центи–десятки центів** на добу піків |
| Сховище | < 100 МБ | 1 ГБ | $0 |
| Cloud Build / Artifact Registry | за кожен деплой | малий | центи |
| Secret Manager | 1 секрет | 6 версій безкоштовно | $0 |

Реалістично: від $0 до кількох доларів на місяць у сезон здачі оцінок. Для керування: коалесценція записів журналу
(пакет змін = один запис `audit`), кеш на клієнті, відсутність «опитування» (лише слухачі).

## 12. Бібліотеки (додати лише необхідне; кожна — з перевіркою ліцензії та `audit:ci`)

Клієнт: `idb`, `pdf-lib`, `@pdf-lib/fontkit`, `fflate`. Функції: `firebase-functions`, `firebase-admin` (вже є в dev), `zod`.
Dev: `@firebase/rules-unit-testing`, `esbuild`, `fake-indexeddb`. Шрифт Tinos — як файли у `static/ratings/fonts/` (SIL OFL/Apache — зберегти
файл ліцензії поруч).
Не додавати: UI-бібліотек, state-менеджерів, ORM, трекерів.

## 13. Спайки (досліди до основної роботи — див. 09)

| Спайк | Питання | Критерій |
|---|---|---|
| S1 | Чи пропускають правила запит `array-contains(tid)` і відхиляють усе інше; кількість читань | Тести SEC-01…05 зелені |
| S2 | Persistent cache + named app + вихід/очищення + кілька вкладок; Web Locks | Сценарії `logout-guard`, `two-tabs` |
| S3 | Tinos + кирилиця в `pdf-lib`, розмір бандла, CSP, відсутність помилок у iOS Safari | Тестовий PDF збігається з макетом 06 |
| S4 | Service worker лише для `/ratings/` (область, кеш, оновлення, взаємодія з `app-version.json`) | Оболонка відкривається без мережі; сайт не ламається |
| S5 | Cold start і час `applyChanges` у `europe-central2` | p95 < 2,5 с (холодний), < 600 мс (теплий) |
