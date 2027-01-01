# 04. Вхід, PIN і безпека

## 1. Модель загроз (коротко)

| Загроза | Заходи |
|---|---|
| Зловмисник з публічним `apiKey` створює анонімні акаунти й читає базу | Доступ **лише за claims**, що видає сервер після PIN; `request.auth != null` ніде не є умовою; анонімна автентифікація вимкнена |
| Підбір PIN | Серверне експоненційне очікування на викладача (стеля 15 хв), м'який ліміт по IP, 10⁶ комбінацій, App Check |
| Викрадена база (витік хешів) | PIN хешується scrypt + HMAC із pepper у Secret Manager; pepper не лежить поруч із базою |
| Викладач звільнений / PIN скомпрометовано | Скидання PIN + `sv++` + відкликання токенів + правила перевіряють `active` і `sv` |
| Викладач бачить чужі оцінки | Документи за предметами, `readers[]`; чужих значень на клієнті немає |
| Підміна клієнта (код на GitHub Pages повністю у руках атакуючого) | Правила й функції не довіряють клієнтові; усі запити перевіряються сервером |
| Зловживання витратами (спам викликів) | App Check enforce, `maxInstances`, бюджетне сповіщення, ліміти запитів |
| Витік персональних даних неповнолітніх | Мінімізація, регіон ЄС, імена лише в `enrollments`, без трекерів, журнал без імен |
| Блокування чужого входу (DoS через помилкові PIN) | Стеля 15 хв; «довірені пристрої» не потребують PIN; адмін бачить блокування й знімає його |
| Спам `loginAttempts/{randomId}` для неіснуючих ID | Для неіснуючого `teacherId` документ не створюється — затримка й лічильник ідуть у `_ip_${ipHash}` |
| Горизонтальна ескалація через `setMyGroups` (`A-12`) | Компроміс UX: `pending` одразу дає доступ лише до валідних груп/предметів; усі зміни фіксуються в `audit`, адмін бачить нові прикріплення і може миттєво відхилити (`rejected`) |

Нижня межа: кожна вимога цього файлу має автоматичний тест (§9).

## 2. PIN

- Лише цифри `0–9`, довжина 6 → 1 000 000 варіантів (D-24); підбір стримує очікування до 15 хв між спробами.
- Генерується **сервером** `crypto.randomInt` (CSPRNG), адмін бачить чинний PIN у таблиці викладачів (D-24). У `teacherAuth` лежать хеш і відкритий PIN;
  клієнтам ця колекція недоступна, у бекап не потрапляє, читає її лише `adminGetPins`.
- Пробіли й дефіси у введеному PIN відкидаються.
- Скинути можна одному, кільком або всім викладачам. Старий PIN перестає діяти відразу (`sv++`).
- PIN доставляє адмін поза системою (Telegram особисто); система нічого не надсилає.
- Хеш: `scrypt(pin, salt, N=2¹⁵, r=8, p=1, keylen=32)` → `HMAC-SHA256(pepper, scryptHash)`. Порівняння — `timingSafeEqual`.
  Параметри вибрати так, щоб перевірка займала 80–200 мс на мінімальному екземплярі функції (виконавець міряє).

## 3. Вхід

### 3.1. Callable `loginWithPin({ teacherId, pin, deviceId })`
Налаштування: `enforceAppCheck: true`, `region: 'europe-central2'`, `maxInstances: 5`, `memory: 256MiB`, `timeoutSeconds: 15`.

Алгоритм (псевдокод, усе в транзакції по `loginAttempts/{teacherId}`):
```
1. Перевірити формат; teacherId має існувати серед teacherAuth, інакше — відповідь як за невірний PIN
   (однаковий час: виконати фіктивний scrypt).
2. now = serverTime; att = loginAttempts[teacherId]
3. Якщо now < att.lockedUntil → throw resource-exhausted з { retryAfterMs }       // PIN навіть не перевіряється
4. ipLimit: якщо за останні 10 хв з цього ipHash > 30 невдач по всій системі → resource-exhausted (ліміт 60 с).
5. Якщо !teacherAuth.active → рахується як невдача (однакова відповідь «Невірний PIN»).
6. Якщо hash(pin) збігається:
      loginAttempts.fails = 0; lockedUntil = null
      token = createCustomToken('t_' + teacherId, { role:'teacher', tid: teacherId, sv: teacherAuth.sv })
      audit(login.ok); return { token, serverTime, profile? }
7. Інакше:
      fails += 1; delay = min(2^(fails-1) c, 900 c); lockedUntil = now + delay; lastFailAt = now
      Якщо lastFailAt старший за 24 год — fails скидається на 1 перед додаванням.
      audit(login.fail), якщо fails ≥ 10 — securityEvents(lockout)
      throw permission-denied { retryAfterMs: delay }
```
- Послідовність затримок після невдач: 1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 900 (стеля), 900…
- Лічильник **не** скидається перезавантаженням сторінки, зміною браузера чи пристрою — він на викладача.
- Помилка «невірний PIN» та «викладача немає/відключено» **неотличимі** для клієнта (крім відліку).
- Клієнт: `signInWithCustomToken(token)`; далі отримує `idTokenResult.claims` (`role`, `tid`, `sv`).

