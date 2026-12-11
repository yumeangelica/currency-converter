import { parseAmount, inspect, convert, decodeRates, formatAmount, plainAmount, currencies, type Currency } from '../src/currency.ts';

let count = 0;
const failures: string[] = [];
function assert(condition: boolean, message: string) { count++; if (!condition) failures.push(message); }

// [selected currency, input, expected value]
const valid: [Currency, string, number][] = [
  // Requested examples
  ['JPY', '25483', 25483], ['JPY', '25,483', 25483], ['JPY', '25 483', 25483], ['JPY', '¥25,483', 25483], ['JPY', '￥２５，４８３', 25483],
  ['JPY', '25,483円', 25483], ['JPY', '¥25,483 (税込)', 25483], ['KRW', '₩25,483', 25483], ['KRW', '25,483원', 25483],
  ['CNY', '人民币 25.48', 25.48], ['EUR', '1 234,56 €', 1234.56], ['EUR', '1.234,56 EUR', 1234.56], ['USD', 'US$1,234.56', 1234.56],
  // Separators and whitespace
  ['JPY', '税込 25,483円', 25483], ['JPY', '25.483', 25483], ['JPY', '1,234.00', 1234], ['KRW', '25 483', 25483], ['EUR', '1 234,56', 1234.56],
  ['EUR', '€1.234,56', 1234.56], ['EUR', '25,48', 25.48], ['EUR', '0', 0], ['EUR', ',5', 0.5], ['EUR', '.5', 0.5], ['USD', '1’234.56 USD', 1234.56],
  ['USD', "1'234.50", 1234.5], ['USD', '25,483', 25483], ['EUR', '1.234', 1234], ['EUR', '1.234.567,89', 1234567.89], ['USD', '1,234,567.89', 1234567.89],
  ['USD', '1 234 567.89', 1234567.89], ['JPY', '00', 0], ['USD', '999999999999', 999999999999], ['EUR', '12,– €', 12], ['EUR', '12,-', 12],
  // Copied web text: bidi marks, BOM, zero-width space, line breaks, ideographic space
  ['JPY', '‎¥25,483‏', 25483], ['JPY', '﻿25,483', 25483], ['JPY', '25​,483', 25483], ['JPY', '¥25,483\n(税込)', 25483], ['JPY', '¥　25,483', 25483],
  // Markers in several scripts
  ['JPY', '25483円', 25483], ['JPY', 'JPY ¥25,483', 25483], ['JPY', 'JP¥2,000', 2000], ['JPY', '100円 JPY', 100], ['JPY', '100日元', 100],
  ['CNY', '¥25.48 (含税)', 25.48], ['CNY', '¥25.48', 25.48], ['CNY', '25.48元', 25.48], ['CNY', 'RMB 1,234.56', 1234.56], ['CNY', 'CN¥25.48', 25.48], ['CNY', 'RMB¥25.48', 25.48], ['CNY', '1,000人民元', 1000],
  ['KRW', '1,000 KRW', 1000], ['KRW', '1,000 韩元', 1000], ['USD', 'US $1,234.56', 1234.56], ['USD', 'usd 5', 5], ['USD', '100美元', 100], ['USD', '＄19.99', 19.99], ['EUR', '100 欧元', 100],
  // Tax, shipping and footnote labels
  ['JPY', '¥25,483（税込）', 25483], ['JPY', '¥25,483 税込み', 25483], ['JPY', '1,000円+税', 1000], ['JPY', '【送料無料】¥3,980', 3980], ['CNY', '¥25.48 包邮', 25.48],
  ['KRW', '25,483원 (부가세 포함)', 25483], ['EUR', '€12.99*', 12.99], ['EUR', '12,99 € inkl. MwSt.', 12.99], ['EUR', '19,99 € TTC', 19.99], ['USD', '$5 plus tax', 5],
];
for (const [currency, raw, want] of valid) {
  const got = parseAmount(raw, currency);
  assert(got.kind === 'ok' && got.value === want, `${currency} ${JSON.stringify(raw)} → ${JSON.stringify(got)}`);
}

