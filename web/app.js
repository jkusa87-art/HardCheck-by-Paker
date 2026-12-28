'use strict';
/* Rdzeń aplikacji: ekran główny, scena testu, kreator, raport */

const STORE = 'hardcheck.results.v1';
let results = {};
try { results = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) {}
const saveResults = () => { try { localStorage.setItem(STORE, JSON.stringify(results)); } catch (e) {} };

const selected = new Set(MODULES.map(m => m.id));
/* ikony modułów (rodzina Paker): id modułu → plik w img/ */
const ICONS = {
  info: 'info', screen: 'screen', touch: 'touch', keyboard: 'keyboard', camera: 'camera', mic: 'mic', speakers: 'speakers',
  battery: 'battery', sensors: 'sensors', cpu: 'cpu', gpu: 'gpu', storage: 'storage', net: 'net',
  n_specs: 'spec', n_disks: 'smart', n_battery: 'battery', n_ports: 'ports', n_cpu: 'cpu', n_events: 'info', n_blackbox: 'cpu', n_diskspeed: 'storage'
};

const STATUS = {
  ok: { icon: '✓', label: 'Działa', cls: 'ok' },
  fail: { icon: '✗', label: 'Problem', cls: 'fail' },
  skip: { icon: '–', label: 'Pominięto', cls: 'skip' },
  na: { icon: '∅', label: 'Niedostępne', cls: 'na' },
};

const stage = $('#stage');
const stageBody = $('#stageBody');

/* ---------- widoki ---------- */
function showView(name) {
  $('#home').hidden = name !== 'home';
  $('#report').hidden = name !== 'report';
  window.scrollTo(0, 0);
}

/* ---------- ekran główny ---------- */
function updateRunBtn() {
  $('#runAll').textContent = `▶ Testuj cały sprzęt (${selected.size})`;
  $('#runAll').disabled = selected.size === 0;
}

function renderHome() {
  const grid = $('#grid');
  grid.replaceChildren();
  for (const m of MODULES) {
    const why = m.support ? m.support() : null;
    const r = results[m.id];
    const cb = el('input', { type: 'checkbox', 'aria-label': 'Uwzględnij w pełnym teście: ' + m.title });
    cb.checked = selected.has(m.id) && !why;
    cb.disabled = !!why;
    cb.addEventListener('change', () => {
      cb.checked ? selected.add(m.id) : selected.delete(m.id);
      updateRunBtn();
    });
    if (why) selected.delete(m.id);
    grid.append(
      el('div', { class: 'card' + (why ? ' disabled' : '') },
        el('label', { class: 'pick', title: 'Uwzględnij w pełnym teście' }, cb),
        el('button', { class: 'cardbtn', onclick: () => runSingle(m) },
          ICONS[m.id] ? el('img', { class: 'cico', src: 'img/' + ICONS[m.id] + '.webp', alt: '', width: 598, height: 186, loading: 'lazy' }) : el('span', { class: 'ico' }, m.icon),
          el('b', {}, m.title),
          el('small', {}, why ? 'Niedostępne tutaj: ' + why : m.desc),
          r ? el('span', { class: 'badge ' + STATUS[r.status].cls }, STATUS[r.status].icon + ' ' + STATUS[r.status].label) : null
        )
      )
    );
  }
  updateRunBtn();
}

/* ---------- scena testu ---------- */
function runModule(mod, { wizard = false, index = 0, total = 1 } = {}) {
  return new Promise(resolve => {
    const cleanups = [];
    let ended = false;
    stageBody.replaceChildren();
    stage.classList.remove('immersive');
    stage.hidden = false;
    document.body.classList.add('staged');
    $('#stageTitle').textContent = mod.icon + ' ' + (window.T ? window.T(mod.title) : mod.title);
    $('#stageStep').textContent = wizard ? `${index + 1}/${total}` : '';
    $('#noteInput').value = '';
    $('#vSkip').textContent = wizard ? 'Pomiń' : 'Zamknij bez oceny';

    const end = (status, note) => {
      if (ended) return;
      ended = true;
      cleanups.reverse().forEach(f => { try { f(); } catch (e) {} });
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      stage.hidden = true;
      stage.classList.remove('immersive');
      stageBody.replaceChildren();
      document.body.classList.remove('staged');
      if (status) {
        results[mod.id] = { status, note: note || '', time: Date.now() };
        saveResults();
      }
      resolve({ status, aborted: !status });
    };
    const ctx = {
      el: stageBody,
      wizard,
      end,
      onCleanup: f => cleanups.push(f),
      immersive: on => stage.classList.toggle('immersive', !!on),
      fullscreen: () => { try { stage.requestFullscreen?.().catch(() => {}); } catch (e) {} },
      note: t => { $('#noteInput').value = t || ''; },
    };
    const val = () => $('#noteInput').value.trim();
    $('#stageClose').onclick = () => end(null);
    $('#vOk').onclick = () => end('ok', val());
    $('#vFail').onclick = () => end('fail', val());
    $('#vSkip').onclick = () => end(wizard ? 'skip' : null, val());

    const fail = e => {
      console.error(e);
      stageBody.append(el('p', { class: 'err' }, 'Błąd modułu: ' + (e && e.message ? e.message : e)));
    };
    try { Promise.resolve(mod.run(ctx)).catch(fail); } catch (e) { fail(e); }
  });
}

