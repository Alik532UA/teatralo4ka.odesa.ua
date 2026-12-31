# 03. Модель даних (Firestore)

База — Firestore (Native mode) у **новому проєкті** школи, регіон `europe-central2`. Усі дані з Firestore на клієнті
проходять `zod`-схеми (`src/lib/ratings/schemas/`), які **відкидають** непридатне (конвенція репозиторію).

Принцип: **документ = межа доступу**. Правила Firestore не вміють фільтрувати поля, тому те, що однакові люди
бачать разом, лежить в одному документі, а те, що різні — у різних.

## 1. Колекції (огляд)

| Колекція | Ключ | Хто читає | Хто пише |
|---|---|---|---|
| `public/loginRoster` | один документ | будь-хто (з App Check) | сервер |
| `years/{yearId}` | `2026-2027` | викладачі й адмін | адмін (callable) |
| `conversionTables/{version}` | `v1` | викладачі й адмін | адмін (callable) |
| `subjects/{subjectKey}` | `dance` | викладачі й адмін | адмін |
| `teachers/{teacherId}` | slug | сам викладач, адмін | сервер/адмін |
| `teacherAuth/{teacherId}` | slug | **ніхто з клієнтів** | лише сервер |
| `loginAttempts/{teacherId}` | slug | **ніхто** | лише сервер |
| `groups/{yearId}_{groupCode}` | `2026-2027_6Т-18` | викладачі групи, адмін | адмін |
| `students/{studentId}` | випадковий id | адмін | адмін |
| `enrollments/{yearId}_{studentId}` | — | викладачі групи, адмін | адмін |
| `assignments/{id}` | викладач × група × предмет | сам викладач, адмін | сервер |
| `cells/{cellId}` | учень × предмет (× претендент) | `readers[]`, адмін | **лише сервер** |
| `slotStatus/{yearId}_{studentId}_{slot}` | — | викладачі групи, адмін | лише сервер |
| `conflicts/{id}` | — | адмін | сервер |
| `audit/{autoId}` | — | адмін | сервер |
| `securityEvents/{autoId}` | — | адмін | сервер |
| `ops/{opId}` | — | ніхто | сервер (ідемпотентність, TTL 14 днів) |
| `settings/ui`, `settings/cards` | — | викладачі, адмін | адмін |

**Клієнт не пише** в `cells`, `slotStatus`, `conflicts`, `audit`, `assignments`: усі записи — лише через callable-функції (A-02).
Це дає валідацію, обчислення й журнал в одному місці й виключає «записане чужим входом» при зміні користувача.

## 2. Ідентифікатори

- `yearId` — `2026-2027`.
- `teacherId` — стабільний slug із сайту (`masters.index.json:id`), напр. `test-teacher-1` (латиницею, **без** розкриття
  зайвого). Якщо викладача немає на сайті — адмін задає slug вручну.
- `studentId` — випадковий (20 символів Base32), **не** похідний від імені.
- `groupId` — `{yearId}_{код групи}` (код із кирилицею допустимий; у `cells` для індексів використовуємо `groupId`).
- `cellId` — для звичайного предмета: `{yearId}_{studentId}_{subjectKey}`.
  Для слотів: `{yearId}_{studentId}_{slot}_{teacherId}` (`slot` = `indSpeech` | `elective`), щоб претенденти мали свої
  документи (D-15).
- `opId` — UUID v4.

## 3. Документи (поля)

Типи: `ts` — Firestore Timestamp; `int` — ціле; усі рядки — UTF-8; максимальний розмір документа — 8 КБ (тримати малим).

### 3.1. `years/{yearId}`
```
id: '2026-2027'
status: 'active' | 'archived'
semesters: { 1: { start: '2026-09-01', end: '2026-12-31', frozen: false, deadline: null },
             2: { start: '2027-01-10', end: '2027-05-31', frozen: false, deadline: null } }
naThreshold: 4                  // int 1..12
tablesVersion: 'v1'
calcVersion: 1
ui: { otherSubjects: 'hidden' | 'dimmed' }
```
`frozen` = семестр закрито для змін викладачів; адмін може змінювати. `deadline` — інформаційна дата (банер, статистика).

