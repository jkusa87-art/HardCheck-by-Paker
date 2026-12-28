'use strict';
/* Moduły natywne: działają tylko w aplikacji desktop (Tauri), w przeglądarce są wyszarzone.
   Dane pochodzą z komend Rust (hardcheck-core), wywoływanych przez window.__TAURI__. */

const _T = () => window.__TAURI__;
const isDesk = () => !!(_T() && _T().core && _T().core.invoke);
const inv = (cmd, args) => _T().core.invoke(cmd, args);
const NATIVE_WHY = 'tylko w programie Test Sprzętu by Paker na Windows (przeglądarka nie widzi tego sprzętu)';
const nsup = () => (isDesk() ? null : NATIVE_WHY);
const vcls = v => (v === 'bad' ? 'failc' : v === 'ok' ? 'okc' : 'warnc');
const vtxt = v => (v === 'bad' ? '✗ Problem' : v === 'warn' ? '⚠ Uwaga' : v === 'ok' ? '✓ W normie' : 'Brak rozstrzygających danych');
const errText = e => (e && e.message ? e.message : String(e));

function nkv(obj) {
  const d = el('div', { class: 'kv' });
  for (const [k, v] of Object.entries(obj)) if (v !== null && v !== undefined && v !== '' && v !== 'undefined') d.append(el('span', {}, k), el('span', {}, String(v)));
  return d;
}
const warnList = ws => (ws && ws.length ? el('ul', { class: 'warnc' }, ws.map(w => el('li', {}, w))) : null);
const verdictLine = (v, extra) => el('p', { class: vcls(v) }, el('b', {}, vtxt(v)), extra ? ' · ' + extra : '');

/* Wspólny szkielet: przycisk „Skanuj”, ładowanie, obsługa błędów. */
function scanner(ctx, { title, hint, load, render, auto = true, extraButtons = [] }) {
  const body = el('div');
  const btn = el('button', { class: 'btn primary', onclick: go }, '↻ Skanuj');
  async function go() {
    btn.disabled = true;
    body.replaceChildren(el('p', { class: 'hint' }, 'Odczytuję…'));
    try {
      const data = await load();
      body.replaceChildren(render(data) || '');
    } catch (e) {
      body.replaceChildren(el('p', { class: 'err' }, 'Błąd: ' + errText(e)));
      ctx.note('Błąd odczytu: ' + errText(e));
    } finally { btn.disabled = false; }
  }
  ctx.el.append(el('div', { class: 'panel' }, el('h2', {}, title), hint ? el('p', { class: 'hint' }, hint) : null, el('div', { class: 'row' }, btn, ...extraButtons), body));
  if (auto) go();
  return { go };
}

/* ---- dodatkowe dane w raporcie (specyfikacja z WMI) ---- */
if (typeof collectInfo === 'function') {
  const baseCollect = collectInfo;
  let added = false;
  collectInfo = async function (force) {
    const info = await baseCollect(force);
    if (isDesk() && !added) {
      added = true;
      try {
        const d = await inv('system_info');
        const w = d.windows || {};
        const put = (k, v) => { if (v) info[k] = v; };
        put('Komputer', [w.maker, w.model].filter(Boolean).join(' '));
        put('Numer seryjny', w.serial);
        put('Płyta główna', w.board);
        put('BIOS', [w.biosVersion, w.biosDate].filter(Boolean).join(' · '));
        put('Procesor', d.cpu);
        put('RAM łącznie', d.ramTotalGB ? d.ramTotalGB + ' GB' : '');
        put('Moduły RAM', (w.ram || []).map(r => `${r.gb} GB ${r.mhz || '?'} MHz ${r.maker || ''}`.trim()).join('; '));
        put('System', d.os);
      } catch (e) { /* brak danych natywnych nie psuje raportu */ }
    }
    return info;
  };
}