async function runSingle(mod) {
  const why = mod.support ? mod.support() : null;
  if (why) { toast(why, 4500); return; }
  await runModule(mod);
  renderHome();
}

async function runWizard() {
  const list = MODULES.filter(m => selected.has(m.id));
  if (!list.length) { toast('Zaznacz przynajmniej jeden test.'); return; }
  let done = 0, aborted = false;
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const why = m.support ? m.support() : null;
    if (why) { results[m.id] = { status: 'na', note: why, time: Date.now() }; saveResults(); continue; }
    const r = await runModule(m, { wizard: true, index: i, total: list.length });
    if (r.aborted) { aborted = true; break; }
    done++;
  }
  renderHome();
  if (done && !aborted) showReport();
}

/* ---------- raport ---------- */
function counts() {
  const c = { ok: 0, fail: 0, skip: 0, na: 0 };
  for (const m of MODULES) if (results[m.id]) c[results[m.id].status]++;
  return c;
}

async function reportText() {
  const info = await collectInfo();
  const L = [], t = window.T || (x => x);
  L.push(t('Test Sprzętu') + ' – ' + t('Raport z testu'));
  L.push(t('Data: {0}', new Date().toLocaleString(document.documentElement.lang)));
  L.push('');
  for (const m of MODULES) {
    const r = results[m.id];
    if (!r) continue;
    L.push(`${STATUS[r.status].icon} ${t(m.title)}: ${t(STATUS[r.status].label)}${r.note ? ' – ' + r.note : ''}`);
  }
  L.push('');
  L.push(t('Informacje o urządzeniu:'));
  for (const [k, v] of Object.entries(info)) L.push(`- ${t(k)}: ${t(String(v))}`);
  return L.join('\n');
}

async function showReport() {
  showView('report');
  const c = counts();
  $('#repSummary').replaceChildren(
    el('span', { class: 'pill ok' }, `✓ Działa: ${c.ok}`),
    el('span', { class: 'pill fail' }, `✗ Problemy: ${c.fail}`),
    el('span', { class: 'pill' }, `– Pominięte/niedostępne: ${c.skip + c.na}`)
  );
  const tbl = el('table', { class: 'rep' }, el('tr', {}, el('th', {}, 'Test'), el('th', {}, 'Wynik'), el('th', {}, 'Notatka')));
  let any = false;
  for (const m of MODULES) {
    const r = results[m.id];
    if (!r) continue;
    any = true;
    tbl.append(el('tr', {},
      el('td', {}, m.icon + ' ', m.title),
      el('td', { class: 'st-' + r.status }, STATUS[r.status].icon + ' ' + STATUS[r.status].label),
      el('td', {}, r.note || '')
    ));
  }
  $('#repTable').replaceChildren(any ? tbl : el('p', { class: 'hint' }, 'Brak wyników. Uruchom test, a pojawią się tutaj.'));
  const info = await collectInfo();
  const kv = $('#repInfo');
  kv.replaceChildren();
  for (const [k, v] of Object.entries(info)) kv.append(el('span', {}, k), el('span', {}, String(v)));
}

/* ---------- zdarzenia ---------- */
$('#runAll').addEventListener('click', runWizard);
$('#selAll').addEventListener('click', () => { MODULES.forEach(m => { if (!(m.support && m.support())) selected.add(m.id); }); renderHome(); });
$('#selNone').addEventListener('click', () => { selected.clear(); renderHome(); });
$('#openReport').addEventListener('click', showReport);
$('#repBack').addEventListener('click', () => showView('home'));
$('#repCopy').addEventListener('click', async () => {
  const t = await reportText();
  try { await navigator.clipboard.writeText(t); toast('Skopiowano raport do schowka'); }
  catch (e) { toast('Nie udało się skopiować (przeglądarka zablokowała schowek)'); }
});
$('#repJson').addEventListener('click', async () => {
  const data = { app: 'HardCheck', date: new Date().toISOString(), results, info: await collectInfo() };
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: 'hardcheck-raport.json' });
  document.body.append(a); a.click(); a.remove();
});
$('#repPrint').addEventListener('click', () => window.print());
$('#repClear').addEventListener('click', () => {
  if (!confirm('Na pewno usunąć wszystkie zapisane wyniki?')) return;
  results = {}; saveResults(); renderHome(); showReport();
});

renderHome();

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.__TAURI__) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