### 3.2. Сесії
- Постійність: `browserLocalPersistence` (залишається після закриття). Токен оновлюється автоматично.
- Claims не змінюються без повторного входу; безпеку **негайного відрізання** дають правила (§4), а не час життя токена.
- «Вийти» → перевірка черги (01 US-26) → `signOut`, очищення локальних даних користувача (кеш Firestore `clearIndexedDbPersistence`
  після `terminate` — виконавцю перевірити, що чужі дані не лишаються на спільному пристрої).
- `sessionVersion` (`teacherAuth.sv`): скидання PIN, відключення, кнопка адміна «вийти скрізь» збільшують `sv`; правила
  перестають пускати старі токени одразу.

### 3.3. Адміністратор
- Firebase Auth e-mail/пароль (поле «Логін» на екрані — це e-mail; OQ-07). Акаунт створює лише скрипт `scripts/create-admin.mjs`
  (Admin SDK) і виставляє claim `role: 'admin'`; через інтерфейс адміни не створюються.
- Реєстрація користувачів у проєкті **вимкнена** (Identity Toolkit: sign-up disabled).
- Рекомендовано MFA (TOTP; потребує Identity Platform; OQ-15). Мінімум: пароль ≥ 14 символів, перевірка при створенні.
- Адмін-функції перевіряють `request.auth.token.role === 'admin'` **на сервері** кожного разу.

## 4. Правила Firestore (структура)

Файл `firebase/ratings/firestore.rules`. Загальне:
```
function isAdmin()    { return request.auth != null && request.auth.token.role == 'admin'; }
function isTeacher()  { return request.auth != null && request.auth.token.role == 'teacher'
                          && get(/databases/$(database)/documents/teacherAuth/$(request.auth.token.tid)).data.active == true
                          && get(/databases/$(database)/documents/teacherAuth/$(request.auth.token.tid)).data.sv == request.auth.token.sv; }
function tid()        { return request.auth.token.tid; }

match /public/loginRoster          { allow read: if true; allow write: if false; }
match /cells/{id}                  { allow read: if isAdmin() || (isTeacher() && tid() in resource.data.readers); allow write: if false; }
match /enrollments/{id}            { allow read: if isAdmin() || (isTeacher() && tid() in resource.data.readers); allow write: if false; }
match /groups/{id}                 { allow read: if isAdmin() || (isTeacher() && tid() in resource.data.readers); allow write: if false; }
match /slotStatus/{id}             { allow read: if isAdmin() || (isTeacher() && tid() in resource.data.readers); allow write: if false; }
match /assignments/{id}            { allow read: if isAdmin() || (isTeacher() && resource.data.teacherId == tid()); allow write: if false; }
match /teachers/{id}               { allow read: if isAdmin() || (isTeacher() && id == tid()); allow write: if false; }
match /years/{id}, /subjects/{id}, /conversionTables/{id}, /settings/{id}
                                   { allow read: if isAdmin() || isTeacher(); allow write: if false; }
match /{students|conflicts|audit|securityEvents}/{id}  { allow read: if isAdmin(); allow write: if false; }
match /{teacherAuth|loginAttempts|ops}/{id}            { allow read, write: if false; }
match /{document=**}               { allow read, write: if false; }
```
Зауваги:
- Кожне `isTeacher()` коштує двох `get()` (кешуються в межах запиту) — це **читання, що тарифікуються**; вкласти в бюджет.
  Альтернатива, якщо виконавець покаже, що це дорого: один документ `teacherAuth` без дубля (читати один раз у функції-обгортці правил).
- Список запитів до `cells` мусить містити `where('readers', 'array-contains', tid)` — інакше правила його відхилять. Це
  стандартний шаблон Firestore, який емулятор доводить.
- **Жодне правило не спирається на `request.auth != null` як на достатню умову.**
- Правила обмежують запис повністю: `allow write: if false` скрізь; запис лише сервером (Admin SDK обходить правила).