### 3.2. `conversionTables/{version}`
```
version: 'v1'
percentGrade: [ { from: 1, to: 8, grade: 1 }, …, { from: 98, to: 100, grade: 12 } ]
attendance: {
  '1': [ { missed: 0, percent: 100, grade: 12 }, …, { missed: 11, percent: 1, grade: 1 } ],
  '2': [ … ], '3': [ … ] }
createdAt: ts, note: '16 пропущених при 3 уроках = 20%'
```
Тест-інваріант: зміст `v1` збігається з таблицями 02 §3–4 і з файлами сайту (`gradingTables.ts`, `teacherGuidePercent.ts`).

### 3.3. `subjects/{subjectKey}`
```
key: 'dance'; title: 'Танець'; short: 'Танець'; cardTitle: 'Танець'
kind: 'group' | 'slotIndSpeech' | 'slotElective'
aliases: ['Хореографія'?]     // для імпорту
order: 20                      // порядок у табелі за замовчуванням
```

### 3.4. `teachers/{teacherId}` — профіль (читає сам викладач і адмін)
```
id, displayName: 'Прізвище Ім'я По батькові', shortName: 'Прізвище І.Б.'
subjects: ['acting', 'stageSpeech']       // з бази сайту; правляться адміном
active: boolean                           // false = відключено
hasPin: boolean
profileConfirmedAt: ts | null
createdAt, updatedAt
```
Телефони, пошти, Telegram — **не зберігаємо**.

### 3.5. `teacherAuth/{teacherId}` — лише сервер
```
pinHash: base64            // scrypt(pin + salt) → HMAC-SHA256 із pepper (Secret Manager)
pinSalt: base64
pinSetAt: ts
sv: 3                      // sessionVersion: +1 при скиданні PIN/відключенні/«вийти всюди»
active: boolean            // дубль, на нього дивляться правила (get)
```

### 3.6. `loginAttempts/{teacherId}` — лише сервер
```
fails: int; lastFailAt: ts; lockedUntil: ts
ipFails: { '<hash IP>': { n, at } }   // для м'якого ліміту по IP; зберігається хеш, не IP
```

### 3.7. `public/loginRoster`
```
updatedAt: ts
teachers: [ { id: 'test-teacher-1', name: 'Тестовий Викладач' }, … ]   // лише активні з PIN; без предметів і груп
```
Оновлює сервер при зміні активності/PIN. Читається анонімно (публічні імена вже є на сайті).

### 3.8. `groups/{groupId}`
```
id, yearId, code: '6Т-18', department: 'T' | 'E' | 'MT' | 'M' | 'ART', kind: 'E' | 'T'
masterTeacherIds: ['…']          // «майстер курсу»; може бути кілька
subjects: [ { key: 'acting', lessonsPerWeek: 2, order: 1 }, … ]    // лише групові; слоти — окремо
slots: { indSpeech: true, elective: true }                          // чи допускається слот у групі
studentCount: int
readers: ['teacherId', …]         // усі прикріплені викладачі + майстри (сервер підтримує)
```

### 3.9. `students/{studentId}` (лише адмін; клієнт викладача **не читає**)
```
id, last: 'Тестовий', first: 'Учень', createdAt
```
Прізвище й ім'я потрібні викладачам для вибору учня, тому їхня копія є в `enrollments` (3.10) — поле `displayName`.
Окремий `students` потрібен для історії між роками й видалення за запитом (право на видалення).

### 3.10. `enrollments/{yearId}_{studentId}`
```
yearId, studentId, groupId, no: int (№ у групі), displayName: 'Прізвище Ім'я'
status: 'active' | 'left'
slotsConfirmedNone: false         // «інших предметів немає» (майстер)
readers: [teacherIds]             // копія groups.readers для запитів
```
Запит викладача: `enrollments where groupId == X and readers array-contains tid`.

