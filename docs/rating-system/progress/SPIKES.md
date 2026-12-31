# Спайки S1–S5 — чесний статус (2026-12-31)

| Спайк | Опис | Статус | Доказ / Причина |
|---|---|---|---|
| **S1** | Правила Firestore: запит з `array-contains(tid)` проходить, без нього — відхиляється; чужий `cellId` відхиляється; відключений викладач відхиляється миттєво; анонім лише `public/loginRoster` | **ВИКОНАНО** | `npm run check:ratings:rules` (20/20 перевірок на емуляторі `demo-ratings`) + SEC-15 у `npm run test:ratings:functions` (`teacher=32<=60`, `master=113<=140`) |
| **S2** | Поведінка Outbox / `fake-indexeddb` + Web Locks + BroadcastChannel у браузері | **ЧАСТКОВО** | Юніт-тести `src/lib/ratings/outbox/outbox.test.ts` (11/11 PASS); живий браузерний прогін на реальних Android/iPhone ще не виконувався |
| **S3** | Генерація PDF табеля з кирилицею (`pdf-lib` + `@pdf-lib/fontkit` + Tinos) | **НЕ ВИКОНАНО** | У `static/ratings/fonts/` відсутні файли `Tinos-Regular.ttf`, `Tinos-Bold.ttf`, `LICENSE.txt` і знеособлений еталон `docs/rating-system/assets/card-reference.pdf` (від власника) |
| **S4** | Офлайн-оболонка (Service Worker для `/ratings/`) | **НЕ ВИКОНАНО** | За `09-implementation-plan.md` не блокує пілот; окремо не реалізовувалося |
| **S5** | Реальний час `scrypt(N=32768, r=8, p=1)` + HMAC у Cloud Functions | **ВИКОНАНО ЛОКАЛЬНО** | Замір на емуляторі (Node 25 host): ~90–113 мс на виклик `loginWithPin` (в межах 80–200 мс із `04 §2`); на хмарному `256MiB` екземплярі ще потрібно поміряти після створення проєкту |
