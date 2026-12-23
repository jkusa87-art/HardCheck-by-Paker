'use strict';
const assert = require('node:assert'), { analyzeEvents, codeOf, BUG, AREA, HELP } = require('../web/events.js');
const now = 1_790_000_000, D = 86400, has = (r, re) => r.findings.find(f => re.test(f.title));
assert.strictEqual(codeOf('0x00000116 (0xffff, 0x0)'), 0x116); assert.strictEqual(codeOf('278'), 0x116); assert.strictEqual(codeOf(''), 0);
for (const [n, a] of Object.values(BUG)) assert.ok(n && AREA[a] && HELP[a]);
const base = { now, days: 90, dumps: [], bugchecks: [], power: [], signals: [], apps: [], live: [] };
assert.strictEqual(analyzeEvents(base).verdict, 'ok'); assert.deepStrictEqual(analyzeEvents({}).findings, []);
{ // jedna awaria zapisana w trzech miejscach to nadal jedna awaria
  const t = now - 5 * D, r = analyzeEvents({ ...base, bugchecks: [{ t: t + 60, code: '0x00000116 (0x1)' }], power: [{ t: t + 20, code: '278' }, { t: now - 9 * D, code: '0', button: '0' }], dumps: [{ t, code: 0x116, driver: 'nvlddmkm.sys', stack: [] }, { t: now - 200 * D, code: 0x1A }] });
  assert.strictEqual(r.blue.length, 1); assert.strictEqual(r.blue[0].driver, 'nvlddmkm.sys'); assert.strictEqual(r.sudden.length, 1); assert.strictEqual(r.verdict, 'bad');
  assert.strictEqual(has(r, /wskazywany sterownik/).area, 'gpu'); assert.strictEqual(has(r, /^Niebieskie ekrany/).area, 'gpu');
}
{ const r = analyzeEvents({ ...base, bugchecks: [0x1A, 0x50, 0xD1, 0x3B].map((c, i) => ({ t: now - i * D * 3, code: '0x' + c.toString(16) })) }); assert.strictEqual(has(r, /innym kodem/).area, 'ram'); }
{ const r = analyzeEvents({ ...base, power: [1, 2, 3, 4].map(i => ({ t: now - i * D, code: '0', button: i === 1 ? '133000000000' : '0' })) }); assert.strictEqual(has(r, /^Nagłe/).level, 'bad'); assert.ok(has(r, /przytrzymaniem/)); assert.strictEqual(r.blue.length, 0); }
const s = (p, i, n) => ({ p, i, n, times: Array(n).fill(now - D), m: 'x' });
{ const r = analyzeEvents({ ...base, signals: [s('Microsoft-Windows-WHEA-Logger', 18, 1), s('disk', 7, 3), s('stornvme', 129, 9), s('Ntfs', 55, 1), s('Display', 4101, 2), s('EventLog', 104, 1), s('Microsoft-Windows-Kernel-Processor-Power', 37, 4)] });
  for (const re of [/WHEA/, /uszkodzone sektory/, /gubił połączenie/, /system plików/, /karty graficznej/, /wyczyścił/, /spowalniała/]) assert.ok(has(r, re), String(re)); assert.ok(r.marks.length === 1 + 3 + 9 + 2); }
{ // co doszło przed pierwszą awarią
  const t = now - 20 * D, c = (dt, k, n, day) => ({ t: t + dt * D, k, n, day }), r = analyzeEvents({ ...base, oldest: now - 60 * D, bugchecks: [{ t, code: '0xD1' }, { t: now - D, code: '0xD1' }], changes: [c(-1, 'driver', 'a.inf'), c(-2, 'driver', 'a.inf'), c(0.3, 'program', 'P', true), c(0.3, 'update', 'KB'), c(-15, 'program', 'stary'), c(5, 'driver', 'nowy')] });
  assert.deepStrictEqual(r.before.items.map(x => x.n), ['P', 'a.inf']); assert.strictEqual(r.before.t, t); assert.strictEqual(r.before.quiet, 40); assert.strictEqual(analyzeEvents(base).before, null); }
console.log('PASS: analiza zdarzeń');