### 3.11. `assignments/{teacherId}_{groupId}_{subjectKey}`
```
teacherId, groupId, yearId, subjectKey          // subjectKey: груповий предмет, або 'slot:indSpeech' | 'slot:elective'
kind: 'subject' | 'slot'
status: 'active' | 'pending' | 'rejected'       // pending — прикріплення викладача очікує перегляду адміна (A-12): діє, поки не відхилено
createdBy: 'teacher' | 'admin', createdAt
```
Для групових предметів `status` одразу `active` лише якщо адмін призначив; якщо відзначив сам викладач — `pending` (діє).
Відхилення = `rejected` → доступ зникає, `readers` перераховуються.

### 3.12. `cells/{cellId}` — оцінки (ядро)

**Звичайний предмет:**
```
id, yearId, groupId, studentId, subjectKey
kind: 'subject' | 'slot'
slot?: 'indSpeech' | 'elective'; slotIndex?: 1     // для слотів
teacherId?: 'test-teacher-1'                        // для слотів: претендент
slotState?: 'active' | 'pending' | 'rejected'       // для слотів
title?: 'Гітара'                                     // назва предмета за вибором (необов'язково)
lessonsPerWeek: 2                                    // знімок з групи на момент збереження (для att)
readers: ['teacherId', …]                            // викладачі предмета + майстри групи
writers: ['teacherId', …]                            // викладачі, яким дозволено писати (для слотів — претендент)
s1: SemesterCell | null
s2: SemesterCell | null
final?: { year: int | 'NA' | null }                  // кеш підсумкової за рік
tv: 'v1', calcV: 1
updatedAt: ts, updatedBy: 'teacherId' | 'admin:<uid>'
```
`SemesterCell`:
```
na: boolean                                            // «Не атестовано» (стан предмета)
att:  { src, missed?, percent?, grade, t }             // t — скоригований час клієнта в мс (для LWW)
beh?: { src: 'grade', grade, t }
ctl?: { src, percent?, grade, t }
work: { src, percent?, grade, t }
result: { state: 'num' | 'NA' | 'INCOMPLETE', value?: int, reason?: 'flag' | 'below' | 'dash', inputsCount: int }
```
Поле, якого немає, = порожнє. `result` обчислює сервер при кожному записі (A-02) і зберігає (кеш): клієнт нічого не довіряє
в `result`, тільки показує; для оптимістичного відображення він рахує те саме `ratingCalc`.

Розмір: ~1,2 КБ; на рік школи (≈600 учнів × ≈6 предметів) ≈ 3 600 документів, ≈ 4,5 МБ.

### 3.13. `slotStatus/{yearId}_{studentId}_{slot}` — видно всім викладачам групи
```
yearId, groupId, studentId, slot
filled: boolean
activeTeacherId, activeTeacherName: 'Прізвище І.Б.'
claimants: int                      // скільки претендентів (з pending)
hasConflict: boolean
readers: [teacherIds групи]
```
Оцінок тут **немає**. Це те, що бачить другий претендент: «уже внесено: Прізвище І.Б.».

### 3.14. `conflicts/{id}`
```
id: '{yearId}_{studentId}_{slot}'
yearId, groupId, studentId, slot
claimants: [ { teacherId, name, cellId, state: 'active'|'pending', since: ts } ]
state: 'open' | 'resolved'
resolution?: { by: 'admin:<uid>', at: ts, decision: 'keepActive' | 'both' | 'replace' | 'reject', note }
```

