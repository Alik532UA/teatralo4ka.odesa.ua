---
name: add-graduate-profile
description: >-
  Канонічний покроковий регламент додавання або оновлення анкети випускника / учня
  («Планета Творчості») в репозиторії: пошук дублів, обробка Nickname/slug/code,
  конвертація фото в WebP, зв'язування вистав, ролей, груп, викладачів, фестивалів,
  ВНЗ, театрів та обов'язкова синхронізація індексів і тестів.
---

# Додавання й оновлення анкет випускників та учнів

Використовуй цю інструкцію щоразу, коли користувач надсилає нову або оновлену анкету (текстом, JSON з `/admin/submissions/`, CSV або фото).

> **Критично:** НЕ запускай `npm run data:graduates` — цей скрипт затирає ручні правки у профілях та індексі. Усі зміни внось точково в профіль і `graduates.index.json`.

---

## Крок 1. Пошук існуючої людини (без дублів!)

1. Перш ніж створювати новий запис, перевір `src/lib/data/graduates.index.json`:
   - за українським іменем/прізвищем,
   - за російським написанням, скороченим іменем чи іншим прізвищем (дівочим/подвійним у дужках),
   - за роком випуску, майстром курсу або слагом/аліасами.
2. Якщо запис без анкети уже є (або людина просто випустилася на ще одному відділенні в інший рік) — **оновлюємо та доповнюємо існуючий запис**, а не створюємо дубль:
   - кілька років випуску кладуться у відсортований масив `graduationYears: [2018, 2021]`, а `graduationYear` має входити до цього масиву;
   - кілька відділень — у `departments`.

---

## Крок 2. Ключі, адреса та `Nickname`

