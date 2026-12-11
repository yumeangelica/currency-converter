# AGENTS.md — currency-converter

Sidebar-first currency converter (EUR, USD, JPY, CNY, KRW) for GitHub Pages and Floorp's web sidebar.

## Stack and commands

- Vanilla TypeScript, HTML, CSS. Zero runtime dependencies; only dev dependency is `typescript`.
- Bun version pinned in `package.json` `packageManager` (CI reads it via `oven-sh/setup-bun`). Commit `bun.lock`.
- `bun install` · `bun run dev` (port 4317; 3000 is taken locally) · `bun run check` · `bun run test` · `bun run build` → `dist/`.
- Tests are a plain Bun script (`tests/currency.test.ts`), type-checked by `bun run check`; add a regression case for every parser fix.

## Layout

- `src/currency.ts` — pure logic: price parsing (`inspect`, `parseAmount`), formatting, Frankfurter decoding, conversion.
- `src/main.ts` — DOM, storage, clipboard, fetch. `src/style.css` — Palette B. `index.html`, `favicon.svg`.
- `.github/workflows/deploy.yml` — check, test, build, deploy to Pages on push to `main`.

## Rules

- Keep it small: no framework, backend, keys, analytics, external fonts, service worker or new dependencies without a concrete reason.
- Design: preserve the light-only lavender-lilac Palette B, brand-tinted shadows, pink ¥ favicon; no dark mode. Check 200–400 px widths and no horizontal scroll in a real browser.
- Parsing correctness beats accepting more formats: never resolve a bare ¥ to JPY/CNY silently, never extract a number from unrelated text, reject ambiguous separators with a short reason.
- Rates: Frankfurter v2 `/v2/rates?base=EUR&quotes=USD,JPY,CNY,KRW&providers=ecb` returns `[{date, base, quote, rate}]`, CORS `*`. Never show fallback or example rates.
- Built asset paths must stay relative (`./`) so the site works under `/<repo>/` on Pages.
- `showcase/` is portfolio: after the first publish, changes go through a branch and PR.

## Verification notes

- Browser checks used scratch Playwright-core with cached Chromium against `dist/` served under `/currency-converter/`. Do not automate the installed Floorp app: launching it with a fresh profile triggers its updater against `/Applications/Floorp.app`. Check Floorp manually.
