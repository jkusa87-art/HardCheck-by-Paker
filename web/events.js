'use strict';
/* Zdarzenia Windows i niebieskie ekrany: zbiera ślady z dziennika i podpowiada, co sprawdzić. Dane daje komenda „events” (Rust). */

const BUG = { // kod: [nazwa, prawdopodobny obszar]
  0x01: ['APC_INDEX_MISMATCH', 'driver'], 0x0A: ['IRQL_NOT_LESS_OR_EQUAL', 'driver'], 0x12: ['TRAP_CAUSE_UNKNOWN', 'ram'], 0x18: ['REFERENCE_BY_POINTER', 'driver'], 0x19: ['BAD_POOL_HEADER', 'ram'], 0x1A: ['MEMORY_MANAGEMENT', 'ram'],
  0x1E: ['KMODE_EXCEPTION_NOT_HANDLED', 'driver'], 0x24: ['NTFS_FILE_SYSTEM', 'disk'], 0x3B: ['SYSTEM_SERVICE_EXCEPTION', 'driver'], 0x4E: ['PFN_LIST_CORRUPT', 'ram'], 0x50: ['PAGE_FAULT_IN_NONPAGED_AREA', 'ram'],
  0x74: ['BAD_SYSTEM_CONFIG_INFO', 'system'], 0x77: ['KERNEL_STACK_INPAGE_ERROR', 'disk'], 0x7A: ['KERNEL_DATA_INPAGE_ERROR', 'disk'], 0x7B: ['INACCESSIBLE_BOOT_DEVICE', 'disk'], 0x7E: ['SYSTEM_THREAD_EXCEPTION_NOT_HANDLED', 'driver'], 0x7F: ['UNEXPECTED_KERNEL_MODE_TRAP', 'ram'],
  0x9C: ['MACHINE_CHECK_EXCEPTION', 'cpu'], 0x9F: ['DRIVER_POWER_STATE_FAILURE', 'driver'], 0xA0: ['INTERNAL_POWER_ERROR', 'driver'], 0xBE: ['ATTEMPTED_WRITE_TO_READONLY_MEMORY', 'driver'], 0xC2: ['BAD_POOL_CALLER', 'driver'], 0xC4: ['DRIVER_VERIFIER_DETECTED_VIOLATION', 'driver'], 0xC5: ['DRIVER_CORRUPTED_EXPOOL', 'driver'],
  0xD1: ['DRIVER_IRQL_NOT_LESS_OR_EQUAL', 'driver'], 0xDA: ['SYSTEM_PTE_MISUSE', 'driver'], 0xDE: ['POOL_CORRUPTION_IN_FILE_AREA', 'ram'], 0xE2: ['MANUALLY_INITIATED_CRASH', 'driver'], 0xEA: ['THREAD_STUCK_IN_DEVICE_DRIVER', 'gpu'], 0xEF: ['CRITICAL_PROCESS_DIED', 'system'], 0xF4: ['CRITICAL_OBJECT_TERMINATION', 'disk'], 0xF7: ['DRIVER_OVERRAN_STACK_BUFFER', 'driver'], 0xFC: ['ATTEMPTED_EXECUTE_OF_NOEXECUTE_MEMORY', 'driver'],
  0x101: ['CLOCK_WATCHDOG_TIMEOUT', 'cpu'], 0x109: ['CRITICAL_STRUCTURE_CORRUPTION', 'ram'], 0x10D: ['WDF_VIOLATION', 'driver'], 0x10E: ['VIDEO_MEMORY_MANAGEMENT_INTERNAL', 'gpu'], 0x113: ['VIDEO_DXGKRNL_FATAL_ERROR', 'gpu'], 0x116: ['VIDEO_TDR_FAILURE', 'gpu'], 0x117: ['VIDEO_TDR_TIMEOUT_DETECTED', 'gpu'], 0x119: ['VIDEO_SCHEDULER_INTERNAL_ERROR', 'gpu'], 0x124: ['WHEA_UNCORRECTABLE_ERROR', 'cpu'],
  0x133: ['DPC_WATCHDOG_VIOLATION', 'driver'], 0x139: ['KERNEL_SECURITY_CHECK_FAILURE', 'driver'], 0x13A: ['KERNEL_MODE_HEAP_CORRUPTION', 'driver'], 0x141: ['VIDEO_ENGINE_TIMEOUT_DETECTED', 'gpu'], 0x144: ['BUGCODE_USB3_DRIVER', 'driver'], 0x154: ['UNEXPECTED_STORE_EXCEPTION', 'disk'], 0x15E: ['BUGCODE_NDIS_DRIVER_LIVE_DUMP', 'driver'], 0x1A8: ['ATTEMPTED_SWITCH_FROM_DPC', 'driver'], 0x1CA: ['SYNTHETIC_WATCHDOG_TIMEOUT', 'cpu'], 0xC000021A: ['WINLOGON_FATAL_ERROR', 'system'], 0xC0000221: ['STATUS_IMAGE_CHECKSUM_MISMATCH', 'system'],
};
const AREA = { ram: 'Pamięć RAM', gpu: 'Karta graficzna', disk: 'Dysk', driver: 'Sterownik lub program', cpu: 'Procesor, płyta lub zasilanie', power: 'Zasilanie lub przegrzanie', system: 'Pliki Windows' };
const HELP = {
  ram: 'Zrób pełny test MemTest86, wyłącz XMP/EXPO w BIOS-ie i sprawdź każdy moduł RAM osobno.',
  gpu: 'Wgraj sterownik karty graficznej od nowa, sprawdź jej temperaturę i zasilanie.',
  disk: 'Najpierw zrób kopię danych. Potem sprawdź SMART, kabel i gniazdo dysku.',
  driver: 'Zaktualizuj albo cofnij podejrzany sterownik i odinstaluj programy dodane przed pierwszą awarią.',
  cpu: 'Wyłącz podkręcanie, zaktualizuj BIOS, sprawdź temperatury i zasilacz. Gdy błąd wraca, podejrzany jest procesor lub płyta.',
  power: 'Sprawdź zasilacz, kable, listwę i temperatury. Zgaśnięcie bez niebieskiego ekranu to zwykle zasilanie albo przegrzanie.',
  system: 'Uruchom „sfc /scannow” i DISM, zaktualizuj Windows i sprawdź dysk.',
};
const hexCode = n => '0x' + (n >>> 0).toString(16).toUpperCase().padStart(n > 0xFFFF ? 8 : 2, '0');
const bugName = n => (BUG[n] || [])[0] || '';
// liczba z „0x00000116 (0x…, …)”, „278” albo „0x116”
const codeOf = s => { const m = /0x([0-9a-f]+)/i.exec(String(s)); return m ? parseInt(m[1], 16) : /^\d+$/.test(String(s).trim()) ? Number(s) : 0; };

