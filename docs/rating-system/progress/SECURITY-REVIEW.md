# SECURITY-REVIEW — матриця SEC-01…SEC-15 (2026-12-31)

| ID | Вимога | Де тестується | Статус |
|---|---|---|---|
| SEC-01 | Без токена доступний лише `public/loginRoster`; запис заборонений скрізь | `scripts/ratings/check-rules.mjs` (`npm run check:ratings:rules`) | PASS (емулятор) |
| SEC-02 | Токен викладача А не читає `cells` викладача Б | `scripts/ratings/check-rules.mjs` | PASS (емулятор) |
| SEC-03 | Запит без `array-contains(tid)` відхиляється | `scripts/ratings/check-rules.mjs` | PASS (емулятор) |
| SEC-04 | Відключений викладач із чинним токеном відхиляється миттєво | `scripts/ratings/check-rules.mjs` | PASS (емулятор) |
| SEC-05 | Після `sv++` (`adminIssuePins`) старий токен не читає `cells` | `scripts/ratings/check-rules.mjs` + `scripts/ratings/test-functions.mjs` | PASS (емулятор) |
| SEC-06 | `loginWithPin`: backoff 1, 2, 4, … до 900 с; успіх скидає лічильник | `scripts/ratings/test-functions.mjs` (1s → 2s → 4s live + reset) + `computeBackoffSec` (1..12) | PASS (емулятор) |
| SEC-07 | Невідомий/вимкнений/хибний PIN — однакова відповідь; невідомий ID не створює `loginAttempts/{id}` | `scripts/ratings/test-functions.mjs` | PASS (емулятор) |
| SEC-08 | Під час блокування правильний PIN відхиляється між різними пристроями | `scripts/ratings/test-functions.mjs` | PASS (емулятор) |
| SEC-09 | `applyChanges`: золотий вектор, ідемпотентність `opId`, чужий `opId`, LWW `stale`, F-04 `clockClamped`, non-writer, `rejected` слот, невалідна колонка, `frozen` для викладача / дозволено адміну | `scripts/ratings/test-functions.mjs` | PASS (емулятор) |
| SEC-10 | Слоти: другий претендент не бачить оцінок першого, бачить `slotStatus`; `claimSlot` перевіряє членство в групі й не дає `groups.readers` для `pending` (F-07) | `scripts/ratings/check-rules.mjs` + `scripts/ratings/test-functions.mjs` | PASS (емулятор) |
| SEC-11 | Усі 12 експортованих `admin*` функцій відхиляють токен викладача (`PERMISSION_DENIED`) | `scripts/ratings/test-functions.mjs` (цикл за експортами `functions/src/index.ts`) | PASS (емулятор) |
| SEC-12 | Відкритий PIN не потрапляє в `audit` / доступні клієнту документи | `scripts/ratings/test-functions.mjs` (0 входжень у 27 документах `audit`) | PASS (емулятор) |
| SEC-13 | Анонімний вхід вимкнений (`signInAnonymously` повертає помилку) | **НЕ ПЕРЕВІРЕНО** | Потребує перевірки налаштувань реального Auth-проєкту після створення (OQ-01); в емуляторі не вимагає конфігурації |
| SEC-14 | Ліміти розмірів і кількості змін (`applyChanges` > 25, `setMyGroups` > 200) | `scripts/ratings/test-functions.mjs` | PASS (емулятор) |
| SEC-15 | Лічильник читань при холодному відкритті групи 15×6: викладач ≤ 60, майстер ≤ 140 | `scripts/ratings/test-functions.mjs` (`teacher=32<=60`, `master=113<=140`) | PASS (емулятор) |

## Додаткові перевірки
- `npm run check:functions`: `tsc --noEmit` всередині `functions/` із `firebase-functions@6.x`, `firebase-admin@13.x`, `zod@4.6.7`.
- `npm run check:ratings:functions`: **додатковий статичний/юніт-лінтер** (НЕ набір безпекових тестів — див. F-14).
- `kit.config.js` CSP: точний хост `https://europe-central2-demo-ratings.cloudfunctions.net` зі спільного `ratings-target.json` (без `*.cloudfunctions.net`).