**Спайк S1** (09): довести емулятором, що (а) запит викладача з `array-contains` проходить, а без нього — відхиляється;
(б) читання чужого `cellId` напряму відхиляється; (в) відключений викладач із чинним токеном відхиляється миттєво;
(г) запит анонімного користувача відхиляється всюди, крім `public/loginRoster`.

## 5. Callable-функції (контракти)

Усі: `enforceAppCheck: true`; клієнтські помилки — `HttpsError` із `code` і безпечним текстом; ніяких імен учнів у логах.

| Функція | Хто | Вхід | Дія |
|---|---|---|---|
| `loginWithPin` | будь-хто | `{teacherId, pin, deviceId}` | §3.1 |
| `confirmProfile` | викладач | `{ok: boolean}` | виставляє `profileConfirmedAt`; `ok=false` → подія «потрібна допомога» адміну |
| `listGroupCodes` | викладач, адмін | `{yearId?}` | легкий каталог кодів груп і предметів (без оцінок, імен і `readers`) для `ChooseGroupsView` |
| `setMyGroups` | викладач | `{yearId?, selections: [{groupId, subjectKey|slot}]}` | створює/видаляє `assignments` (`pending`) після перевірки існування груп/предметів, перераховує `readers` |
| `applyChanges` | викладач, адмін | `{opId, changes: Change[]}` | основний запис оцінок (див. нижче) |
| `claimSlot` | викладач | `{studentId, slot}` | вимагає звʼязку з групою (`group.readers`/`masterTeacherIds`/призначення `slot:*`, `A-18`); створює документ слоту (`active` або `pending`), оновлює `slotStatus`, `conflicts`; для `pending` не відкриває `groups.readers` |
| `setLessonsPerWeek` | викладач предмета, адмін | `{groupId, subjectKey, value}` | зміна + перерахунок `att` |
| `confirmNoSlots` | майстер, адмін | `{studentId, value}` | `slotsConfirmedNone` |
| `adminIssuePins` | адмін | `{teacherIds[] | 'all', reveal: true}` | генерує PIN, повертає відкритий текст **один раз** |
| `adminSetTeacher` | адмін | `{teacherId, patch}` | предмети, активність, ім'я |
| `adminSetAssignment` | адмін | … | призначення/відхилення |
| `adminResolveConflict` | адмін | `{conflictId, decision, note}` | US-53 |
| `adminFreezeSemester` | адмін | `{yearId, semester, frozen}` | заморожування |
| `adminRecalculate` | адмін | `{scope}` | перерахунок (02 §11) |
| `adminRevokeSessions` | адмін | `{teacherId | 'all'}` | `sv++` |
| `adminImport*` | адмін | — | імпорт (08), лише на емуляторі й одноразово |
| `generateCardData` | майстер, адмін | `{groupId|studentId, semester}` | повертає *дані* табеля (PDF збирається в браузері), пише в `audit` |

