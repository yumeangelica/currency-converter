export const currencies = ['EUR', 'USD', 'JPY', 'CNY', 'KRW'] as const;
export type Currency = typeof currencies[number];
export const details = {
  EUR: { name: 'Euro', symbol: '€', locale: 'fi-FI', digits: 2 },
  USD: { name: 'US Dollar', symbol: '$', locale: 'en-US', digits: 2 },
  JPY: { name: 'Japanese Yen', symbol: '¥', locale: 'ja-JP', digits: 0 },
  CNY: { name: 'Chinese Yuan', symbol: '¥', locale: 'zh-CN', digits: 2 },
  KRW: { name: 'South Korean Won', symbol: '₩', locale: 'ko-KR', digits: 0 },
} as const;
export const isCurrency = (value: unknown): value is Currency => currencies.includes(value as Currency);
const MAX = 999_999_999_999;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Unambiguous currency markers (keys in upper case). A bare ¥ is JPY or CNY and is never resolved here.
const markers: Record<string, Currency | 'yen'> = {
  EUR: 'EUR', '€': 'EUR', '欧元': 'EUR', '歐元': 'EUR', 'ユーロ': 'EUR', '유로': 'EUR',
  USD: 'USD', US$: 'USD', 'US $': 'USD', $: 'USD', '美元': 'USD', '美金': 'USD',
  JPY: 'JPY', 'JP¥': 'JPY', '円': 'JPY', '日元': 'JPY', '日圓': 'JPY', '日幣': 'JPY', '엔': 'JPY',
  CNY: 'CNY', 'CN¥': 'CNY', RMB: 'CNY', '人民币': 'CNY', '人民幣': 'CNY', '人民元': 'CNY', '元': 'CNY', '圆': 'CNY', '위안': 'CNY',
  KRW: 'KRW', '₩': 'KRW', '원': 'KRW', '韩元': 'KRW', '韓元': 'KRW', 'ウォン': 'KRW',
  '¥': 'yen',
};
// Longest first so 美元 or 人民元 is never read as 元. $ and ¥ after a letter (HK$, NT$, C$) are other currencies.
const markerSource = Object.keys(markers).sort((a, b) => b.length - a.length)
  .map(key => (key === '$' || key === '¥' ? '(?<![A-Z])' : '') + escape(key)).join('|');
const marker = new RegExp(`^(?:${markerSource})|(?:${markerSource})$`, 'iu');

// Tax, shipping and footnote labels that may surround a single shop price. They are ignored, never calculated.
const labelWords = [
  '税込', '税込み', '税抜', '税抜き', '税別', '内税', '外税', '+税', '送料無料', '送料込', '送料込み',
  '含税', '不含税', '未税', '含稅', '未稅', '包邮', '包郵', '免运费',
  '부가세 포함', '부가세 별도', 'VAT 포함', 'VAT 별도', '무료배송',
  'incl. VAT', 'inc. VAT', 'excl. VAT', 'ex. VAT', 'incl. tax', 'excl. tax', 'tax incl.', 'tax included', 'plus tax', '+ tax', '+ VAT',
  'free shipping', 'inkl. MwSt.', 'zzgl. MwSt.', 'TTC', 'HT',
].sort((a, b) => b.length - a.length).map(word => escape(word).replace(/\\\./g, '\\.?').replace(/ /g, '\\s?')).join('|');
const labelSource = `(?:[(\\[【]\\s*)?(?:${labelWords})(?:\\s*[)\\]】])?|\\*+`;
const label = new RegExp(`^(?:${labelSource})|(?:${labelSource})$`, 'iu');

const cut = (s: string, m: RegExpMatchArray) => (m.index === 0 ? s.slice(m[0].length) : s.slice(0, m.index)).trim();

export function inspect(raw: string) {
  // NFKC folds full-width digits, ￥, ，, NBSP and thin spaces; format characters (bidi marks, BOM, ZWSP) are dropped.
  let body = raw.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\s+/gu, ' ').replace(/[\u2019\u02bc]/g, "'").trim();
  const found = new Set<Currency | 'yen'>();
  const labels: string[] = [];
  for (;;) {
    const l = body.match(label);
    if (l) { labels.push(l[0].trim()); body = cut(body, l); continue; }
    const m = body.match(marker);
    if (m) { found.add(markers[m[0].toUpperCase()]); body = cut(body, m); continue; }
    break;
  }
  const explicit = [...found].filter((c): c is Currency => c !== 'yen');
  const yen = found.has('yen');
  const conflict = explicit.length > 1 || (yen && explicit.length === 1 && explicit[0] !== 'JPY' && explicit[0] !== 'CNY');
  const numeric = /^[\d.,' ]*\d[\d.,' ]*(?:[.,][-–—]{1,2})?$/u.test(body);
  return { body, detected: explicit.length === 1 ? explicit[0] : undefined, yen, conflict, labels, numeric };
}

export type Parsed =
  | { kind: 'empty' }
  | { kind: 'error'; message: string; pending?: boolean }
  | { kind: 'ok'; value: number; labels: string[] };
const invalid = (message: string): Parsed => ({ kind: 'error', message });