/** Czysta funkcja: z surowych danych robi listę awarii i wniosków. Łączy wpisy o tej samej awarii (dziennik, Kernel-Power 41 i plik zrzutu). */
function analyzeEvents(d) {
  const arr = x => (Array.isArray(x) ? x : []), blue = [];
  for (const b of arr(d.bugchecks)) { const code = codeOf(b.code); if (code) blue.push({ t: b.t, code, driver: null, stack: [] }); }
  const near = (t, code, span) => blue.find(x => Math.abs(x.t - t) < span && (!code || x.code === code));
  const dumps = arr(d.dumps).filter(x => !d.days || !d.now || x.t > d.now - d.days * 86400);
  for (const m of dumps) { let x = near(m.t, m.code, 3600); if (!x) blue.push(x = { t: m.t, code: m.code }); x.driver = m.driver || null; x.stack = arr(m.stack); x.file = m.file; }
  const sudden = [];
  for (const p of arr(d.power)) { const code = Number(p.code) || 0; if (code) { if (!near(p.t, code, 3600)) blue.push({ t: p.t, code, driver: null, stack: [] }); } else if (!near(p.t, 0, 900)) sudden.push({ t: p.t, button: /^\d+$/.test(p.button || '') && Number(p.button) > 0 }); }
  blue.sort((a, b) => b.t - a.t); sudden.sort((a, b) => b.t - a.t);
  const sig = (re) => arr(d.signals).filter(s => re.test(s.p + '|' + s.i)), sum = l => l.reduce((a, s) => a + s.n, 0), out = [];
  const add = (level, area, title, args, more) => out.push({ level, area, title, args, help: area ? HELP[area] : '', more: more || '' });

  if (blue.length) {
    const area = {}, drv = {}, codes = new Set(blue.map(b => b.code));
    for (const b of blue) { const a = (BUG[b.code] || [0, 'driver'])[1]; area[a] = (area[a] || 0) + 1; for (const n of new Set([b.driver, ...(b.driver ? [] : arr(b.stack).slice(0, 1))].filter(Boolean))) drv[n] = (drv[n] || 0) + 1; }
    let top = Object.entries(area).sort((a, b) => b[1] - a[1])[0][0];
    const worst = Object.entries(drv).sort((a, b) => b[1] - a[1])[0];
    if (blue.length >= 3 && codes.size >= 3 && !(worst && worst[1] > blue.length / 2)) { top = 'ram'; add('bad', 'ram', 'Niebieskie ekrany: {0}, za każdym razem z innym kodem. To częsty objaw wadliwej pamięci RAM.', [blue.length]); }
    else add('bad', top, 'Niebieskie ekrany: {0}', [blue.length], `${hexCode(blue[0].code)} ${bugName(blue[0].code)}`.trim());
    if (worst) add('bad', /^(nvlddmkm|amdkmdag|atikmdag|atikmpag|igdkmd|igfx)/i.test(worst[0]) ? 'gpu' : 'driver', 'Najczęściej wskazywany sterownik: {0} ({1})', [worst[0], worst[1]]);
  }
  if (sudden.length) { const held = sudden.filter(s => s.button).length; add(sudden.length > 2 ? 'bad' : 'warn', 'power', 'Nagłe wyłączenia bez niebieskiego ekranu: {0}', [sudden.length], ''); if (held) add('info', '', 'W tym wyłączone przytrzymaniem przycisku: {0}. Komputer mógł się wtedy zawiesić.', [held]); }
  const whea = sig(/WHEA-Logger\|/), hard = whea.filter(s => [1, 18, 20, 46].includes(s.i));
  if (whea.length) add(hard.length || sum(whea) > 20 ? 'bad' : 'warn', 'cpu', 'Błędy sprzętu zgłoszone przez procesor lub płytę (WHEA): {0}', [sum(whea)], whea[0].m);
  const mem = sig(/MemoryDiagnostics-Results\|(1102|1202)/); if (mem.length) add('bad', 'ram', 'Test pamięci Windows wykrył błędy RAM.', []);
  const bad = sig(/^disk\|(7|52|154)$/i), io = sig(/^disk\|(11|15|51|153|157)$|\|129$|^(stor|iaStor|nvme|secnvme|rst|amd_?sata|vsmraid).*\|11$/i), fs = sig(/ntfs\|(55|130|137|140)/i);
  if (bad.length) add('bad', 'disk', 'Dysk zgłosił uszkodzone sektory lub zbliżającą się awarię: {0}', [sum(bad)], bad[0].m);
  if (io.length) add(sum(io) > 5 ? 'bad' : 'warn', 'disk', 'Dysk gubił połączenie lub nie odpowiadał na czas: {0}', [sum(io)], io[0].m);
  if (fs.length) add('warn', 'disk', 'Uszkodzony system plików: {0}', [sum(fs)], fs[0].m);
  const live = arr(d.live).filter(x => ['141', '117', '116', '1a1', '1b8'].includes(String(x.code).toLowerCase())), tdr = sum(sig(/\|4101$|^(nvlddmkm|amdkmdag|amdwddmg|amduw23g|igfx.*)\|/i));
  if (tdr + live.length) add(tdr + live.length > 3 ? 'bad' : 'warn', 'gpu', 'Zawieszenia karty graficznej: {0}', [Math.max(tdr, live.length)]);
  const thr = sig(/Processor-Power\|37/); if (thr.length) add('warn', 'power', 'Płyta spowalniała procesor z powodu temperatury lub zasilania: {0}', [sum(thr)]);
  for (const a of arr(d.apps).filter(x => x.n >= 5).slice(0, 3)) add('info', '', a.hang ? 'Program często się zawiesza: {0} ({1})' : 'Program często się zamyka: {0} ({1})', [a.app, a.n], a.module && a.module !== a.app ? a.module : '');
  const upd = sig(/WindowsUpdateClient\|20/); if (sum(upd) > 2) add('info', 'system', 'Nieudane aktualizacje Windows: {0}', [sum(upd)]);
  const clr = [...sig(/\|104$/).flatMap(s => s.times), ...arr(d.security && d.security.cleared)]; if (clr.length) add('info', '', 'Ktoś wyczyścił dziennik zdarzeń. Starsze awarie mogły zostać ukryte.', []);
  if (d.security && d.security.failed > 20) add('info', '', 'Nieudane próby logowania: {0}', [d.security.failed]);
  if (d.dumpEnabled === 0) add('info', '', 'Zapis zrzutów pamięci jest wyłączony, więc nie wiadomo, który sterownik zawinił.', []);
  if (sig(/volmgr\|(46|161|162)/i).length && blue.length) add('info', '', 'Część zrzutów pamięci się nie zapisała. Może brakować miejsca albo dysk znika przy awarii.', []);
  // Pierwsza awaria w okresie i to, co doszło w ciągu 14 dni przed nią. Dzień spokoju przed awariami musi się zmieścić w dzienniku.
  const crashes = [...blue, ...sudden].map(x => x.t).sort((a, b) => a - b), from = Math.max(d.oldest || 0, (d.now || 0) - (d.days || 0) * 86400), seenKeys = new Set();
  let before = null;
  if (crashes.length) { const t = crashes[0]; before = { t, quiet: Math.floor((t - from) / 86400), items: arr(d.changes).filter(c => c.t <= t + (c.day ? 43200 : 0) && c.t > t - 14 * 86400).sort((a, b) => b.t - a.t).filter(c => { const k = c.k + '|' + c.n; return c.n && !seenKeys.has(k) && seenKeys.add(k); }).slice(0, 40) }; }
  const verdict = out.some(x => x.level === 'bad') ? 'bad' : out.some(x => x.level === 'warn') ? 'warn' : 'ok';
  const marks = [...blue.map(b => [b.t, 'blue']), ...sudden.map(s => [s.t, 'off']), ...[...whea, ...bad, ...io].flatMap(s => arr(s.times).map(t => [t, 'hw'])), ...sig(/\|4101$|^nvlddmkm\|/i).flatMap(s => arr(s.times).map(t => [t, 'gpu']))];
  return { blue, sudden, findings: out, verdict, marks, before };
}