### 3.15. `audit/{autoId}`
```
at: ts (серверний), actorType: 'teacher' | 'admin' | 'system', actorId
action: 'cell.change' | 'cell.na' | 'slot.claim' | 'slot.resolve' | 'assignment.set' | 'pin.issue' | 'pin.reset' |
        'login.ok' | 'login.fail' | 'session.revoke' | 'card.generate' | 'year.freeze' | 'recalc' | 'change.rejected' | …
groupId?, studentId?, subjectKey?, semester?, field?
before?: any (стисло), after?: any (стисло)
opId?, deviceId?
expireAt?: ts          // TTL: login.* — 180 днів; решта — 2 роки+
```
Імен учнів у журналі немає: `studentId` + (адмін-панель підтягує ім'я для показу).

### 3.16. `securityEvents/{autoId}`
`type: 'lockout' | 'burst' | 'revokedLogin' | 'rosterQuery'`, `teacherId?`, `ipHash?`, `count`, `at`, `expireAt` (TTL 180 днів).

## 4. Індекси (`firebase/ratings/firestore.indexes.json`)

- `cells`: `yearId ASC, groupId ASC, readers ARRAY_CONTAINS` — картка/список групи.
- `cells`: `yearId ASC, studentId ASC, readers ARRAY_CONTAINS` — картка учня.
- `enrollments`: `groupId ASC, readers ARRAY_CONTAINS, no ASC`.
- `assignments`: `teacherId ASC, yearId ASC`.
- `audit`: `groupId ASC, at DESC`; `actorId ASC, at DESC`; `studentId ASC, at DESC` (лише адмін).
- `conflicts`: `state ASC, yearId ASC`.
Виконавець остаточно виводить індекси з запитів і перевіряє емулятором (без ручного «створити індекс за посиланням»).

## 5. Підтримка `readers`/`writers` (відповідальність сервера)

`readers` — єдина основа правил читання. Інваріанти:
- `cells.readers` = `assignments` (active/pending) за предметом клітинки ∪ `groups.masterTeacherIds` групи.
- `cells.writers` = викладачі предмета (assignments) для звичайних предметів; `{teacherId}` для слотів.
- `enrollments.readers`, `groups.readers`, `slotStatus.readers` = усі прикріплені викладачі групи ∪ майстри.
- Адмін читає все за claim `role:'admin'` (не через `readers`).
- При зміні `assignments`, `masterTeacherIds`, `active` викладача сервер **перераховує** `readers` у зачеплених документах
  (пакетами ≤ 400, у транзакції по групі). Тест-інваріант «readers узгоджені» запускається в `check:rules` і в нічному
  перевірочному скрипті адміна (07 «Перевірка цілісності»).
- Відключений викладач (`teacherAuth.active=false`) видаляється з усіх `readers` фоновим перерахунком; до його завершення
  доступ уже закритий правилами (04 §4).

## 6. Конкурентність і порядок змін

- Різні викладачі пишуть **різні** документи (різні предмети) — конфліктів немає.
- Один документ пишуть той самий викладач із різних пристроїв або колега за допомогою: правило **LWW за полем**: кожне
  поле несе `t` — час клієнта, скоригований на зсув годинника (клієнт під час входу отримує `serverTime` і зберігає
  `offset = serverTime − Date.now()`). Сервер застосовує зміну поля, лише якщо `change.t >= field.t`; інакше відповідає
  `stale` і повертає актуальне значення.
- Ідемпотентність: `ops/{opId}` (TTL 14 днів). Повторний `opId` повертає збережений результат, нічого не змінюючи.
- Зміна `lessonsPerWeek` групи → перерахунок усіх `att` у `cells` цієї групи/предмета (функція, пакетами; журнал `recalc`).

## 7. Видалення й зберігання

- «Право на видалення»: адмін може видалити `students/{id}` і анонімізувати `enrollments`, `cells`, `audit` (замінити ім'я
  на «видалено», лишити оцінки без особи або видалити — рішення адміністрації). Реалізує окремий callable, у v1 — скрипт адміна.
- Річний архів: після закриття року `years/{id}.status='archived'`; клітинки лишаються (читання адміном і майстрами за запитом).
- Політика строків зберігання персональних даних — відкрите питання OQ-12 (за замовчуванням: оцінки й табелі — безстроково
  в архіві адміна; доступ викладачів до архівних років вимкнений).

## 8. Резервні копії

- Щоденний знімок рейтингових колекцій у Cloud Storage (`gs://<bucket>/backups/YYYY-MM-DD/`) запланованою функцією
  (`onSchedule`): JSON-вивантаження `years, groups, enrollments, assignments, cells, conflicts` (без `teacherAuth`),
  зберігання 30 днів (lifecycle). До кожного закриття семестру — додатковий ручний знімок.
- Скрипт відновлення в емулятор — частина етапу 8 (перевірка, що резерв придатний).