// [selected currency, input, expected message fragment]
const rejected: [Currency, string, string][] = [
  ['JPY', '25,48', 'no decimals'], ['JPY', '¥25.48', 'usually CNY'], ['JPY', '-500', 'positive'], ['JPY', '1,23,456', 'separators'], ['EUR', '1.2.3', 'separators'],
  ['USD', '0.500', 'separators'], ['EUR', '0,500', 'separators'], ['JPY', '012,345', 'separators'], ['USD', '1 2', 'separators'], ['EUR', '1,234,56', 'separators'],
  ['JPY', '¥1,000 ¥500', 'Several numbers'], ['EUR', 'from €10 to €20', 'Several numbers'], ['JPY', '¥1,000 (税込 ¥1,100)', 'Several numbers'],
  ['JPY', '1,000円（税込1,100円）', 'Several numbers'], ['JPY', '¥1,000〜¥2,000', 'Several numbers'], ['KRW', '1e3', 'Several numbers'],
  ['EUR', '¥2000', 'JPY or CNY'], ['USD', '€23', 'Marked as EUR'], ['CNY', 'JPY ¥300', 'Marked as JPY'], ['CNY', '韩元100', 'Marked as KRW'],
  ['USD', '12 USD EUR', 'Conflicting'], ['JPY', '100円 RMB', 'Conflicting'], ['USD', '₩100 $', 'Conflicting'],
  ['EUR', 'C$10', 'Unsupported'], ['USD', '10 HK$', 'Unsupported'], ['USD', '$10 HKD', 'Unsupported'], ['EUR', '£10', 'Unsupported'], ['USD', 'Price: $10', 'Unsupported'],
  ['EUR', '€', 'positive'], ['EUR', '...', 'positive'], ['JPY', '2.5万円', 'in digits'], ['KRW', '2만원', 'in digits'],
  ['JPY', '9999999999999', 'too large'], ['USD', '999999999999.99', 'too large'], ['EUR', 'x'.repeat(161), 'one price'],
];
for (const [currency, raw, fragment] of rejected) {
  const got = parseAmount(raw, currency);
  assert(got.kind === 'error' && got.message.includes(fragment), `Should reject ${currency} ${JSON.stringify(raw)} with "${fragment}" → ${JSON.stringify(got)}`);
}

// Half-typed input is pending (no error while typing); complete nonsense is not.
for (const [currency, raw] of [['JPY', '25.'], ['EUR', '12,'], ['JPY', '1,2'], ['USD', '1,234,5'], ['EUR', ','], ['KRW', '25,48'], ['EUR', '€'], ['USD', 'US$']] as [Currency, string][]) {
  const got = parseAmount(raw, currency);
  assert(got.kind === 'error' && got.pending === true, `Pending ${currency} ${raw} → ${JSON.stringify(got)}`);
}
for (const [currency, raw] of [['EUR', '1.2.3'], ['USD', '0.500'], ['JPY', '¥1 ¥2'], ['JPY', '25,4円']] as [Currency, string][]) {
  const got = parseAmount(raw, currency);
  assert(got.kind === 'error' && !got.pending, `Not pending ${currency} ${raw} → ${JSON.stringify(got)}`);
}

assert(parseAmount('', 'EUR').kind === 'empty' && parseAmount('  ', 'EUR').kind === 'empty', 'Empty input');
assert(inspect('¥100').yen && !inspect('¥100').detected, 'Bare ¥ stays ambiguous');
assert(inspect('25,483원').detected === 'KRW', 'Won detection');
assert(inspect('10 C$').detected === undefined && !inspect('10 C$').numeric, 'C$ is not USD');
assert(inspect('¥25,483 (税込)').labels.join() === '(税込)', 'Tax label reported');

// Display and copy formats round identically.
assert(formatAmount(25483, 'JPY') === '25,483' && plainAmount(25483.4, 'JPY') === '25483', 'JPY formats');
assert(formatAmount(1234.56, 'EUR').replace(/\s/g, ' ') === '1 234,56' && plainAmount(1234.555, 'EUR') === formatAmount(1234.555, 'USD').replace(/,/g, ''), 'EUR formats');
assert(plainAmount(1.005, 'USD') === formatAmount(1.005, 'USD') && plainAmount(1e12, 'USD') === '1000000000000.00', 'Copy matches display rounding');

const rows = [{ base: 'EUR', quote: 'USD', rate: 1.05, date: '2025-01-02' }, { base: 'EUR', quote: 'JPY', rate: 165, date: '2025-01-02' }, { base: 'EUR', quote: 'CNY', rate: 7.6, date: '2025-01-02' }, { base: 'EUR', quote: 'KRW', rate: 1500, date: '2025-01-02' }];
const { rates, date } = decodeRates(rows);
assert(date === '2025-01-02' && rates.EUR === 1, 'Decoded snapshot');
assert(Math.abs(convert(165, 'JPY', 'USD', rates) - 1.05) < 1e-12, 'Cross rate via EUR');
for (const from of currencies) for (const to of currencies) assert(Math.abs(convert(convert(123, from, to, rates), to, from, rates) - 123) < 1e-8, `${from}/${to} round trip`);
assert(decodeRates([...rows, { base: 'EUR', quote: 'GBP', rate: 0.8, date: '2025-01-02' }]).rates.USD === 1.05, 'Extra quotes ignored');
const bad: unknown[] = [null, {}, [], rows.slice(1), [...rows, rows[0]], rows.map(r => ({ ...r, rate: 0 })), rows.map(r => ({ ...r, rate: '1.05' })), rows.map(r => ({ ...r, rate: Infinity })),
  rows.map(r => ({ ...r, date: '2025-02-31' })), rows.map((r, i) => ({ ...r, date: i ? '2025-01-02' : '2025-01-03' })), rows.map(r => ({ ...r, date: '2999-01-01' }))];
for (const data of bad) { let rejected = false; try { decodeRates(data); } catch { rejected = true; } assert(rejected, `Invalid rates must be rejected: ${JSON.stringify(data)?.slice(0, 80)}`); }

if (failures.length) { console.error(failures.join('\n')); throw Error(`${failures.length} of ${count} checks failed`); }
console.log(`${count} checks passed`);