// A plain integer, or groups of exactly three after a 1–3 digit lead that does not start with 0.
const integer = (part: string): string | null => {
  if (/^\d+$/.test(part)) return part;
  if (/^[1-9]\d{0,2}([.,' ])\d{3}(?:\1\d{3})*$/.test(part)) return part.replace(/\D/g, '');
  return null;
};
function readNumber(s: string, digits: number): { value: number } | { error: 'separators' | 'whole' } {
  const whole = integer(s);
  if (whole !== null) return { value: Number(whole) };
  const at = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (at < 0) return { error: 'separators' };
  const before = s.slice(0, at), after = s.slice(at + 1);
  const lhs = before === '' ? '0' : integer(before);
  // The last separator is a decimal mark only with one or two digits after it and no earlier use as a group mark.
  if (lhs === null || before.includes(s[at]) || !/^\d{1,2}$/.test(after)) return { error: 'separators' };
  if (digits === 0 && /[1-9]/.test(after)) return { error: 'whole' };
  return { value: Number(`${lhs}.${after}`) };
}

export function parseAmount(raw: string, currency: Currency): Parsed {
  const parsed = parse(raw, currency);
  // Pending: more typed digits can still make it valid (25. → 25.5, 1,2 → 1,234, € → €5), so the UI waits before complaining.
  if (parsed.kind === 'error' && ['0', '00', '000'].some(tail => parse(raw + tail, currency).kind === 'ok')) parsed.pending = true;
  return parsed;
}
function parse(raw: string, currency: Currency): Parsed {
  if (!raw.trim()) return { kind: 'empty' };
  if (raw.length > 160) return invalid('Paste one price, not a full product description.');
  const { body, detected, yen, conflict, labels } = inspect(raw);
  if (conflict) return invalid('Conflicting currency markers. Paste one price.');
  const text = /\p{L}|\p{Sc}/u.test(body);
  if (!/\d/.test(body)) return invalid(text ? 'Unsupported currency. Use EUR, USD, JPY, CNY or KRW.' : 'Enter a positive number, e.g. 25,483 or 25.48.');
  if ((body.match(/\d[\d.,' ]*/g) ?? []).length > 1) return invalid('Several numbers found. Paste one price.');
  if (/[万萬億亿兆만억천千]/u.test(body)) return invalid('Write the amount in digits, e.g. 25000 instead of 2.5万.');
  if (text) return invalid('Unsupported currency or extra text. Use EUR, USD, JPY, CNY or KRW.');
  const s = body.replace(/(\d)[.,][-–—]{1,2}$/u, '$1'); // 12,– means 12.00
  if (!/^[\d.,' ]+$/.test(s)) return invalid('Enter a positive number, e.g. 25,483 or 25.48.');
  if (detected && detected !== currency) return invalid(`Marked as ${detected}. Select ${detected} or remove the marker.`);
  if (yen && currency !== 'JPY' && currency !== 'CNY') return invalid('¥ can mean JPY or CNY. Select one.');
  const n = readNumber(s, details[currency].digits);
  if ('error' in n) return invalid(n.error === 'separators' ? 'Check the separators, e.g. 25,483 or 1.234,56.'
    : yen && currency === 'JPY' ? 'JPY has no decimals. ¥ with decimals is usually CNY.' : `${currency} has no decimals. Check the separators.`);
  if (n.value > MAX) return invalid('Amount is too large.');
  return { kind: 'ok', value: n.value, labels };
}

const formatters = new Map<string, Intl.NumberFormat>();
const formatter = (locale: string, digits: number, grouping: boolean) => {
  const key = `${locale}|${digits}|${grouping}`;
  let f = formatters.get(key);
  if (!f) formatters.set(key, f = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: grouping }));
  return f;
};
/** Display format in the currency's own convention, e.g. 1 234,56 or 25,483. */
export const formatAmount = (value: number, currency: Currency) => formatter(details[currency].locale, details[currency].digits, true).format(value);
/** Copy/storage format: ungrouped with a decimal point, rounded exactly like the display, e.g. 1234.56. */
export const plainAmount = (value: number, currency: Currency) => formatter('en-US', details[currency].digits, false).format(value);

export type Rates = Record<Currency, number>;
export type Snapshot = { rates: Rates; date: string; fetchedAt: number };
export function decodeRates(data: unknown, fetchedAt = Date.now()): Snapshot {
  if (!Array.isArray(data)) throw Error('Invalid rate response');
  const rates: Partial<Rates> = { EUR: 1 };
  const dates: string[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    if (row.base !== 'EUR' || !isCurrency(row.quote) || row.quote === 'EUR') continue;
    if (typeof row.rate !== 'number' || !Number.isFinite(row.rate) || row.rate <= 0 || typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number.isFinite(Date.parse(row.date)) || new Date(row.date).toISOString().slice(0, 10) !== row.date || Date.parse(row.date) > fetchedAt) throw Error('Invalid rate');
    if (rates[row.quote] !== undefined) throw Error('Duplicate rate');
    rates[row.quote] = row.rate; dates.push(row.date);
  }
  if (!currencies.every(c => rates[c] !== undefined) || dates.length !== 4 || new Set(dates).size !== 1) throw Error('Incomplete or inconsistent rates');
  return { rates: rates as Rates, date: dates[0], fetchedAt };
}
export const convert = (value: number, from: Currency, to: Currency, rates: Rates) => value / rates[from] * rates[to];