if (typeof MODULES !== 'undefined') MODULES.push({
  id: 'n_events', icon: '📋', title: 'Niebieskie ekrany i dziennik zdarzeń',
  desc: 'Historia awarii, nagłe wyłączenia, błędy sprzętu i programów. Podpowiada, co jest przyczyną.',
  support: nsup,
  run(ctx) {
    const T = (...a) => (window.T ? window.T(...a) : a[0]);
    const loc = () => (window.PakerI18n && window.PakerI18n.lang) || 'pl';
    const when = t => (t ? new Date(t * 1000).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' }) : '');
    const day = t => new Date(t * 1000).toLocaleDateString(loc(), { day: 'numeric', month: 'short' });
    const raw = s => el('span', { 'data-notr': true }, s);
    const period = el('select', { class: 'sel', 'aria-label': 'Okres', onchange: () => s.go() }, [[7, '7 dni'], [30, '30 dni'], [90, '90 dni'], [365, 'rok']].map(([v, t]) => el('option', { value: v, selected: v === 90 }, t)));
    let report = '';
    const copy = el('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(report); toast('Skopiowano raport do schowka'); } catch (e) { toast('Nie udało się skopiować (przeglądarka zablokowała schowek)'); } } }, 'Kopiuj raport');
    copy.disabled = true;
    function strip(d, a) {
      const from = d.now - d.days * 86400, n = Math.min(d.days, 90), w = (d.now - from) / n, cells = Array.from({ length: n }, () => ({}));
      for (const [t, k] of a.marks) if (t >= from) { const c = cells[Math.min(n - 1, Math.floor((t - from) / w))]; c[k] = (c[k] || 0) + 1; }
      const names = { blue: 'niebieski ekran', off: 'nagłe wyłączenie', hw: 'błąd sprzętu lub dysku', gpu: 'zawieszenie grafiki' };
      return el('div', {}, el('div', { class: 'ev-strip', 'data-notr': true }, cells.map((c, i) => el('div', { title: [day(from + i * w), ...Object.entries(c).map(([k, v]) => `${T(names[k])}: ${v}`)].join('\n') }, Object.keys(names).filter(k => c[k]).map(k => el('i', { class: 'ev-' + k }))))),
        el('div', { class: 'ev-axis', 'data-notr': true }, raw(day(from)), raw(day(d.now))),
        el('div', { class: 'ev-legend' }, Object.entries(names).map(([k, t]) => el('span', {}, el('i', { class: 'ev-' + k }), el('span', {}, t)))));
    }
    const group = (title, list) => (list && list.length ? el('details', {}, el('summary', {}, T(title) + ` (${list.length})`), el('div', { class: 'ev-rows' }, list.map(x => el('div', { class: 'ev-row' }, el('b', { 'data-notr': true }, x.n + '×'), el('div', { 'data-notr': true }, el('div', {}, `${x.p} · ${x.i}`), el('small', {}, x.m || ''), el('small', {}, when(x.last))))))) : null);
    function render(d) {
      const a = analyzeEvents(d), root = el('div'), L = [`${T('Test Sprzętu')} – ${T('Niebieskie ekrany i dziennik zdarzeń')}`, `${when(d.now - d.days * 86400)} – ${when(d.now)}`, ''];
      const short = d.oldest && d.oldest > d.now - d.days * 86400 + 86400;
      root.append(verdictLine(a.verdict), strip(d, a));
      if (short) root.append(el('p', { class: 'hint' }, T('Dziennik Windows sięga tylko do {0}. Wcześniejszych zdarzeń już nie ma.', day(d.oldest))));
      if (!a.findings.length) root.append(el('p', { class: 'okc' }, 'W tym okresie Windows nie zapisał poważnych awarii.'));
      for (const f of a.findings) {
        const title = T(f.title, ...f.args);
        root.append(el('div', { class: 'ev-find ev-' + f.level }, el('b', {}, title), f.more ? el('small', { 'data-notr': true }, f.more) : null, f.area ? el('p', {}, el('b', {}, AREA[f.area]), raw(': '), el('span', {}, f.help)) : null));
        L.push('• ' + title + (f.more ? ` (${f.more})` : ''), ...(f.area ? [`   ${T(AREA[f.area])}: ${T(f.help)}`] : []));
      }
      if (a.blue.length) {
        root.append(el('h3', {}, 'Historia niebieskich ekranów'), el('div', { class: 'ev-scroll' }, el('table', { class: 'rep' }, el('tr', {}, el('th', {}, 'Data'), el('th', {}, 'Kod'), el('th', {}, 'Podejrzany obszar'), el('th', {}, 'Sterownik ze zrzutu')),
          a.blue.map(b => { const area = AREA[(BUG[b.code] || [0, 'driver'])[1]], drv = b.driver || (b.stack || []).join(', '); L.push(`${when(b.t)}  ${hexCode(b.code)} ${bugName(b.code)}  ${drv}`);
            return el('tr', {}, el('td', { 'data-notr': true }, when(b.t)), el('td', { 'data-notr': true }, el('b', {}, hexCode(b.code)), el('br'), el('small', {}, bugName(b.code))), el('td', {}, area), el('td', { 'data-notr': true }, drv || '–')); }))),
          el('p', { class: 'hint' }, 'Sterownik ze zrzutu to wskazówka, nie wyrok: zawieszać go może też wadliwy sprzęt.'));
      }
      if (a.before) {
        const KIND = { driver: 'sterownik', update: 'aktualizacja Windows', program: 'program' };
        root.append(el('h3', {}, 'Co doszło przed pierwszą awarią'), el('p', { class: 'hint' }, T('Pierwsza awaria w tym okresie: {0}. Poniżej to, co zainstalowano w ciągu 14 dni wcześniej.', when(a.before.t))),
          a.before.quiet < 3 ? el('p', { class: 'hint' }, 'Awarie trwają od początku dziennika, więc prawdziwy początek mógł być wcześniej.') : null,
          a.before.items.length ? el('div', { class: 'ev-rows' }, a.before.items.map(c => el('div', { class: 'ev-row ev-chg' }, el('span', { 'data-notr': true }, c.day ? day(c.t) : when(c.t)), el('div', {}, el('b', { 'data-notr': true }, c.n), el('small', {}, KIND[c.k]), c.k === 'program' && c.d ? el('small', { 'data-notr': true }, c.d) : null)))) : el('p', {}, 'Nic nie zainstalowano. To przemawia za usterką sprzętu, a nie programu.'));
        L.push('', T('Co doszło przed pierwszą awarią') + ` (${when(a.before.t)}):`, ...a.before.items.map(c => `  ${c.day ? day(c.t) : when(c.t)}  ${c.n}`));
      }
      if (a.sudden.length) { root.append(el('details', {}, el('summary', {}, T('Nagłe wyłączenia') + ` (${a.sudden.length})`), el('p', { 'data-notr': true }, a.sudden.slice(0, 100).map(x => when(x.t)).join(' · ')))); L.push('', T('Nagłe wyłączenia') + ': ' + a.sudden.map(x => when(x.t)).join(', ')); }
      const odd = (d.tasks || []).filter(t => ![0, 267008, 267009, 267010, 267011, 267012, 267013, 267014, 2147750687].includes(t.result));
      root.append(el('h3', {}, 'Szczegóły'), ...[group('Dziennik systemu: błędy', d.system), group('Dziennik aplikacji: błędy', d.application), group('Dziennik ustawień (instalacje): błędy', d.setup),
        d.apps && d.apps.length ? el('details', {}, el('summary', {}, T('Awarie programów') + ` (${d.apps.length})`), nkv(Object.fromEntries(d.apps.map(x => [`${x.app}${x.hang ? ' (zawieszenie)' : ''}`, `${x.n}×${x.module ? ' · ' + x.module : ''} · ${when(x.last)}`])))) : null,
        d.tasks && d.tasks.length ? el('details', {}, el('summary', {}, T('Harmonogram zadań') + ` (${d.tasks.length}${odd.length ? `, ${T('z błędem: {0}', odd.length)}` : ''})`), el('p', { class: 'hint' }, 'Zadania spoza Windows, które uruchamiają się same. Sprawdź te, których nie znasz.'),
          el('div', { class: 'ev-rows', 'data-notr': true }, d.tasks.map(t => el('div', { class: 'ev-row' }, el('b', { class: odd.includes(t) ? 'failc' : 'okc' }, odd.includes(t) ? '!' : '✓'), el('div', {}, el('div', {}, t.name), el('small', {}, t.run), el('small', {}, `${when(t.last)}${odd.includes(t) ? ` · 0x${(t.result >>> 0).toString(16).toUpperCase()}` : ''}`)))))) : null].filter(Boolean));
      if (d.stability != null) root.append(nkv({ 'Wskaźnik niezawodności Windows (1–10)': Number(d.stability).toFixed(1) }));
      if (!d.dumpAccess) root.append(el('p', { class: 'hint' }, 'Nie udało się odczytać folderu ze zrzutami pamięci.'));
      for (const x of (d.system || []).slice(0, 15)) L.push(`${x.n}× ${x.p} ${x.i}: ${(x.m || '').slice(0, 160)}`);
      report = L.join('\n'); copy.disabled = false;
      ctx.note(a.findings.filter(f => f.level === 'bad').slice(0, 2).map(f => T(f.title, ...f.args)).join(' · ') || (a.verdict === 'ok' ? T('W tym okresie Windows nie zapisał poważnych awarii.') : ''));
      return root;
    }
    const s = scanner(ctx, { title: 'Niebieskie ekrany i dziennik zdarzeń', hint: 'Program przegląda dzienniki Windows (system, aplikacje, zabezpieczenia, ustawienia), pliki zrzutów pamięci i harmonogram zadań. Niczego nie zmienia i nic nie wysyła. Może to potrwać minutę.', load: () => inv('events', { days: +period.value }), render, extraButtons: [period, copy] });
  },
});
if (typeof module !== 'undefined') module.exports = { analyzeEvents, codeOf, BUG, AREA, HELP };