- **`id`** — незмінний стабільний ключ (на нього зав'язані групи, фестивалі, заклади освіти, театри). **Не змінюй `id` без оновлення всіх реєстрів.**
- **Поле `Nickname:` з анкети — це кастомна адреса сторінки (`/projects/galaxy-graduates/<адреса>/`):**
  - Якщо `Nickname` є валідним латинським слагом (`[A-Za-z0-9_-]`, наприклад `DansComic87`, `margotcine`, `al_bryn`, `ylcchk`) — запиши його в **`code`** (та за потреби у `slug`, зберігши попередній `slug` в `aliases` і перезібравши аліаси `npm run build:address-aliases`).
  - Файл анкети в `static/graduates/profiles/` має називатися **`<code || slug>.json`** (функція `graduateAddress()`).
  - Якщо в `Nickname:` людина написала прозу чи кирилицю («Поліна», «Дашка»), у URL лишай латинський трансліт, не став кирилицю в `slug`/`code`.
- **Учень vs Випускник:**
  - Для учнів («Планета Творчості») у профілі та індексі ставиться `"kind": "student"`, `"graduationYear": null` (і за потреби `"enrollmentYears": [...]`).
- **Дата/час заповнення:**
  - Якщо є час подання (з `/admin/submissions/` — `createdAt`, або з форми/CSV), додай **`submittedAt`** (`"YYYY-MM-DDTHH:mm:ss"`); якщо людина заповнювала анкету кілька разів — веди відсортований масив `submissionDates`.

---

## Крок 3. Фотографії — ТІЛЬКИ WebP через скрипти

**Заборонено класти `.jpg` / `.jpeg` / `.png` у `static/graduates/`.** Усі фото конвертуй у WebP:

1. **Головний портрет (аватар) і додаткові портрети:**
   ```powershell
   npx tsx scripts/convert-extra-photo.ts --slug=<slug> --index=1 --src="шлях\до\фото.jpg"
   ```
   - `--index=1` створює `<slug>-96.webp`, `<slug>-192.webp`, `<slug>-480.webp` (портрети завжди називаються за `slug`, НЕ за `code`).
   - `--index=2`, `3`… створюють додаткові портрети (`<slug>-2-96.webp` тощо).
   - **Обов'язково перевір кадрування очима!** Якщо на квадраті зрізано верх голови або обличчя зміщене — перегенеруй з `--top=0.0`..`0.5` (`0` = від самого верху) і/або `--left=0.0`..`1.0`.
   - У профілі та в `graduates.index.json` вистав `hasPhoto: true` (та `photoCount: N`, якщо портретів $\ge 2$).

2. **Фото у галерею профілю (`gallery`):**
   ```powershell
   npx tsx scripts/convert-graduate-gallery.ts --slug=<code_or_slug> --dir="тека_з_фото"
   ```
   - Створює `static/graduates/gallery/<адреса>/01.webp`… (до `1280px` по довшій стороні).
   - Додай шляхи в масив `gallery` профілю і зареєструй розміри кожного знімка в `src/lib/config/localImages.ts` (перевіряє `localImages.test.ts`).

---

## Крок 4. Зв'язування з наявними сутностями сайту

**Не залишай «голим текстом» те, що вже має свою сторінку або може бути зв'язане з реєстром.** Перевіряй по черзі:

### 4.1. Вистави та ролі (`plays.data.json`)
- Якщо назви вистав чи ролей написані російською або з помилками — переклади **українською**, вирівняй роки.
- Пошукай кожну виставу в `src/lib/data/plays.data.json` (за назвою, близьким роком $\pm 1$, курсом, перекладом/оригінальною назвою).
- Якщо відповідник знайдено:
  1. У рядку `plays` анкети вкажи **`"playId": "<id_вистави>"`**, узгоджену роль у `"role"` та опис `"text"`.
  2. Перевір масив `participants` цієї вистави в `plays.data.json`:
     - Якщо випускник уже є в `participants` — додай **`"fromRegistry": true`**.
     - Якщо підтверджено його участь, але імені ще немає в `participants` — дотримуйся правил ролей і складу (`play-cast.test.ts` **забороняє** ставити `fromRegistry: true`, якщо імені немає в `participants` вистави!).
  3. За потреби доповни `roles` самої вистави в `plays.data.json` (за перевіркою `play-cast.test.ts` назви ролей мають збігатися).
- **Пастка `posviata` («Посвята в Мистецтво»):** Посвяту не додають у `playIds` жодної групи; роль виконавця живе саме в рядку анкети.

### 4.2. Групи та курси (`groups.data.json`)
- Пошукай групу/курс в `src/lib/data/groups.data.json` за назвою, абревіатурою `abbr`, роками випуску та майстрами.
- Якщо група **існує** в реєстрі: додай `id` випускника у **`memberIds`** групи (або потрібної частини `parts[].memberIds`) і **НЕ** дублюй її в `unlinkedGroups` профілю (`graduates.test.ts` забороняє дублювання).
- У `unlinkedGroups` профілю залишаються лише ті групи, у яких ще немає власної сторінки в `groups.data.json`.

### 4.3. Майстри курсу та викладачі (`masters.index.json` + `static/masters/profiles/*.json`)
- Знайди кожного майстра й викладача в `src/lib/data/masters.index.json`, використовуй лише їхні точні `id` у полях `masters` і `teachers` (без дублікатів).
- Якщо в анкеті зазначено предмет, якого ще немає в списку `subjects` цього викладача — додай його **синхронно** і в `masters.index.json`, і в `static/masters/profiles/<id>.json` (перевіряє `masters-data.test.ts`).

### 4.4. Фестивалі (`festivals.data.json`)
- Пошукай згадані у біографії чи переліку поїздки в `src/lib/data/festivals.data.json` за назвою та роком.
- Якщо збігається — додай `id` випускника у відповідний список фестивалю (`memberIds` — учасник-учень, `alumniIds` — уже випускник, `coachAlumniIds` — коуч) та синхронізуй `festivals` у профілі згідно з `festivals.test.ts`.

### 4.5. Заклади освіти після школи (`institutions.data.json`)
- Якщо у графі після школи / біо є ВНЗ, коледж, театральний чи музичний заклад — перевір `src/lib/data/institutions.data.json`.
- Коли заклад є в реєстрі:
  - додай запис `{ id, year?, programme?, master?, masterSlug? }` у `students` (або в `institutions.data.json`);
  - рядок **`afterGraduation`** у профілі узгоджуй з форматом закладу (наприклад `"Вступ 2026: КНУТКіТ, акторський, курс ..."`), бо `institutions.test.ts` звіряє згадки зі словом `"Вступ"` і `institutions.data.json` **в обидва боки**.

### 4.6. Театри (`theatres.data.json`)
- Якщо людина працює або грала в театрі — перевір `src/lib/data/theatres.data.json`.
- Якщо театр знайдено (або додано туди запис):
  1. У `members` театру додай `{ id, mention, since?, until?, role? }`.
  2. У масиві **`bio`** анкети обов'язково оформи фразу `mention` **внутрішнім Markdown-посиланням** на сторінку театру: `[<mention>](/projects/galaxy-graduates/theatres/<slug>/)` (гейт `theatres.test.ts` вимагає дослівної наявності `mention` і внутрішнього посилання в прозі анкети).

### 4.7. Текст «Про себе» та контакти
- У `bio` чисть зайві емодзі/чернетки анкети, зберігай живий голос випускника у вигляді масиву абзаців.
- Публічні соцмережі (`instagram`, `facebook`, `youtube`, `tiktok`, канал) додавай у `socials` (без дублікатів).
- Приватні номери телефонів та особисті `@telegram`-контакти в публічний профіль **НЕ** викладаються (за потреби модератор зберігає їх в `/admin/contacts/`).

---

## Крок 5. Синхронізація індексів і фінальна перевірка

1. JSON-файли форматуй **табами (`\t`)** та закінченням рядків **LF (`\n`)**.
2. Онови запис у `src/lib/data/graduates.index.json`:
   - `profileSize` = точний розмір файлу профілю в байтах із `\n` (`Buffer.byteLength(text.replace(/\r\n/g, '\n'), 'utf8')`),
   - `playCount` = `profile.plays.length`,
   - `hasPhoto`, `photoCount`, `code`, `slug`, `aliases`, `masters`, `teachers`, `departments`, `enrollmentYears`, `graduationYear` / `graduationYears`.
3. Перезбери похідні індекси:
   ```powershell
   npm run build:play-cast
   npm run build:play-core
   npm run build:search-index
   npm run build:address-aliases
   npm run build:submissions-history
   ```
4. Прожени перевірки (спочатку цільові, потім загальні):
   ```powershell
   npx vitest run src/lib/data/graduates.test.ts src/lib/data/play-cast.test.ts src/lib/data/plays.test.ts src/lib/data/groups.test.ts src/lib/data/institutions.test.ts src/lib/data/theatres.test.ts src/lib/data/festivals.test.ts src/lib/data/masters-data.test.ts src/address-aliases.test.ts src/search-index.test.ts src/eol.test.ts src/lib/config/localImages.test.ts
   npm run check
   npm run lint
   npm test
   ```
