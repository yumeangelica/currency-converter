import { currencies, details, isCurrency, inspect, parseAmount, formatAmount, decodeRates, convert, type Currency, type Snapshot } from './currency.ts';

const API = 'https://api.frankfurter.dev/v2/rates?base=EUR&quotes=USD,JPY,CNY,KRW&providers=ecb';
const CACHE = 'currency-converter:rates:v1';
const PREFS = 'currency-converter:preferences:v1';
const SIX_HOURS = 6 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const amount = get<HTMLInputElement>('amount');
const feedback = get('feedback');
const hint = get('hint');
const status = get('rate-status');
const refresh = get<HTMLButtonElement>('refresh');
const announcement = get('announcement');
const results = get('results');
const choices = get('currencies');
const copyIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
const checkIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
function read(key: string): unknown { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } }
function save(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage is optional. */ } }
function readSnapshot(): Snapshot | null {
  const saved = read(CACHE) as Partial<Snapshot> | null;
  if (!saved || typeof saved.fetchedAt !== 'number' || !Number.isFinite(saved.fetchedAt) || saved.fetchedAt > Date.now() || !saved.rates) return null;
  try { return decodeRates(currencies.filter(c => c !== 'EUR').map(quote => ({base:'EUR',quote,date:saved.date,rate:saved.rates?.[quote]})),saved.fetchedAt); } catch { return null; }
}
const prefs = read(PREFS) as {base?: unknown; amount?: unknown} | null;
let base: Currency = isCurrency(prefs?.base) ? prefs.base : 'JPY';
amount.value = typeof prefs?.amount === 'string' && prefs.amount.length <= 160 ? prefs.amount : '';
let snapshot = readSnapshot();
let loading = false;
let failed = false;
let notice = '';
const buttons = new Map<Currency, HTMLButtonElement>();
const cards = new Map<Currency, {card: HTMLElement; output: HTMLElement; copy: HTMLButtonElement; value: string; timer?: number}>();

