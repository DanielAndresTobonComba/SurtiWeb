# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-11-29] Tests that touch the real Firebase project**
   Do instead: ask for confirmation before `npm run test:produccion`; locally the app points at the real `surtiweb` project, only tests redirect to emulators.
2. **[2026-11-29] Changing fields in `products`, `orders` or `users`**
   Do instead: update together the `hasOnly([...])` whitelist in `firestore.rules`, the repository, `data/products.json`/seed, and `tests/seguridad.test.js`.

## Shell & Command Reliability
1. **[2026-11-29] Tests run from `tests/`, not the repo root**
   Do instead: `cd tests` first; `pre*` scripts copy `../firestore.rules` and need the Firebase CLI.

## Domain Behavior Guardrails
1. **[2026-11-29] Firebase CDN version appears in many places**
   Do instead: when bumping it, also update the `.replace(...)` calls in `tests/seguridad.test.js`.
2. **[2026-11-29] New script/connection domains**
   Do instead: add them to the CSP in `firebase.json` or they will be blocked in production.

## User Directives
1. **[2026-11-29] Language**
   Do instead: UI text in Spanish, code comments in English, replies to the user in Spanish.
2. **[2026-11-29] Model routing (CLAUDE.md)**
   Do instead: hard changes (rules, orders/stock, concurrency, security) outside plan mode → suggest plan mode first; mechanical tasks → `tarea-simple`.