MODULES.push(

/* ================= PEŁNA SPECYFIKACJA ================= */
{
  id: 'n_specs', icon: '🧬', title: 'Pełna specyfikacja (płyta, BIOS, RAM, GPU)',
  desc: 'Model i numer seryjny komputera, płyta, BIOS, moduły RAM, karta graficzna.',
  support: nsup,
  run(ctx) {
    scanner(ctx, {
      title: 'Pełna specyfikacja',
      hint: 'Porównaj z ogłoszeniem. Numer seryjny wpisz na stronie producenta, żeby sprawdzić model i gwarancję.',
      load: () => inv('system_info'),
      render(d) {
        const w = d.windows || {};
        const root = el('div');
        root.append(el('h3', {}, 'Komputer'), nkv({
          'Producent / model': [w.maker, w.model].filter(Boolean).join(' '), 'Numer seryjny': w.serial, 'Płyta główna': w.board,
          'BIOS': [w.biosVersion, w.biosDate].filter(Boolean).join(' · '), 'System': d.os, 'Data instalacji systemu': w.osInstall,
        }));
        root.append(el('h3', {}, 'Procesor'), nkv({ 'Model': d.cpu, 'Rdzenie fizyczne / logiczne': `${d.coresPhysical ?? '?'} / ${d.coresLogical}` }));
        root.append(el('h3', {}, 'Pamięć RAM'), nkv({ 'Łącznie': d.ramTotalGB + ' GB' }));
        for (const r of w.ram || []) root.append(nkv({ [r.slot || 'Moduł']: `${r.gb} GB · ${r.mhz || '?'} MHz · ${r.maker || ''} ${r.part || ''}`.trim() }));
        root.append(el('h3', {}, 'Karta graficzna'));
        for (const g of w.gpus || []) root.append(nkv({ [g.name]: `sterownik ${g.driver || '?'} · ${g.mode || ''}${g.vramGB ? ' · VRAM ' + g.vramGB + ' GB (Windows zaniża powyżej 4 GB)' : ''}` }));
        if (d.windowsError) root.append(el('p', { class: 'warnc' }, d.windowsError));
        ctx.note([w.model, d.cpu, d.ramTotalGB + ' GB RAM'].filter(Boolean).join(' · '));
        return root;
      },
    });
  },
},

/* ================= DYSKI I SMART ================= */
{
  id: 'n_disks', icon: '🗄️', title: 'Dyski: zdrowie i SMART',
  desc: 'Stan dysku, zużycie, godziny pracy, błędy, temperatura. Z smartctl także pełne atrybuty SMART.',
  support: nsup,
  run(ctx) {
    scanner(ctx, {
      title: 'Dyski: zdrowie i SMART',
      hint: 'Zużycie, godziny pracy i błędy dysku zdradzają, czy sprzęt nie był intensywnie używany. Najpełniejsze dane daje uruchomienie programu jako administrator.',
      load: () => inv('disks'),
      render(d) {
        const root = el('div');
        root.append(verdictLine(d.verdict, `${(d.disks || []).length} dysk(ów) fizycznych`));
        for (const k of d.disks || []) {
          root.append(el('div', { class: 'panel' },
            el('b', {}, `${k.name} (${k.sizeGB} GB)`),
            nkv({ 'Typ / magistrala': `${k.media} / ${k.bus}`, 'Stan (Windows)': k.health + (k.op ? ' · ' + k.op : ''), 'Temperatura': k.tempC != null ? k.tempC + ' °C' : '',
              'Zużycie nośnika': k.wear != null ? k.wear + '%' : '', 'Godziny pracy': k.hours != null ? k.hours + ' h (≈ ' + (k.hours / 24 / 30).toFixed(1) + ' mies.)' : '',
              'Błędy odczytu / zapisu': k.readErr != null || k.writeErr != null ? `${k.readErr ?? '–'} / ${k.writeErr ?? '–'}` : '', 'Numer seryjny': k.serial }),
            verdictLine(k.verdict), warnList(k.warnings)));
        }
        if (!(d.disks || []).length) root.append(el('p', { class: 'hint' }, 'Windows nie zwrócił listy dysków. ' + (d.error || '')));
        for (const s of d.smart || []) {
          root.append(el('div', { class: 'panel' }, el('b', {}, `SMART: ${s.model || s.device}`),
            nkv({ 'Status SMART': s.passed === true ? 'PASSED' : s.passed === false ? 'FAILED' : '–', 'Temperatura': s.tempC != null ? s.tempC + ' °C' : '', 'Godziny pracy': s.powerOnHours, 'Cykle włączenia': s.powerCycles,
              ...(s.nvme ? { 'NVMe zużycie': s.nvme.percentageUsed != null ? s.nvme.percentageUsed + '%' : '', 'NVMe zapasowe bloki': s.nvme.availableSpare != null ? s.nvme.availableSpare + '%' : '', 'NVMe błędy nośnika': s.nvme.mediaErrors, 'Niekontrolowane wyłączenia': s.nvme.unsafeShutdowns } : {}),
              ...(s.attributes || {}) }),
            verdictLine(s.verdict), warnList(s.warnings)));
        }
        if (!d.smartctl) root.append(el('p', { class: 'hint' }, 'Aby zobaczyć pełne atrybuty SMART (sektory przeniesione, błędy), zainstaluj bezpłatne smartmontools (smartctl) i uruchom program jako administrator.'));
        if (d.verdict === 'bad') ctx.note('Dysk: ' + [...(d.disks || []), ...(d.smart || [])].flatMap(x => x.warnings || []).slice(0, 2).join(' '));
        return root;
      },
    });
  },
},

/* ================= BATERIA ================= */
{
  id: 'n_battery', icon: '🪫', title: 'Zdrowie baterii (cykle, pojemność)',
  desc: 'Pojemność fabryczna vs obecna, zużycie w %, liczba cykli, napięcie.',
  support: nsup,
  run(ctx) {
    scanner(ctx, {
      title: 'Zdrowie baterii',
      hint: 'Zużycie powyżej 20% to już wyraźny spadek czasu pracy. Liczba cykli nie jest dostępna w każdym laptopie.',
      load: () => inv('battery'),
      render(b) {
        const root = el('div');
        if (!b.present) { root.append(el('p', { class: 'hint' }, (b.warnings || [])[0] || 'Brak baterii.')); return root; }
        const wh = x => (x ? (x / 1000).toFixed(1) + ' Wh' : '');
        root.append(verdictLine(b.verdict, b.healthPct != null ? `zdrowie ${b.healthPct}%` : ''));
        root.append(nkv({ 'Poziom naładowania': b.percent != null ? b.percent + '%' : '', 'Pojemność fabryczna': wh(b.designMWh), 'Pełna pojemność obecnie': wh(b.fullMWh),
          'Zdrowie baterii': b.healthPct != null ? b.healthPct + '%' : '', 'Zużycie': b.wearPct != null ? b.wearPct + '%' : '', 'Cykle ładowania': b.cycles > 0 ? b.cycles : '',
          'Napięcie': b.voltageMV ? (b.voltageMV / 1000).toFixed(2) + ' V' : '', 'Producent': b.maker, 'Model': b.name, 'Zasilacz podłączony': b.onAC === true ? 'tak' : b.onAC === false ? 'nie' : '' }), warnList(b.warnings));
        if (b.verdict !== 'ok') ctx.note('Bateria: ' + (b.warnings || [])[0]);
        else if (b.healthPct != null) ctx.note('Zdrowie baterii ' + b.healthPct + '%');
        return root;
      },
    });
  },
},

/* ================= PORTY USB I MONITORY ================= */
{
  id: 'n_ports', icon: '🔌', title: 'Porty USB, HDMI i monitory',
  desc: 'Wykrywa podłączone urządzenia i monitory (HDMI/DP/VGA). Test portu przez różnicę przed i po.',
  support: nsup,
  run(ctx) {
    let prev = null;
    scanner(ctx, {
      title: 'Porty USB, HDMI i monitory',
      hint: 'Test portu: 1) kliknij Skanuj, 2) włóż pendrive lub mysz do sprawdzanego portu, 3) kliknij Skanuj ponownie. Urządzenie powinno pojawić się w sekcji „Dodane”. Tak samo z kablem HDMI i monitorem: pojawi się w liście monitorów z typem wyjścia.',
      load: async () => {
        const d = await inv('ports_displays');
        const cur = new Map((d.usb || []).map(u => [u.id, u]));
        const diff = prev ? { added: [...cur].filter(([k]) => !prev.has(k)).map(x => x[1]), removed: [...prev].filter(([k]) => !cur.has(k)).map(x => x[1]) } : null;
        prev = cur;
        return { d, diff };
      },
      render({ d, diff }) {
        const root = el('div');
        if (diff) {
          const ch = diff.added.length + diff.removed.length;
          root.append(el('h3', {}, 'Zmiany od poprzedniego skanu'),
            ch ? null : el('p', { class: 'warnc' }, 'Brak zmian. Jeśli właśnie podłączyłeś urządzenie, port może nie działać albo urządzenie nie zostało rozpoznane.'),
            ...diff.added.map(u => el('p', { class: 'okc' }, '＋ Dodane: ' + (u.name || u.id))),
            ...diff.removed.map(u => el('p', { class: 'warnc' }, '－ Usunięte: ' + (u.name || u.id))));
          if (diff.added.length) ctx.note('Port USB działa: wykryto ' + (diff.added[0].name || 'urządzenie'));
        }
        root.append(el('h3', {}, `Monitory (${(d.monitors || []).length})`));
        for (const m of d.monitors || []) root.append(nkv({ [[m.maker, m.model].filter(Boolean).join(' ') || 'Monitor']: `${m.outputName}${m.year ? ' · rok ' + m.year : ''}${m.serial ? ' · s/n ' + m.serial : ''}` }));
        if (!(d.monitors || []).length) root.append(el('p', { class: 'hint' }, 'Windows nie zgłosił monitorów przez WMI.'));
        const usb = d.usb || [];
        root.append(el('details', {}, el('summary', {}, `Urządzenia i kontrolery USB (${usb.length})`), el('ul', {}, usb.map(u => el('li', {}, `${u.name || u.id}${u.status && u.status !== 'OK' ? ' – ' + u.status : ''}`)))));
        return root;
      },
    });
  },
},

/* ================= TEST RAM ================= */
{
  id: 'n_ram', icon: '🧮', title: 'Pamięć RAM (test wzorców)',
  desc: 'Zapisuje i odczytuje wzorce bitów w przydzielonym bloku pamięci, szuka błędów.',
  support: nsup,
  run(ctx) {
    const sel = el('select', { class: 'sel' }, [[256, '256 MB (szybko)'], [1024, '1 GB'], [2048, '2 GB'], [4096, '4 GB (dłużej)']].map(([v, t]) => el('option', { value: v, selected: v === 1024 }, t)));
    const out = el('div');
    const btn = el('button', { class: 'btn primary', onclick: async () => {
      btn.disabled = true; out.replaceChildren(el('p', { class: 'hint' }, 'Testuję… okno może na chwilę przestać reagować.'));
      try {
        const r = await inv('ram_test', { mb: +sel.value });
        out.replaceChildren(verdictLine(r.verdict, `przetestowano ${r.testedMB} MB, ${r.patterns} wzorców, ${r.seconds} s`),
          nkv({ 'Sprawdzone dane': r.checkedMB + ' MB', 'Błędy': r.errors }),
          r.errors ? el('p', { class: 'failc' }, 'Wykryto błędy pamięci. Moduł RAM jest prawdopodobnie uszkodzony. Powtórz test, a potem sprawdź moduły osobno (MemTest86).') : el('p', { class: 'hint' }, 'Brak błędów w przydzielonym bloku. To nie zastępuje pełnego MemTest86, który testuje całą pamięć poza systemem.'));
        ctx.note(r.errors ? `RAM: ${r.errors} błędów` : `RAM: bez błędów (${r.testedMB} MB)`);
      } catch (e) { out.replaceChildren(el('p', { class: 'err' }, 'Błąd: ' + errText(e))); }
      finally { btn.disabled = false; }
    } }, '▶ Start');
    ctx.el.append(el('div', { class: 'panel' }, el('h2', {}, 'Test pamięci RAM'),
      el('p', { class: 'hint' }, 'Zamknij inne programy. Test zajmie do 70% wolnej pamięci. System sam zarządza resztą RAM-u, więc to szybka kontrola, a nie pełny memtest.'),
      el('div', { class: 'row' }, sel, btn), out));
  },
},

/* ================= CPU: TAKTOWANIE I TEMPERATURY ================= */
{
  id: 'n_cpu', icon: '🔥', title: 'Procesor: taktowanie i temperatura pod obciążeniem',
  desc: 'Obciąża wszystkie rdzenie, rysuje wydajność, MHz i temperaturę. Wykrywa throttling.',
  support: nsup,
  async run(ctx) {
    const cores = navigator.hardwareConcurrency || 4;
    const dur = el('select', { class: 'sel' }, [30, 60, 120, 300].map(s => el('option', { value: s, selected: s === 60 }, s + ' s')));
    const thr = el('select', { class: 'sel' }, [[cores, `${cores} wątków (wszystkie)`], [Math.max(1, Math.floor(cores / 2)), 'połowa'], [1, '1 wątek']].map(([v, t], i) => el('option', { value: v, selected: i === 0 }, t)));
    const cvA = el('canvas', { class: 'chart' }), cvB = el('canvas', { class: 'chart', style: 'margin-top:8px' });
    const status = el('p', { class: 'mono' }, 'Gotowy.');
    const out = el('div');
    const A = [], B = [], C = [];
    let running = false, un = null;
    const btn = el('button', { class: 'btn primary', onclick: toggle }, '▶ Start');
    try {
      un = await _T().event.listen('cpu-tick', e => {
        const t = e.payload;
        A.push(t.mops); if (t.freq_mhz) B.push(t.freq_mhz); if (t.temp_c != null) C.push(t.temp_c);
        drawChart(cvA, [{ data: A, color: '#f5b942' }], { xLabel: 'czas (s) → Mops/s' });
        if (B.length) drawChart(cvB, [{ data: B, color: '#4f8cff' }], { xLabel: 'czas (s) → MHz (taktowanie)' });
        status.textContent = `${t.t} s · ${t.mops.toFixed(0)} Mops/s · ${t.freq_mhz ? t.freq_mhz + ' MHz' : 'MHz n/d'} · obciążenie ${t.usage.toFixed(0)}%${t.temp_c != null ? ' · ' + t.temp_c.toFixed(0) + ' °C' : ' · temperatura n/d'}`;
      });
      ctx.onCleanup(() => { try { un(); } catch (_) {} if (running) inv('cpu_stop').catch(() => {}); });
    } catch (e) { status.textContent = 'Nie można nasłuchiwać zdarzeń: ' + errText(e); }
    async function toggle() {
      if (running) { await inv('cpu_stop'); return; }
      running = true; btn.textContent = '⏹ Stop'; A.length = B.length = C.length = 0; out.replaceChildren();
      try {
        const r = await inv('cpu_stress', { secs: +dur.value, threads: +thr.value });
        out.replaceChildren(verdictLine(r.verdict, `średnio ${r.meanMops} Mops/s, spadek ${r.dropPct}%`),
          nkv({ 'Wątki': r.threads, 'Czas testu': r.seconds + ' / ' + r.requestedSeconds + ' s', 'Spadek wydajności': r.dropPct + '%', 'Taktowanie start → koniec': r.freqStartMHz ? `${r.freqStartMHz} → ${r.freqEndMHz} MHz` : 'n/d',
            'Maks. temperatura': r.maxTempC != null ? r.maxTempC.toFixed(0) + ' °C' : 'niedostępna (Windows często ukrywa czujniki bez uprawnień administratora)' }),
          warnList(r.warnings));
        ctx.note(`CPU: ${r.meanMops} Mops/s, spadek ${r.dropPct}%${r.maxTempC != null ? ', maks. ' + r.maxTempC.toFixed(0) + ' °C' : ''}`);
      } catch (e) { out.replaceChildren(el('p', { class: 'err' }, 'Błąd: ' + errText(e))); }
      running = false; btn.textContent = '▶ Start';
    }
    ctx.el.append(el('div', { class: 'panel' }, el('h2', {}, 'Procesor pod obciążeniem'),
      el('p', { class: 'hint' }, 'Podłącz ładowarkę. Test przerwie się przy odczytanej temperaturze 95°C. Jeśli nie ma danych z czujnika, obserwuj sprzęt i przerwij test w razie niepokojących objawów.'),
      el('div', { class: 'row' }, el('label', {}, 'Czas: '), dur, thr, btn), cvA, cvB, status, out));
  },
},

/* ================= DYSK / PENDRIVE ================= */
{
  id: 'n_diskspeed', icon: '💾', title: 'Dysk lub pendrive: zapis, odczyt, weryfikacja',
  desc: 'Sprawdza szybkość i integralność zapisanego obszaru nośnika.',
  support: nsup,
  async run(ctx) {
    const driveSel = el('select', { class: 'sel', 'aria-label': 'Dysk' });
    const sizeSel = el('select', { class: 'sel', 'aria-label': 'Rozmiar testu' });
    const confirmation = el('input', { type: 'checkbox' });
    const out = el('div');
    let drives = [], running = false;
    const valid = () => {
      const d = drives[Number(driveSel.value)];
      return !!d && !!d.volumeId && Number(sizeSel.value) >= 64 && confirmation.checked;
    };
    const sync = () => {
      btn.disabled = running || !valid();
      driveSel.disabled = sizeSel.disabled = confirmation.disabled = refresh.disabled = running;
    };
    const fillSizes = () => {
      const d = drives[Number(driveSel.value)];
      const max = d ? Number(d.maxTestMB) || 0 : 0;
      const opts = [[64, '64 MiB'], [256, '256 MiB'], [1024, '1 GiB'], [4096, '4 GiB']].filter(([v]) => v <= max);
      if (max >= 64 && !opts.some(([v]) => v === max)) opts.push([max, `maks. bezpieczny rozmiar (${max} MiB)`]);
      sizeSel.replaceChildren(...opts.map(([v, t]) => el('option', { value: v, selected: v === 256 }, t)));
      confirmation.checked = false;
      sync();
    };
    const loadDrives = async () => {
      running = true; sync();
      try {
        drives = (await inv('drives')).filter(d => d.volumeId && d.maxTestMB >= 64);
        driveSel.replaceChildren(...drives.map((d, i) => el('option', { value: i }, `${d.mount} – ${d.name || 'dysk'} · ${d.fs} · wolne ${d.freeGB} GiB${d.removable ? ' · wymienny' : ''}`)));
        out.replaceChildren();
        if (!drives.length) out.append(el('p', { class: 'hint' }, 'Brak lokalnych woluminów z wystarczającą ilością wolnego miejsca.'));
      } catch (e) {
        drives = []; driveSel.replaceChildren(); out.replaceChildren(el('p', { class: 'err' }, errText(e)));
      } finally { running = false; fillSizes(); }
    };
    const refresh = el('button', { class: 'btn', onclick: loadDrives }, '↻ Odśwież');
    const btn = el('button', { class: 'btn primary', onclick: async () => {
      if (!valid() || running) return;
      const d = drives[Number(driveSel.value)], sizeMb = Number(sizeSel.value);
      running = true; sync();
      out.replaceChildren(el('p', { class: 'hint' }, 'Piszę i czytam plik testowy… Nie odłączaj nośnika.'));
      try {
        const r = await inv('disk_speed', { dir: d.mount, volumeId: d.volumeId, sizeMb, confirmed: confirmation.checked });
        out.replaceChildren(verdictLine(r.verdict, `zapis ${r.writeMBs} MiB/s · odczyt ${r.readMBs} MiB/s`),
          nkv({ 'Przetestowano': r.testedMB + ' MiB', 'Zapis': r.writeMBs + ' MiB/s', 'Odczyt': r.readMBs + ' MiB/s', 'Błędne bloki': r.badBlocks }), warnList(r.warnings), el('p', { class: 'hint' }, r.note));
        ctx.note(`${d.mount}: zapis ${r.writeMBs}, odczyt ${r.readMBs} MiB/s${r.badBlocks ? ', BŁĘDY DANYCH' : ''}`);
      } catch (e) { out.replaceChildren(el('p', { class: 'err' }, 'Błąd: ' + errText(e))); }
      finally { running = false; confirmation.checked = false; sync(); }
    } }, '▶ Start');
    driveSel.addEventListener('change', fillSizes);
    sizeSel.addEventListener('change', () => { confirmation.checked = false; sync(); });
    confirmation.addEventListener('change', sync);
    ctx.el.append(el('div', { class: 'panel' }, el('h2', {}, 'Szybkość i wiarygodność nośnika'),
      el('p', { class: 'hint' }, 'Test używa nowego pliku i pozostawia wolne miejsce. Nie sprawdza pełnej pojemności. Na uszkodzonym lub fałszywym nośniku nawet zwykły zapis może zniszczyć istniejące dane. Użyj pustego nośnika lub wykonaj kopię zapasową.'),
      el('div', { class: 'row' }, driveSel, sizeSel, refresh, btn),
      el('label', { class: 'row' }, confirmation, 'Potwierdzam zapis danych na wybranym woluminie.'), out));
    await loadDrives();
  },
}

);