for (const code of currencies) {
  const button = document.createElement('button');
  button.type = 'button'; button.textContent = code; button.title = details[code].name;
  button.setAttribute('aria-label',`${code} – ${details[code].name}`);
  button.addEventListener('click',() => select(code));
  choices.append(button); buttons.set(code,button);
  const card = document.createElement('article'); card.className = 'card result';
  const text = document.createElement('div');
  const head = document.createElement('div'); head.className = 'result-head';
  const label = document.createElement('span'); label.className = 'result-code'; label.textContent = code;
  const name = document.createElement('span'); name.textContent = details[code].name;
  head.append(label,name);
  const output = document.createElement('output'); output.className = 'result-value'; output.setAttribute('for','amount'); output.setAttribute('aria-live','off');
  text.append(head,output);
  const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'icon'; copy.innerHTML = copyIcon;
  copy.title = `Copy ${code} amount`; copy.setAttribute('aria-label',copy.title);
  card.append(text,copy); results.append(card);
  const entry = {card,output,copy,value:'',timer:undefined as number | undefined}; cards.set(code,entry);
  copy.addEventListener('click',async () => {
    if (!entry.value) return;
    try {
      await navigator.clipboard.writeText(entry.value);
      copy.innerHTML = checkIcon; copy.classList.add('copied'); announcement.textContent = `${code} amount copied`;
      window.clearTimeout(entry.timer); entry.timer = window.setTimeout(() => {copy.innerHTML = copyIcon; copy.classList.remove('copied');},1300);
    } catch { announcement.textContent = 'Clipboard unavailable. Select and copy the displayed amount.'; notice = announcement.textContent; render(); }
  });
}
function select(code: Currency) {
  if (code === base) return;
  const previous = parseAmount(amount.value,base);
  const info = inspect(amount.value);
  // Changing currency reuses the number, never the converted result or old currency symbol.
  if (previous.kind === 'ok') amount.value = String(previous.value);
  else if (!info.conflict && (info.detected === code || info.yen && ['JPY','CNY'].includes(code))) { /* Resolve pasted marker by selecting its currency. */ }
  else if (info.detected === base) amount.value = info.body;
  base = code; notice = ''; render(); amount.focus();
}
function render() {
  const parsed = parseAmount(amount.value,base);
  get('symbol').textContent = details[base].symbol;
  get('amount-label').textContent = details[base].name;
  hint.textContent = ['JPY','KRW'].includes(base) ? 'Type or paste: 25483 or 25,483' : 'Type or paste: 1234.56 or 1 234,56';
  amount.setAttribute('aria-invalid', String(parsed.kind === 'error'));
  feedback.textContent = parsed.kind === 'error' ? parsed.message : notice;
  if (parsed.kind === 'ok' && inspect(amount.value).yen && !inspect(amount.value).detected && !notice) feedback.textContent = `¥ can mean JPY or CNY. Using ${base}.`;
  feedback.hidden = !feedback.textContent;
  for (const [code,button] of buttons) button.setAttribute('aria-pressed',String(code === base));
  for (const [code,entry] of cards) {
    entry.card.hidden = code === base;
    const value = parsed.kind === 'ok' && snapshot && code !== base ? convert(parsed.value,base,code,snapshot.rates) : null;
    const formatted = value !== null && Number.isFinite(value) ? formatAmount(value,code) : null;
    entry.output.textContent = formatted === null ? '—' : code === 'EUR' ? `${formatted} €` : `${details[code].symbol}${formatted}`;
    entry.value = formatted === null || value === null ? '' : value.toFixed(details[code].digits);
    entry.copy.disabled = !entry.value;
  }
  save(PREFS,{base,amount:parsed.kind === 'ok' ? String(parsed.value) : ''});
}
function renderStatus() {
  refresh.disabled = loading;
  if (!snapshot) status.textContent = loading ? 'Loading exchange rates…' : 'Rates unavailable. Retry with refresh.';
  else {
    const old = Date.now() - Date.parse(snapshot.date) > 4 * DAY;
    status.textContent = `Rates: ${snapshot.date}${loading ? ' · Updating…' : failed ? ' · Saved rates (offline or error)' : old ? ' · Older rates' : ''}`;
  }
}
async function update(force = false) {
  if (loading || (!force && snapshot && Date.now() - snapshot.fetchedAt < SIX_HOURS)) { renderStatus(); return; }
  loading = true; failed = false; renderStatus();
  try {
    const response = await fetch(API,{signal:AbortSignal.timeout(10000),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    const next = decodeRates(await response.json());
    if (snapshot && next.date < snapshot.date) throw Error('Older rates received');
    snapshot = next; save(CACHE,snapshot);
  } catch { failed = true; }
  finally { loading = false; renderStatus(); render(); }
}
amount.addEventListener('input',() => { notice = ''; render(); });
amount.addEventListener('paste',event => {
  const pasted = event.clipboardData?.getData('text/plain');
  if (!pasted) return;
  const info = inspect(pasted);
  // A full marked price replaces the field; unmarked text keeps native selection behavior.
  if (!info.conflict && (info.detected || info.yen)) {
    event.preventDefault(); amount.value = pasted.trim(); notice = '';
    if (info.detected && info.detected !== base && parseAmount(pasted,info.detected).kind === 'ok') {
      base = info.detected; notice = `Detected ${base} from pasted price.`;
    } else if (info.yen && !info.detected && ['JPY','CNY'].includes(base)) notice = `¥ can mean JPY or CNY. Using ${base}.`;
    render();
  }
});
amount.addEventListener('blur',() => {
  const parsed = parseAmount(amount.value,base);
  if (parsed.kind === 'ok') { notice = feedback.textContent ?? ''; amount.value = formatAmount(parsed.value,base); render(); }
});
get('clear').addEventListener('click',() => { amount.value = ''; notice = ''; render(); amount.focus(); });
refresh.addEventListener('click',() => void update(true));
window.addEventListener('online',() => void update(failed));
document.addEventListener('visibilitychange',() => { if (!document.hidden) void update(); });
render(); renderStatus(); void update();
