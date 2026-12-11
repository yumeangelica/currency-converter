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
const markers: Record<string, Currency | 'yen'> = {
  EUR:'EUR', '€':'EUR', USD:'USD', 'US$':'USD', '$':'USD', JPY:'JPY', '円':'JPY', '日元':'JPY', CNY:'CNY', RMB:'CNY', '人民币':'CNY', '人民幣':'CNY', '元':'CNY', '圆':'CNY', '圓':'CNY', KRW:'KRW', '₩':'KRW', '원':'KRW', '¥':'yen',
};
const marker = /^(?:US\$|EUR|USD|JPY|CNY|RMB|KRW|人民币|人民幣|日元|€|\$|¥|₩|円|元|圆|圓|원)|(?:US\$|EUR|USD|JPY|CNY|RMB|KRW|人民币|人民幣|日元|€|\$|¥|₩|円|元|圆|圓|원)$/iu;
export function inspect(raw: string) {
  let body = raw.normalize('NFKC').trim();
  // Recognize a single shop price with a tax label; never calculate or infer tax.
  body = body.replace(/^(?:\(?(?:税込|税抜|税別|含税|未税)\)?)\s*|\s*(?:\(?(?:税込|税抜|税別|含税|未税)\)?)$/gu, '').trim();
  const found = new Set<Currency | 'yen'>();
  for (;;) {
    const match = body.match(marker);
    if (!match) break;
    found.add(markers[match[0].toUpperCase()]);
    body = (match.index === 0 ? body.slice(match[0].length) : body.slice(0, match.index)).trim();
  }
  const explicit = [...found].filter((c): c is Currency => c !== 'yen');
  const yen = found.has('yen');
  const conflict = explicit.length > 1 || (yen && explicit.length === 1 && !['JPY','CNY'].includes(explicit[0]));
  return { body, detected: explicit[0], yen, conflict };
}
export type Parsed = { kind: 'empty' } | { kind: 'error'; message: string } | { kind: 'ok'; value: number };
const invalid = (message: string): Parsed => ({kind:'error',message});
export function parseAmount(raw: string, currency: Currency): Parsed {
  if (!raw.trim()) return {kind:'empty'};
  if (raw.length > 160) return invalid('Paste one price, not a full product description.');
  const {body, detected, yen, conflict} = inspect(raw);
  if (conflict) return invalid('Conflicting currency symbols. Enter one price.');
  if (detected && detected !== currency) return invalid(`This price is marked ${detected}. Select ${detected} or remove the currency marker.`);
  if (yen && !['JPY','CNY'].includes(currency)) return invalid('¥ can mean JPY or CNY. Select the correct currency.');
  const s = body.replace(/[\u2019\u02bc]/g,"'");
  if (!/^[\d.,' ]+$/.test(s) || !/\d/.test(s)) return invalid('Enter one positive price, e.g. 25,483 or 25.48.');
  // Match a plain integer or consistent groups of three. Never strip arbitrary punctuation.
  const integer = (part: string): string | null => {
    if (/^\d+$/.test(part)) return part;
    if (/^\d{1,3}([.,' ])\d{3}(?:\1\d{3})*$/.test(part)) return part.replace(/[.,' ]/g,'');
    return null;
  };
  const whole = integer(s);
  let normalized = whole;
  if (normalized === null) {
    const decimalAt = Math.max(s.lastIndexOf('.'),s.lastIndexOf(','));
    if (decimalAt >= 0) {
      const separator = s[decimalAt];
      const before = s.slice(0,decimalAt);
      const after = s.slice(decimalAt+1);
      const lhs = before === '' ? '0' : integer(before);
      if (lhs !== null && !before.includes(separator) && /^\d{1,2}$/.test(after)) {
        if (details[currency].digits === 0 && !/^0+$/.test(after)) return invalid(`${currency} uses whole units. Check the separators.`);
        normalized = `${lhs}.${after}`;
      }
    }
  }
  if (normalized === null) return invalid('Check the separators or paste a single price.');
  const value = Number(normalized);
  if (!Number.isFinite(value) || value > 999_999_999_999) return invalid('Amount is too large.');
  return {kind:'ok',value};
}
export function formatAmount(value: number, currency: Currency): string {
  const {locale,digits} = details[currency];
  return new Intl.NumberFormat(locale,{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value);
}
export type Rates = Record<Currency,number>;
export type Snapshot = {rates: Rates; date: string; fetchedAt: number};
export function decodeRates(data: unknown, fetchedAt = Date.now()): Snapshot {
  if (!Array.isArray(data)) throw Error('Invalid rate response');
  const rates: Partial<Rates> = {EUR:1};
  const dates: string[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    if (!row || row.base !== 'EUR' || !isCurrency(row.quote) || row.quote === 'EUR') continue;
    if (typeof row.rate !== 'number' || !Number.isFinite(row.rate) || row.rate <= 0 || typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !Number.isFinite(Date.parse(row.date)) || new Date(row.date).toISOString().slice(0,10) !== row.date || Date.parse(row.date) > fetchedAt) throw Error('Invalid rate');
    if (rates[row.quote] !== undefined) throw Error('Duplicate rate');
    rates[row.quote] = row.rate; dates.push(row.date);
  }
  if (!currencies.every(c => rates[c] !== undefined) || dates.length !== 4 || new Set(dates).size !== 1) throw Error('Incomplete or inconsistent rates');
  return {rates:rates as Rates,date:dates[0],fetchedAt};
}
export const convert = (value: number, from: Currency, to: Currency, rates: Rates) => value / rates[from] * rates[to];
