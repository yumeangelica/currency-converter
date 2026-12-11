import { parseAmount, inspect, convert, decodeRates, currencies, type Currency } from '../src/currency.ts';
let count = 0;
function assert(condition: boolean, message: string) { if (!condition) throw Error(message); count++; }
const valid: [Currency,string,number][] = [
 ['JPY','¥25,483 (税込)',25483],['JPY','税込 25,483円',25483],['CNY','¥25.48 (含税)',25.48],['JPY','25483',25483],['JPY','25,483',25483],['JPY','25 483',25483],['JPY','￥２５，４８３',25483],['JPY','25483円',25483],['JPY','JPY ¥25,483',25483],['JPY','25.483',25483],['JPY','1,234.00',1234],
 ['KRW','₩25,483',25483],['KRW','25,483원',25483],['KRW','25\u202f483',25483],['CNY','人民币 25.48',25.48],['CNY','¥25.48',25.48],['CNY','25.48元',25.48],['CNY','RMB 1,234.56',1234.56],
 ['EUR','1 234,56 €',1234.56],['EUR','€1.234,56',1234.56],['EUR','25,48',25.48],['EUR','0',0],['EUR',',5',0.5],['USD','US$1,234.56',1234.56],['USD','1’234.56 USD',1234.56],['USD','25,483',25483]
];
for (const [currency,raw,want] of valid) {const got = parseAmount(raw,currency); assert(got.kind === 'ok' && got.value === want,`${currency} ${raw}: ${JSON.stringify(got)}`);}
for (const [code,raw] of [['JPY','25,48'],['JPY','-500'],['JPY','1,23,456'],['JPY','¥1,000 ¥500'],['EUR','¥2000'],['USD','€23'],['CNY','JPY ¥300'],['EUR','1.2.3'],['USD','12 USD EUR'],['EUR','from €10 to €20'],['KRW','1e3'],['USD','1 2'],['JPY','9999999999999']] as [Currency,string][]) assert(parseAmount(raw,code).kind === 'error',`Should reject ${raw}`);
assert(parseAmount('', 'EUR').kind === 'empty','Empty');
assert(inspect('¥100').yen && !inspect('¥100').detected,'Ambiguous yen');
assert(inspect('25,483원').detected === 'KRW','Won detection');
const rows = [{base:'EUR',quote:'USD',rate:1.05,date:'2025-01-02'},{base:'EUR',quote:'JPY',rate:165,date:'2025-01-02'},{base:'EUR',quote:'CNY',rate:7.6,date:'2025-01-02'},{base:'EUR',quote:'KRW',rate:1500,date:'2025-01-02'}];
const {rates} = decodeRates(rows);
for (const from of currencies) for (const to of currencies) assert(Math.abs(convert(convert(123,from,to,rates),to,from,rates)-123)<1e-8,`${from}/${to} round trip`);
for (const bad of [[],rows.slice(1),[...rows,rows[0]],rows.map(r=>({...r,rate:0})),rows.map(r=>({...r,date:'2025-02-31'})),rows.map((r,i)=>({...r,date:i?'2025-01-02':'2025-01-03'}))]) {let rejected=false;try{decodeRates(bad)}catch{rejected=true}assert(rejected,'Invalid rates must be rejected');}
console.log(`${count} checks passed`);