### 5.1. `applyChanges`
```
Change = { cellId, sem: 1|2, field: 'att'|'beh'|'ctl'|'work'|'na', value: FieldValue | {na:boolean} | {clear:true}, t: ms }
```
Перевірки на кожну зміну (усе або кожну окремо; результат по кожній зміні):
1. роль і `isTeacher`-перевірки (active, sv) — вручну в коді функції (не лише claims);
2. викладач ∈ `cell.writers` (адмін — завжди);
3. семестр не `frozen` (для викладача);
4. поле допустиме для `columnsFor(...)`, значення проходить `zod`, діапазони (§02);
5. LWW: `effectiveTs >= field.t`, де `effectiveTs = clamp(t, serverNow + 5 хв)` (`A-17`; перевищення фіксується як `clockClamped: true` в `audit`);
6. слот: якщо `cell.slotState === 'rejected'` — заборонено.
Обчислення: `ratingCalc` → `result`; запис клітинки, `ops/{opId}` і `audit` (`cell.change`/`change.rejected`) в **одній** транзакції (`A-20`).
Відповідь: `[{ cellId, field, status: 'ok' | 'stale' | 'forbidden' | 'invalid' | 'frozen', value?: серверне поточне }]`.
Ліміти: ≤ 25 змін за виклик, ≤ 60 викликів/хв на викладача (м'який, повертає `resource-exhausted` із `retryAfterMs`).

## 6. «Допомога колезі» і безпека пристрою

- Допомога = повний вихід + вхід колеги з його PIN. Це збігається з вимогою власника (D-07) і з правилами авторства.
- Тому US-26 (блок виходу при незбереженому) обов'язковий: незбережені зміни **належать** викладачу, що їх зробив.
- Локальна черга прив'язана до `tid`: на вході іншого викладача черга чужих змін не відправляється під чужим входом; при
  вході першого викладача знову черга відновлюється (поки його не очищено вручну). Виконавець реалізує й тестує
  `queue.tid === currentTid` (Playwright-сценарій «logout-guard»).
- Спільні пристрої: чек-бокс на вході «Це чужий/спільний пристрій» (за замовчуванням вимкнений): тоді сесія `sessionStorage`-подібна
  (`browserSessionPersistence`), кеш Firestore очищається при виході.

## 7. App Check

- Провайдер: reCAPTCHA v3 (або Enterprise) для **нового** проєкту; ключі нові.
- **Enforce** увімкнути для Firestore, Cloud Functions, Auth (де доступно) — одразу в новому проєкті (на хабі ще не ввімкнено).
- Для емулятора й розробки — debug-токени; для e2e — окремий debug-токен у CI.
- Поступового вмикання (спершу «моніторинг», потім enforce) не потрібно: проєкт новий, enforce — з першого дня. Метрики
  «verified / unverified» дивитись у staging до пілоту (10 §5).

## 8. Приватність і дані дітей

- Зберігаємо мінімум: ім'я, прізвище, група, оцінки. Не зберігаємо дату народження, адреси, телефони, фото, батьків.
- Регіон ЄС (Варшава). Доступ до проєкту в Google Cloud IAM — лише власник (+ один резервний власник, OQ).
- Логи Cloud Functions: без імен, без PIN, без токенів. Тест на «забороненні рядки в логах» (grep по тестових прогонах).
- Видалення за запитом — §03.7.
- Бандл і сайт: жодних сторонніх скриптів, окрім reCAPTCHA (App Check) — CSP розширити точково.
- Експорти (CSV/PDF) — лише адміну/майстру; кожне формування в журналі.
- Локальний кеш профілю викладача (`localStorage`, ключ `ratings_profile_<tid>`, поля `id`, `displayName`, `shortName`, `subjects`, `profileConfirmedAt` — без даних учнів): використовується **лише** на не-спільному пристрої (`sharedDevice === false`) для захисту від хибного екрана помилки при тимчасовому збої мережі/другої вкладки, очищається на виході (пропозиція `A-23`, потребує підтвердження власника).
- Правова сторона (згода батьків, політика) — поза межами коду; власник вирішує (OQ-12).

## 9. Обов'язкові тести безпеки

| ID | Тест |
|---|---|
| SEC-01 | Без токена жоден документ, крім `public/loginRoster`, не читається; запис заборонений скрізь |
| SEC-02 | Токен викладача А не читає `cells` викладача Б (чужий предмет) ні напряму, ні запитом |
| SEC-03 | Запит без `array-contains(tid)` відхиляється |
| SEC-04 | Відключений викладач із **чинним токеном** не читає нічого (миттєво) |
| SEC-05 | Після `sv++` старий токен не читає нічого |
| SEC-06 | `loginWithPin`: послідовність затримок 1,2,4,…,900 с; успіх скидає; лічильник переживає «новий пристрій» |
| SEC-07 | Неіснуючий викладач і невірний PIN — однакова відповідь за змістом і приблизно за часом |
| SEC-08 | Під час блокування правильний PIN **не** приймається до кінця відліку |
| SEC-09 | `applyChanges` відхиляє чужий предмет, заморожений семестр, неприпустиме поле/значення, ту саму `opId` не виконує двічі |
| SEC-10 | Слоти: другий претендент не бачить оцінок першого; бачить `slotStatus` |
| SEC-11 | Адмін-функції відхиляють викладача (навіть із підробленим клієнтом) |
| SEC-12 | PIN не потрапляє в журнал/логи/audit; хеш не лежить у доступних клієнту документах |
| SEC-13 | Анонімний вхід вимкнений: `signInAnonymously` повертає помилку |
| SEC-14 | Ліміти розміру документів і перевірка кількості змін у запиті |
| SEC-15 | Лічильник читань при першому (холодному) відкритті групи з 15 учнів і 6 предметів у межах бюджету: викладач одного предмета ≤ 60 документів (15 `enrollments` + 15 `cells` + групові/службові), майстер курсу ≤ 140 (15 + 90 `cells` + `slotStatus` + службові). Повторне відкриття з кешу читає лише змінені документи |
