'use strict';
/* Czarna skrzynka: zapis temperatur, taktowania i napięć aż do chwili zawieszenia. Zapis robi program (Rust), tu jest podgląd i ocena. */

/** Ocena ostatnich chwil przed awarią. rows: pomiary z jednej sesji. Zwraca [{level, area, title, args}] */
function analyzeLog(rows) {
  const out = [], tail = rows.slice(-60), nums = f => tail.map(f).filter(Number.isFinite), max = f => { const v = nums(f); return v.length ? Math.max(...v) : null; };
  const add = (level, area, title, ...args) => out.push({ level, area, title, args });
  const cpu = max(r => r.cpuT), exact = tail.some(r => r.exact), gpu = max(r => Math.max(...(r.gpus || []).map(g => g.tempC || 0), 0)) || null, disk = max(r => Math.max(...(r.disks || []).map(x => x.t || 0), 0)) || null;
  if (cpu != null && cpu >= (exact ? 95 : 90)) add('bad', 'power', 'Procesor miał {0} °C. To za dużo.', Math.round(cpu));
  if (gpu && gpu >= 90) add('bad', 'gpu', 'Karta graficzna miała {0} °C. To za dużo.', Math.round(gpu));
  if (disk && disk >= 70) add('bad', 'disk', 'Dysk miał {0} °C. To za dużo.', Math.round(disk));
  const v12 = tail.flatMap(r => (r.volts || []).filter(v => /12\s*v/i.test(v.n) && v.v > 6)).map(v => v.v);
  if (v12.length && (Math.min(...v12) < 11.4 || Math.max(...v12) > 12.6)) add('bad', 'power', 'Napięcie 12 V wyszło poza normę: od {0} do {1} V. Podejrzany jest zasilacz.', Math.min(...v12).toFixed(2), Math.max(...v12).toFixed(2));
  if (tail.some(r => r.ac === true) && tail.length && tail[tail.length - 1].ac === false) add('warn', 'power', 'Tuż przed końcem zniknęło zasilanie z ładowarki.');
  const last = tail.slice(-8), avg = f => { const v = last.map(f).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
  const cl = avg(r => r.cpu), gl = avg(r => r.gpuLoad), ram = avg(r => r.ram);
  if (ram >= 95) add('warn', 'ram', 'Pamięć RAM była zajęta w {0}%. Komputer mógł tylko sprawiać wrażenie zawieszonego.', Math.round(ram));
  if (!out.some(x => x.level === 'bad')) {
    if (cl > 75 || gl > 75) add('warn', 'power', 'Zawieszenie przyszło pod dużym obciążeniem (procesor {0}%, grafika {1}%), a temperatury były w normie. Podejrzany jest zasilacz.', Math.round(cl), Math.round(gl));
    else if (tail.length) add('info', 'driver', 'Komputer nie był ani gorący, ani obciążony. Częściej winny jest wtedy sterownik, pamięć RAM albo oszczędzanie energii.');
  }
  return out;
}

if (typeof MODULES !== 'undefined') MODULES.push({
  id: 'n_blackbox', icon: '⏺', title: 'Czarna skrzynka (zapis do chwili awarii)',
  desc: 'Zapisuje temperatury, taktowanie i napięcia. Po zawieszeniu komputera pokaże ostatnie chwile przed awarią.',
  support: nsup,
  async run(ctx) {
    const T = (...a) => (window.T ? window.T(...a) : a[0]), loc = () => (window.PakerI18n && window.PakerI18n.lang) || 'pl', call = (c, a) => inv(c, a);
    const when = t => new Date(t * 1000).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'medium' }), span = s => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min` : `${s} s`);
    const live = [], btn = el('button', { class: 'btn primary', onclick: toggle }, '⏺ Rozpocznij zapis'), now = el('div', { class: 'bb-now', 'data-notr': true }), chart = el('canvas', { class: 'chart' }), found = el('div'), view = el('div'), list = el('div'), err = el('p', { class: 'err' });
    let running = false, un = null;
    const COL = { cpu: '#4f8cff', cpuT: '#ff5d5d', gpuT: '#b06be0' };
    const gpuT = r => { const v = (r.gpus || []).map(g => g.tempC).filter(Number.isFinite); return v.length ? Math.max(...v) : NaN; };
    const draw = (c, rows, label) => drawChart(c, [{ data: rows.map(r => r.cpu), color: COL.cpu }, { data: rows.map(r => r.cpuT ?? NaN).filter(Number.isFinite), color: COL.cpuT }, { data: rows.map(gpuT).filter(Number.isFinite), color: COL.gpuT }].filter(s => s.data.length), { min: 0, max: 105, xLabel: label });
    const legend = () => el('div', { class: 'ev-legend' }, [['cpu', 'obciążenie procesora (%)'], ['cpuT', 'temperatura procesora (°C)'], ['gpuT', 'temperatura karty graficznej (°C)']].map(([k, t]) => el('span', {}, el('i', { style: 'background:' + COL[k] }), el('span', {}, t))));
    function values(r) {
      const box = (t, v) => (v == null || v === '' ? null : el('div', {}, el('small', {}, T(t)), el('b', {}, v)));
      return [box('Procesor', `${Math.round(r.cpu)}%${r.mhz ? ' · ' + r.mhz + ' MHz' : ''}`), box(r.exact ? 'Temperatura procesora' : 'Temperatura płyty', r.cpuT != null ? r.cpuT + ' °C' : null), ...(r.gpus || []).map(g => box(g.name, [g.tempC != null ? Math.round(g.tempC) + ' °C' : '', g.fanRpm ? g.fanRpm + ' RPM' : ''].filter(Boolean).join(' · ') || null)), box('Obciążenie grafiki', r.gpuLoad != null ? r.gpuLoad + '%' : null), ...(r.disks || []).map(x => box(x.n, x.t + ' °C')), box('Pamięć RAM', Math.round(r.ram) + '%'), ...(r.volts || []).map(v => box(v.n, v.v + ' V')), box('Bateria', r.bv ? (r.bv / 1000).toFixed(2) + ' V' : null)].filter(Boolean);
    }
    async function show(s, crashed) {
      view.replaceChildren(el('p', { class: 'hint' }, 'Odczytuję…'));
      try {
        const d = await call('monitor_read', { file: s.file, seconds: crashed ? 900 : 7200 }), c = el('canvas', { class: 'chart' }), rows = d.rows;
        if (!rows.length) { view.replaceChildren(el('p', { class: 'hint' }, 'Ten zapis jest pusty.')); return; }
        const notes = crashed ? analyzeLog(rows) : [], lastRow = rows[rows.length - 1];
        view.replaceChildren(el('div', { class: 'panel' }, el('h3', { 'data-notr': true }, crashed ? T('Ostatnie chwile przed awarią: {0}', when(d.last)) : `${when(d.start)} – ${when(d.last)}`),
          ...notes.map(f => el('div', { class: 'ev-find ev-' + f.level }, el('b', { 'data-notr': true }, T(f.title, ...f.args)), f.area ? el('p', {}, el('b', {}, AREA[f.area]), ': ', el('span', {}, HELP[f.area])) : null)),
          c, legend(), el('b', {}, 'Ostatni pomiar'), el('div', { class: 'bb-now', 'data-notr': true }, values(lastRow))));
        draw(c, rows, `${T('minuty')}: ${((d.last - rows[0].t) / 60).toFixed(0)} → 0`);
        if (crashed) ctx.note(notes.map(f => T(f.title, ...f.args)).join(' '));
      } catch (e) { view.replaceChildren(el('p', { class: 'err' }, errText(e))); }
    }
    async function refresh(first) {
      const d = await call('monitor_sessions'); running = d.running; btn.textContent = running ? '⏹ Zatrzymaj zapis' : '⏺ Rozpocznij zapis';
      const crash = d.sessions.find(s => s.crashed);
      found.replaceChildren(crash && first ? el('div', { class: 'ev-find ev-bad' }, el('b', { 'data-notr': true }, T('Znalazłem zapis urwany awarią: {0}', when(crash.last))), el('p', {}, el('button', { class: 'btn primary', onclick: () => show(crash, true) }, 'Pokaż ostatnie chwile'))) : '');
      if (crash && first) show(crash, true);
      list.replaceChildren(d.sessions.length ? el('details', {}, el('summary', { 'data-notr': true }, `${T('Zapisy')} (${d.sessions.length})`), el('div', { class: 'ev-rows' }, d.sessions.map(s => el('div', { class: 'bb-row' }, el('span', { 'data-notr': true }, when(s.start)), el('span', { 'data-notr': true }, span(s.last - s.start)), el('span', { class: s.crashed ? 'failc' : 'okc' }, s.live ? 'trwa' : s.crashed ? 'urwany awarią' : s.ended ? 'zakończony' : 'przerwany'), el('button', { class: 'btn small', onclick: () => show(s, s.crashed) }, 'Pokaż')))), el('button', { class: 'btn', onclick: async () => { if (confirm(T('Usunąć wszystkie zapisy?'))) { await call('monitor_delete'); view.replaceChildren(); refresh(false); } } }, 'Usuń zapisy')) : '');
    }
    async function toggle() {
      err.textContent = '';
      if (running) { btn.disabled = true; await call('monitor_stop'); return; }
      live.length = 0; running = true; btn.textContent = '⏹ Zatrzymaj zapis'; view.replaceChildren(); found.replaceChildren();
      call('monitor_start', { step: 2 }).then(r => { if (r.error) err.textContent = r.error; }, e => { err.textContent = errText(e); }).finally(() => { running = false; btn.disabled = false; refresh(false).catch(() => {}); });
    }
    ctx.el.append(el('div', { class: 'panel' }, el('h2', {}, 'Czarna skrzynka'),
      el('p', { class: 'hint' }, 'Włącz zapis i używaj komputera normalnie. Okno programu może być zminimalizowane, ale nie zamykaj go. Gdy komputer się zawiesi, uruchom go ponownie i otwórz ten test.'),
      el('div', { class: 'row' }, btn), err, now, chart, found, view, list,
      el('p', { class: 'hint' }, 'Windows nie pokazuje programom temperatury rdzeni ani napięć. Aby je zapisywać, uruchom obok bezpłatny LibreHardwareMonitor; HardCheck sam odczyta z niego dane.')));
    chart.hidden = true;
    try { un = await _T().event.listen('monitor-tick', e => { live.push(e.payload); if (live.length > 300) live.shift(); if (!now.isConnected) return; now.replaceChildren(...values(e.payload)); chart.hidden = false; draw(chart, live, `${T('ostatnie minuty')}: ${(live.length * 2 / 60).toFixed(0)}`); }); ctx.onCleanup(() => un && un()); } catch (e) { /* podgląd na żywo nie jest konieczny */ }
    await refresh(true);
  },
});
if (typeof module !== 'undefined') module.exports = { analyzeLog };
