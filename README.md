# Currency converter

A small, sidebar-first currency converter for Floorp's web sidebar and other browsers, built for copying prices from Japanese, Chinese, Korean, European and American shops. Vanilla TypeScript, HTML and CSS; Bun for development, tests and builds; no runtime dependencies, API keys, analytics or external fonts. Light-only soft lavender-lilac palette (Palette B) with a pink ¥ favicon.

## Run locally

Requires Bun 1.4.5 (pinned in `package.json` → `packageManager`).

```sh
bun install
bun run dev      # http://localhost:4317/ with hot reload
```

Validate and build:

```sh
bun run check    # TypeScript, src and tests
bun run test     # parser, formatting and rate-decoding regression tests
bun run build    # static site in dist/
```

`dist/` uses relative asset paths, so it works at a domain root and under a repository subpath. Preview it with any static server, e.g. `bunx serve dist`.

## Deploy to GitHub Pages

1. Push this folder to a GitHub repository, including `.github/` and `bun.lock`.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push to `main` or run **Deploy Pages** from the Actions tab. The workflow installs with `--frozen-lockfile`, runs `check`, `test` and `build`, and publishes `dist/`.
4. The site is served at `https://<user>.github.io/<repository>/`.

### Floorp sidebar

Open Floorp's Panel Sidebar, choose **+** (add panel), and enter the Pages URL as a web panel. The layout is designed for 200–400 px widths.

## Input behavior

- Select EUR, USD, JPY, CNY or KRW as the source; the other four update while you type.
- Accepted: plain numbers, correctly grouped thousands (`,` `.` space, non-breaking/thin space, `'`), decimal comma or point, full-width characters (`￥２５，４８３`), and invisible characters from copied web text.
- Examples: `25483`, `25,483`, `25 483`, `¥25,483`, `25,483円`, `¥25,483 (税込)`, `₩25,483`, `25,483원`, `人民币 25.48`, `CN¥25.48`, `1 234,56 €`, `1.234,56 EUR`, `12,– €`, `US$1,234.56`, `US $19.99`.
- **Separators.** A single separator followed by exactly three digits is a thousands separator; one or two trailing digits are decimals. Mixed formats must be consistent (`1.234,56` or `1,234.56`). JPY and KRW have no decimals. Ambiguous or malformed input (`0,500`, `1,23,456`, `1.2.3`) is rejected with a short reason.
- **Currency markers.** Explicit markers (`€`, `EUR`, `US$`, `円`, `JP¥`, `CN¥`, `RMB`, `元`, `人民币`, `₩`, `원`, `美元`, `欧元`, `韩元`, …) switch the source currency on paste. A bare `¥` is never guessed: it uses the selected JPY or CNY with a visible note, or asks you to choose. A bare `$` means USD; `HK$`, `C$`, `NT$` and similar are rejected as unsupported, as are `£` and other currencies.
- **Labels.** Common tax, shipping and footnote labels around a single price (`税込`, `+税`, `送料無料`, `含税`, `包邮`, `부가세 포함`, `incl. VAT`, `inkl. MwSt.`, `TTC`, `*`) are ignored with a visible note. No tax is calculated.
- **Rejected.** Multiple numbers (`¥1,000 (税込 ¥1,100)`, price ranges), conflicting markers, negative numbers, `万`/`만` units, unrelated text and amounts above 999,999,999,999.
- Half-typed input (`25.`, `1,2` in JPY) is not flagged while typing; the reason appears when you leave the field. The field is formatted on blur, never while typing.
- Copy buttons copy an ungrouped number with a decimal point (e.g. `1234.56`, `25483`), rounded exactly like the displayed value. If the browser blocks clipboard access, the amount is selected for manual copying.
- The selected currency and last valid amount are stored in `localStorage`; invalid text never replaces it. Everything works without storage.

## Rates, privacy and limitations

[Frankfurter](https://frankfurter.dev/) v2 supplies European Central Bank reference rates (`/v2/rates?base=EUR&quotes=USD,JPY,CNY,KRW&providers=ecb`). One request fetches the four EUR-based rates; cross rates are computed locally. ECB rates are published once per working day, so they are indicative, not a card issuer's live rate, and exclude fees. The footer shows the rate date.

Rates are cached in `localStorage` and refreshed after six hours, on the refresh button, when the page becomes visible again, and when the browser comes back online. A failed refresh keeps the saved rates and says so; rates older than four days are marked. With no saved rates and no connection, results show `—`: no fallback or example rates are ever shown. Opening the page itself offline depends on the browser's HTTP cache; there is no service worker.

The amount never leaves the browser; the only network request is the rate fetch (no credentials, no referrer). No dark mode, because Palette B has no defined dark counterpart.
