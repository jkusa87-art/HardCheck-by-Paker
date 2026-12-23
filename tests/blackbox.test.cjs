'use strict';
const assert = require('node:assert'), { analyzeLog } = require('../web/blackbox.js');
const rows = (o, n = 40) => Array.from({ length: n }, (_, i) => ({ t: i * 2, cpu: 10, ram: 40, gpus: [{ tempC: 50 }], disks: [], volts: [], ...(typeof o === 'function' ? o(i) : o) })), has = (l, re) => l.find(x => re.test(x.title));
assert.ok(has(analyzeLog(rows({ cpuT: 98, exact: true })), /Procesor miał/)); assert.ok(!has(analyzeLog(rows({ cpuT: 91, exact: true })), /Procesor miał/));
assert.strictEqual(has(analyzeLog(rows({ cpu: 96 })), /dużym obciążeniem/).area, 'power');
assert.ok(has(analyzeLog(rows({})), /ani gorący/)); assert.deepStrictEqual(analyzeLog([]), []);
assert.ok(has(analyzeLog(rows(i => ({ volts: [{ n: '+12V', v: i > 35 ? 10.9 : 12.1 }] }))), /12 V/)); assert.ok(has(analyzeLog(rows(i => ({ ac: i < 39 }))), /ładowarki/));
assert.ok(has(analyzeLog(rows({ gpus: [{ tempC: 93 }], cpu: 90 })), /Karta graficzna/)); assert.ok(!has(analyzeLog(rows({ gpus: [{ tempC: 93 }], cpu: 90 })), /obciążeniem/));
console.log('PASS: ocena zapisu przed awarią');
