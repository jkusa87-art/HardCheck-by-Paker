'use strict';
/* Moduły testów. Każdy moduł: {id, icon, title, desc, support(), run(ctx)}.
   support() zwraca null (OK) albo tekst z powodem niedostępności.
   ctx: el, wizard, end(status,note), onCleanup(fn), immersive(bool), fullscreen(), note(text) */

const hasMedia = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
const MEDIA_WHY = 'wymaga HTTPS (lub localhost) i przeglądarki z obsługą urządzeń multimedialnych';

const MODULES = [

/* ================= INFO ================= */
{
  id: 'info', icon: '🧾', title: 'Informacje o urządzeniu',
  desc: 'Model GPU (wykrywa podróbki), rdzenie, ekran, Hz, gamut, liczba kamer i mikrofonów.',
  async run(ctx) {
    const box = el('div', { class: 'panel' }, el('h2', {}, 'Informacje o urządzeniu'), el('p', { class: 'hint' }, 'Zbieram dane…'));
    ctx.el.append(box);
    const info = await collectInfo(true);
    const kv = el('div', { class: 'kv' });
    for (const [k, v] of Object.entries(info)) kv.append(el('span', {}, k), el('span', {}, String(v)));
    box.replaceChildren(
      el('h2', {}, 'Informacje o urządzeniu'),
      el('p', { class: 'hint' }, 'Porównaj z ogłoszeniem: czy procesor, karta graficzna i ekran zgadzają się z opisem? Przeglądarka zaokrągla RAM i nie widzi modelu dysku.'),
      kv
    );
  },
},

/* ================= MATRYCA ================= */
{
  id: 'screen', icon: '🖥️', title: 'Matryca (martwe piksele, plamy)',
  desc: 'Pełnoekranowe kolory, gradienty, szachownica i ghosting.',
  run(ctx) {
    const root = ctx.el;
    const steps = [
      { name: 'Czarny', bg: '#000' }, { name: 'Biały', bg: '#fff' },
      { name: 'Czerwony', bg: '#f00' }, { name: 'Zielony', bg: '#0f0' }, { name: 'Niebieski', bg: '#00f' },
      { name: 'Szary 50%', bg: '#808080' }, { name: 'Ciemny szary (plamy, bleeding)', bg: '#1a1a1a' },
      { name: 'Gradient szarości (pasy = banding)', bg: 'linear-gradient(90deg,#000,#fff)' },
      { name: 'Gradient kolorów', bg: 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)' },
      { name: 'Szachownica 1 px (ostrość, artefakty)', cls: 'checker' },
      { name: 'Ghosting (smugi za poruszającym się kwadratem)', bg: '#555', motion: true },
    ];
    let layer, label, idx = 0, finished = false, hideT;

    root.append(el('div', { class: 'panel center' },
      el('h2', {}, 'Test matrycy'),
      el('p', {}, 'Ekran przejdzie przez kolory na pełnym ekranie. Szukaj: martwych pikseli (jasnych lub ciemnych kropek), plam, smug, nierównego podświetlenia, pasów na gradientach.'),
      el('p', { class: 'hint' }, 'Dalej: dotknięcie / klik / spacja / →. Wstecz: ←. Zakończ: Esc.'),
      el('button', { class: 'btn primary big', onclick: start }, '▶ Start (pełny ekran)')
    ));

    function show(i) {
      idx = i;
      const s = steps[i];
      layer.replaceChildren(label);
      layer.className = 'screentest' + (s.cls ? ' ' + s.cls : '');
      layer.style.background = s.bg || '';
      if (s.motion) layer.append(el('div', { class: 'mover' }), el('div', { class: 'mover b' }), el('div', { class: 'ghosttxt' }, 'Jeśli za kwadratem ciągnie się smuga, matryca ma wolną reakcję.'));
      label.textContent = `${i + 1}/${steps.length}  ${s.name}`;
      label.style.opacity = 1;
      clearTimeout(hideT);
      hideT = setTimeout(() => (label.style.opacity = 0), 1800);
    }
    const next = () => (idx >= steps.length - 1 ? done() : show(idx + 1));
    const prev = () => idx > 0 && show(idx - 1);
    function onKey(e) {
      if (finished) return;
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
      else if (e.key === 'Escape') done();
    }
    function onFs() { if (!document.fullscreenElement && layer && !finished) done(); }
    function start() {
      root.replaceChildren();
      ctx.immersive(true);
      ctx.fullscreen();
      label = el('div', { class: 'stlabel' });
      layer = el('div', { class: 'screentest' }, label);
      root.append(layer); document.documentElement.dataset.pilot = 'off'; // strzałki zmieniają kolory
      layer.addEventListener('click', next);
      window.addEventListener('keydown', onKey);
      document.addEventListener('fullscreenchange', onFs);
      ctx.onCleanup(() => { delete document.documentElement.dataset.pilot; window.removeEventListener('keydown', onKey); document.removeEventListener('fullscreenchange', onFs); clearTimeout(hideT); });
      show(0);
    }
    function done() {
      if (finished) return;
      finished = true; delete document.documentElement.dataset.pilot;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      ctx.immersive(false);
      root.replaceChildren(el('div', { class: 'panel center' },
        el('h2', {}, 'Koniec testu matrycy'),
        el('p', {}, 'Czy widziałeś martwe piksele, plamy, smugi lub nierówne podświetlenie?'),
        el('p', { class: 'hint' }, 'Oceń poniżej. W notatce możesz opisać, gdzie jest wada.'),
        el('button', { class: 'btn', onclick: () => { finished = false; start(); } }, '↻ Powtórz test')
      ));
    }
  },
},

/* ================= DOTYK ================= */
{
  id: 'touch', icon: '👆', title: 'Dotyk ekranu',
  desc: 'Zamaluj całą siatkę palcem. Wielopunktowość, martwe strefy.',
  run(ctx) {
    if (!navigator.maxTouchPoints) ctx.note('Brak ekranu dotykowego (test myszą)');
    const wrap = el('div', { class: 'touchwrap' });
    const cv = el('canvas', { class: 'touchcv' });
    const txt = el('div', { class: 'txt' });
    const hud = el('div', { class: 'hud' }, txt, el('button', { class: 'btn small', onclick: () => ctx.fullscreen() }, '⛶ Pełny ekran'));
    wrap.append(cv, hud);
    ctx.el.append(wrap);

    const CELL = 64;
    let cols, rows, hit, count, total, maxActive = 0, ptype = '–';
    const ptrs = new Map();
    const colors = ['#4f8cff', '#f5b942', '#ff5d5d', '#b46bff', '#2ecfcf', '#ff7ac6'];
    let g;

    function setup() {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (!w || !h) return;
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / CELL); rows = Math.ceil(h / CELL);
      total = cols * rows; hit = new Uint8Array(total); count = 0; maxActive = 0;
      g.fillStyle = '#0a0e17'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#2b3956'; g.lineWidth = 1;
      for (let x = 0; x <= cols; x++) { g.beginPath(); g.moveTo(x * CELL + .5, 0); g.lineTo(x * CELL + .5, h); g.stroke(); }
      for (let y = 0; y <= rows; y++) { g.beginPath(); g.moveTo(0, y * CELL + .5); g.lineTo(w, y * CELL + .5); g.stroke(); }
      hudUpdate();
    }
    function mark(x, y) {
      const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
      if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return;
      const i = cy * cols + cx;
      if (hit[i]) return;
      hit[i] = 1; count++;
      g.fillStyle = 'rgba(46,204,113,.55)';
      g.fillRect(cx * CELL + 1, cy * CELL + 1, CELL - 1, CELL - 1);
    }
    function seg(p, x, y) {
      const dx = x - p.x, dy = y - p.y;
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (CELL / 3)));
      for (let k = 0; k <= n; k++) mark(p.x + (dx * k) / n, p.y + (dy * k) / n);
      g.strokeStyle = p.color; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(x, y); g.stroke();
    }
    function hudUpdate() {
      txt.textContent = `Pola: ${count}/${total} · teraz: ${ptrs.size} · max naraz: ${maxActive} · ${ptype}` + (count === total ? ' · ✅ cały ekran reaguje' : '');
    }
    const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      const [x, y] = pos(e);
      const p = { x, y, color: colors[e.pointerId % colors.length] };
      ptrs.set(e.pointerId, p); ptype = e.pointerType;
      maxActive = Math.max(maxActive, ptrs.size);
      seg(p, x, y); hudUpdate();
    });
    cv.addEventListener('pointermove', e => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      const [x, y] = pos(e);
      seg(p, x, y); p.x = x; p.y = y; hudUpdate();
    });
    const up = e => { ptrs.delete(e.pointerId); hudUpdate(); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', e => e.preventDefault());
    const ro = new ResizeObserver(() => setup());
    ro.observe(wrap);
    ctx.onCleanup(() => ro.disconnect());
  },
},

/* ================= KLAWIATURA ================= */
{
  id: 'keyboard', icon: '⌨️', title: 'Klawiatura',
  desc: 'Wciskaj klawisze, a te sprawdzone zaświecą się na zielono.',
  run(ctx) {
    const K = (c, l, w = 1) => [c, l || c, w];
    const F = Array.from({ length: 12 }, (_, i) => K('F' + (i + 1)));
    const letters = s => [...s].map(ch => K('Key' + ch, ch));
    const digits = [...'1234567890'].map(d => K('Digit' + d, d));
    const rows = [
      [K('Escape', 'Esc', 1.2), ...F],
      [K('Backquote', '`'), ...digits, K('Minus', '-'), K('Equal', '='), K('Backspace', '⌫', 2)],
      [K('Tab', 'Tab', 1.5), ...letters('QWERTYUIOP'), K('BracketLeft', '['), K('BracketRight', ']'), K('Backslash', '\\', 1.5)],
      [K('CapsLock', 'Caps', 1.8), ...letters('ASDFGHJKL'), K('Semicolon', ';'), K('Quote', "'"), K('Enter', 'Enter', 2.2)],
      [K('ShiftLeft', 'Shift', 2.3), ...letters('ZXCVBNM'), K('Comma', ','), K('Period', '.'), K('Slash', '/'), K('ShiftRight', 'Shift', 2.7)],
      [K('ControlLeft', 'Ctrl', 1.3), K('MetaLeft', '⌘/Win', 1.3), K('AltLeft', 'Alt', 1.3), K('Space', 'Spacja', 6), K('AltRight', 'Alt', 1.3), K('ContextMenu', 'Menu', 1.3), K('ControlRight', 'Ctrl', 1.3),
        K('ArrowLeft', '←'), K('ArrowUp', '↑'), K('ArrowDown', '↓'), K('ArrowRight', '→')],
    ];
    const extra = [
      ['PrintScreen', 'PrtSc'], ['ScrollLock', 'ScrLk'], ['Pause', 'Pause'], ['Insert', 'Ins'], ['Home', 'Home'], ['PageUp', 'PgUp'], ['Delete', 'Del'], ['End', 'End'], ['PageDown', 'PgDn'],
      ['IntlBackslash', '<>'], ['NumLock', 'Num'], ['NumpadDivide', 'N/'], ['NumpadMultiply', 'N*'], ['NumpadSubtract', 'N-'], ['NumpadAdd', 'N+'], ['NumpadEnter', 'NEnt'], ['NumpadDecimal', 'N.'],
      ...[...'0123456789'].map(d => ['Numpad' + d, 'N' + d]),
    ];
    const map = new Map();
    const mkKey = (code, label, w) => { const k = el('div', { class: 'key', style: `flex:${w} 1 0` }, label); (map.get(code) || map.set(code, []).get(code)).push(k); return k; };
    const kb = el('div', { class: 'kb' });
    for (const r of rows) kb.append(el('div', { class: 'kbrow' }, r.map(([c, l, w]) => mkKey(c, l, w))));
    const ex = el('div', { class: 'kbgroup' }, el('p', { class: 'hint' }, 'Dodatkowe klawisze (nie każdy laptop je ma):'), el('div', { class: 'kbrow' }, extra.map(([c, l]) => mkKey(c, l, 1))));
    const stat = el('p', { class: 'hint' });
    const unknown = el('p', { class: 'hint' });
    const mainCodes = rows.flat().map(r => r[0]);
    const pressed = new Set(), held = new Set();
    let maxHeld = 0;
    const upd = () => {
      const n = mainCodes.filter(c => pressed.has(c)).length;
      stat.textContent = `Sprawdzono ${n}/${mainCodes.length} klawiszy głównych · naraz wciśniętych max: ${maxHeld} (test ghostingu: wciśnij kilka naraz)`;
    };
    upd();
    ctx.el.append(el('div', { class: 'panel' }, el('p', { class: 'hint' }, 'Wciskaj po kolei każdy klawisz. Fn i niektóre klawisze multimedialne są niewidoczne dla przeglądarki.'), stat, kb, ex, unknown));

    const hitKey = (e, down) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      e.preventDefault();
      pressed.add(e.code);
      if (down) { held.add(e.code); maxHeld = Math.max(maxHeld, held.size); } else held.delete(e.code);
      const els = map.get(e.code);
      if (els) els.forEach(k => { k.classList.add('ok'); k.classList.toggle('down', down); });
      else unknown.textContent = 'Inny klawisz: ' + e.code + ' (' + e.key + ')';
      upd();
    };
    const kd = e => hitKey(e, true), ku = e => hitKey(e, false);
    window.addEventListener('keydown', kd, true);
    window.addEventListener('keyup', ku, true);
    ctx.onCleanup(() => { window.removeEventListener('keydown', kd, true); window.removeEventListener('keyup', ku, true); });
  },
},

/* ================= KAMERA ================= */
{
  id: 'camera', icon: '📷', title: 'Kamera',
  desc: 'Podgląd, rozdzielczość, FPS, przełączanie kamer, zdjęcie testowe.',
  support: () => (hasMedia() ? null : MEDIA_WHY),
  run(ctx) {
    const video = el('video', { class: 'cam', autoplay: true, playsinline: true, muted: true });
    video.muted = true;
    const info = el('p', { class: 'hint' }, 'Kliknij „Włącz kamerę”.');
    const shots = el('div', { class: 'thumbs' });
    let stream, cams = [], ci = 0;
    const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
    async function start(deviceId) {
      stop();
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: deviceId ? { exact: deviceId } : undefined, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        video.srcObject = stream;
        const t = stream.getVideoTracks()[0], s = t.getSettings();
        cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
        ci = Math.max(0, cams.findIndex(c => c.deviceId === s.deviceId));
        info.textContent = `${t.label || 'Kamera'} · ${s.width}×${s.height}${s.frameRate ? ' @ ' + Math.round(s.frameRate) + ' fps' : ''} · kamer: ${cams.length}`;
        sw.disabled = cams.length < 2; snap.disabled = false;
      } catch (e) {
        info.textContent = 'Błąd: ' + e.name + ' – ' + e.message;
        ctx.note('Kamera nie startuje: ' + e.name);
      }
    }
    const sw = el('button', { class: 'btn', disabled: true, onclick: () => start(cams[(ci + 1) % cams.length].deviceId) }, '🔄 Następna kamera');
    const snap = el('button', { class: 'btn', disabled: true, onclick: () => {
      if (!video.videoWidth) return;
      const c = el('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      shots.prepend(el('img', { src: c.toDataURL('image/jpeg', .85), alt: 'zdjęcie testowe' }));
    } }, '📸 Zdjęcie testowe');
    ctx.el.append(el('div', { class: 'panel' },
      el('div', { class: 'row' }, el('button', { class: 'btn primary', onclick: () => start() }, '▶ Włącz kamerę'), sw, snap),
      info, video,
      el('p', { class: 'hint' }, 'Sprawdź: ostrość, kolory, plamy lub zarysowania na obiektywie, szum w słabym świetle, czy działa tryb przedni i tylny.'),
      shots));
    ctx.onCleanup(stop);
  },
},

/* ================= MIKROFON ================= */
{
  id: 'mic', icon: '🎙️', title: 'Mikrofon',
  desc: 'Poziomomierz na żywo, nagranie 5 s i odsłuch.',
  support: () => (hasMedia() ? null : MEDIA_WHY),
  run(ctx) {
    const bar = el('i'), meter = el('div', { class: 'meter' }, bar);
    const readout = el('p', { class: 'mono' }, '—');
    const status = el('p', { class: 'hint' }, 'Kliknij „Włącz mikrofon” i powiedz coś.');
    const sel = el('select', { class: 'sel', hidden: true });
    const audio = el('audio', { controls: true, hidden: true });
    let stream, actx, an, buf, raf, peak = -100;

    function stopMic() {
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach(t => t.stop()); stream = null;
      actx?.close().catch(() => {}); actx = null;
    }
    async function startMic(deviceId) {
      stopMic(); peak = -100;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        actx = new (window.AudioContext || window.webkitAudioContext)();
        const src = actx.createMediaStreamSource(stream);
        an = actx.createAnalyser(); an.fftSize = 2048; src.connect(an);
        buf = new Float32Array(an.fftSize);
        const t = stream.getAudioTracks()[0];
        status.textContent = 'Aktywny: ' + (t.label || 'mikrofon');
        const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput');
        sel.replaceChildren(...devs.map(d => el('option', { value: d.deviceId, selected: d.deviceId === t.getSettings().deviceId }, d.label || 'Mikrofon')));
        sel.hidden = devs.length < 2;
        recBtn.disabled = false;
        loop();
      } catch (e) {
        status.textContent = 'Błąd: ' + e.name + ' – ' + e.message;
        ctx.note('Mikrofon nie działa: ' + e.name);
      }
    }
    function loop() {
      an.getFloatTimeDomainData(buf);
      let s = 0; for (const v of buf) s += v * v;
      const db = 20 * Math.log10(Math.sqrt(s / buf.length) || 1e-8);
      peak = Math.max(peak, db);
      bar.style.width = Math.max(0, Math.min(100, ((db + 80) / 80) * 100)) + '%';
      readout.textContent = `Poziom: ${fmt(db, 0)} dBFS · szczyt: ${fmt(peak, 0)} dBFS`;
      raf = requestAnimationFrame(loop);
    }
    sel.addEventListener('change', () => startMic(sel.value));
    const recBtn = el('button', { class: 'btn', disabled: true, onclick: () => {
      if (!stream) return;
      const chunks = [], mr = new MediaRecorder(stream);
      mr.ondataavailable = e => chunks.push(e.data);
      mr.onstop = () => {
        audio.src = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType }));
        audio.hidden = false; audio.play().catch(() => {});
        recBtn.disabled = false; recBtn.textContent = '⏺ Nagraj 5 s i odtwórz';
      };
      recBtn.disabled = true; recBtn.textContent = '⏺ Nagrywam…';
      mr.start(); setTimeout(() => mr.state !== 'inactive' && mr.stop(), 5000);
    } }, '⏺ Nagraj 5 s i odtwórz');
    ctx.el.append(el('div', { class: 'panel' },
      el('div', { class: 'row' }, el('button', { class: 'btn primary', onclick: () => startMic() }, '▶ Włącz mikrofon'), recBtn, el('button', { class: 'btn small', onclick: () => { peak = -100; } }, 'Reset szczytu')),
      status, sel, meter, readout, audio,
      el('p', { class: 'hint' }, 'Sprawdź: czy wskaźnik reaguje na głos, czy nagranie jest czyste (bez trzasków i szumu). Przy odsłuchu przez głośniki może pojawić się sprzężenie, ściszyć lub użyć słuchawek.')));
    ctx.onCleanup(stopMic);
  },
},

/* ================= GŁOŚNIKI ================= */
{
  id: 'speakers', icon: '🔊', title: 'Głośniki / słuchawki',
  desc: 'Ton lewy/prawy/oba, bas, przemiatanie 20 Hz–20 kHz, szum.',
  support: () => (window.AudioContext || window.webkitAudioContext ? null : 'brak Web Audio'),
  run(ctx) {
    let actx, node, gain, panner, raf;
    const vol = el('input', { type: 'range', min: 0, max: 100, value: 20, 'aria-label': 'Głośność' });
    const status = el('p', { class: 'mono' }, 'Cisza.');
    const gv = () => Math.pow(vol.value / 100, 2) * 0.5;
    vol.addEventListener('input', () => gain && (gain.gain.value = gv()));

    function ensure() {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      stopSound();
      gain = actx.createGain(); gain.gain.value = gv();
      panner = actx.createStereoPanner ? actx.createStereoPanner() : null;
      if (panner) { gain.connect(panner); panner.connect(actx.destination); } else gain.connect(actx.destination);
    }
    function stopSound() {
      cancelAnimationFrame(raf);
      try { node?.stop(); } catch (e) {}
      try { node?.disconnect(); gain?.disconnect(); panner?.disconnect(); } catch (e) {}
      node = null; status.textContent = 'Cisza.';
    }
    function tone(freq, pan, label) {
      ensure();
      node = actx.createOscillator(); node.type = 'sine'; node.frequency.value = freq;
      if (panner) panner.pan.value = pan;
      node.connect(gain); node.start();
      status.textContent = label;
    }
    function sweep() {
      ensure();
      const T = 15, t0 = actx.currentTime;
      node = actx.createOscillator(); node.type = 'sine';
      node.frequency.setValueAtTime(20, t0);
      node.frequency.exponentialRampToValueAtTime(20000, t0 + T);
      if (panner) panner.pan.value = 0;
      node.connect(gain); node.start(); node.stop(t0 + T + .1);
      const tick = () => {
        const t = actx.currentTime - t0;
        if (t >= T) { status.textContent = 'Koniec przemiatania.'; return; }
        status.textContent = `Przemiatanie: ${Math.round(20 * Math.pow(1000, t / T))} Hz`;
        raf = requestAnimationFrame(tick);
      };
      tick();
    }
    function noise() {
      ensure();
      const len = actx.sampleRate * 2, b = actx.createBuffer(1, len, actx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      node = actx.createBufferSource(); node.buffer = b; node.loop = true;
      if (panner) panner.pan.value = 0;
      node.connect(gain); node.start();
      status.textContent = 'Biały szum (obie strony)';
    }
    const B = (t, f, cls = 'btn') => el('button', { class: cls, onclick: f }, t);
    ctx.el.append(el('div', { class: 'panel' },
      el('p', { class: 'hint' }, '⚠ Zacznij od cichej głośności i podkręcaj powoli. Przemiatanie sięga bardzo wysokich i niskich tonów.'),
      el('label', {}, 'Głośność testu'), vol,
      el('div', { class: 'row', style: 'margin:10px 0' },
        B('◀ Lewy', () => tone(440, -1, 'Ton 440 Hz – tylko LEWY')),
        B('Oba', () => tone(440, 0, 'Ton 440 Hz – oba kanały')),
        B('Prawy ▶', () => tone(440, 1, 'Ton 440 Hz – tylko PRAWY')),
        B('Bas 60 Hz', () => tone(60, 0, 'Bas 60 Hz')),
        B('Wysoki 10 kHz', () => tone(10000, 0, 'Ton 10 kHz')),
        B('Sweep 20 Hz–20 kHz', sweep),
        B('Szum', noise),
        B('⏹ Stop', stopSound, 'btn fail')),
      status,
      el('p', { class: 'hint' }, 'Sprawdź: czy lewy i prawy kanał grają osobno (nie zamienione), brak trzasków, rezonansów i zniekształceń przy basie i na wysokich tonach.')));
    ctx.onCleanup(() => { stopSound(); actx?.close().catch(() => {}); });
  },
},

/* ================= BATERIA ================= */
{
  id: 'battery', icon: '🔋', title: 'Bateria i ładowanie',
  desc: 'Poziom, ładowanie, reakcja na podłączenie i odłączenie ładowarki.',
  support: () => ('getBattery' in navigator ? null : 'API baterii działa tylko w Chrome/Edge/Android. Zdrowie baterii (cykle, pojemność) dojdzie w aplikacji natywnej'),
  async run(ctx) {
    const big = el('div', { class: 'big-num' }, '…');
    const state = el('p', {});
    const logEl = el('pre', { class: 'mono' });
    const b = await navigator.getBattery();
    const log = [];
    const t = n => (Number.isFinite(n) ? Math.round(n / 60) + ' min' : '–');
    const render = () => {
      big.textContent = Math.round(b.level * 100) + '%';
      state.textContent = (b.charging ? '⚡ Ładuje się' : '🔋 Na baterii') + ' · do pełna: ' + (b.charging ? t(b.chargingTime) : '–') + ' · do rozładowania: ' + (!b.charging ? t(b.dischargingTime) : '–');
    };
    const add = m => { log.unshift(new Date().toLocaleTimeString('pl-PL') + '  ' + m); logEl.textContent = log.slice(0, 8).join('\n'); };
    const h = { chargingchange: () => { render(); add(b.charging ? 'Ładowarka PODŁĄCZONA' : 'Ładowarka ODŁĄCZONA'); }, levelchange: () => { render(); add('Poziom ' + Math.round(b.level * 100) + '%'); } };
    for (const [k, f] of Object.entries(h)) { b.addEventListener(k, f); ctx.onCleanup(() => b.removeEventListener(k, f)); }
    render();
    ctx.el.append(el('div', { class: 'panel' }, el('h2', {}, 'Bateria'), big, state,
      el('p', { class: 'hint' }, 'Podłącz i odłącz ładowarkę. Poniżej powinno pojawić się zdarzenie. Jeśli nie reaguje, sprawdź kabel, port lub zasilacz. Uwaga: komputery stacjonarne zgłaszają zawsze 100% i ładowanie.'),
      logEl));
  },
},

/* ================= CZUJNIKI ================= */
{
  id: 'sensors', icon: '🧭', title: 'Czujniki, wibracja, GPS',
  desc: 'Akcelerometr, żyroskop, orientacja, wibracja i lokalizacja (telefon/tablet).',
  run(ctx) {
    const out = el('pre', { class: 'mono' }, 'Kliknij „Włącz czujniki” i poruszaj urządzeniem.');
    const status = el('p', { class: 'hint' });
    let got = false, m = null, o = null;
    const f = (v, d = 2) => (v == null ? '–' : fmt(v, d));
    const render = () => {
      const a = m?.accelerationIncludingGravity || {}, r = m?.rotationRate || {};
      out.textContent =
        `Akcelerometr (m/s²):  x ${f(a.x)}  y ${f(a.y)}  z ${f(a.z)}\n` +
        `Żyroskop (°/s):       α ${f(r.alpha, 1)}  β ${f(r.beta, 1)}  γ ${f(r.gamma, 1)}\n` +
        `Orientacja (°):       α ${f(o?.alpha, 0)}  β ${f(o?.beta, 0)}  γ ${f(o?.gamma, 0)}`;
    };
    const onM = e => { got = true; m = e; render(); };
    const onO = e => { got = true; o = e; render(); };
    async function enable() {
      try {
        for (const D of [window.DeviceMotionEvent, window.DeviceOrientationEvent]) {
          if (D && typeof D.requestPermission === 'function') {
            const p = await D.requestPermission();
            if (p !== 'granted') { status.textContent = 'Odmówiono dostępu do czujników.'; return; }
          }
        }
      } catch (e) { status.textContent = 'Błąd: ' + e.message; return; }
      window.addEventListener('devicemotion', onM);
      window.addEventListener('deviceorientation', onO);
      ctx.onCleanup(() => { window.removeEventListener('devicemotion', onM); window.removeEventListener('deviceorientation', onO); });
      status.textContent = 'Nasłuchuję…';
      setTimeout(() => { if (!got) { status.textContent = 'Brak danych z czujników. Urządzenie ich nie ma (np. laptop) albo przeglądarka je blokuje.'; ctx.note('Brak odczytów z czujników'); } else status.textContent = 'Czujniki działają. Leżące płasko urządzenie: z ≈ 9,8 m/s².'; }, 2000);
    }
    const gps = el('p', { class: 'hint' });
    ctx.el.append(el('div', { class: 'panel' },
      el('div', { class: 'row' },
        el('button', { class: 'btn primary', onclick: enable }, '▶ Włącz czujniki'),
        el('button', { class: 'btn', onclick: () => { if (navigator.vibrate) { navigator.vibrate([200, 100, 200]); toast('Wibracja wysłana. Czy ją poczułeś?'); } else toast('Ta przeglądarka nie obsługuje wibracji (np. iPhone, komputer).', 4000); } }, '📳 Wibracja'),
        el('button', { class: 'btn', onclick: () => {
          if (!navigator.geolocation) { gps.textContent = 'Brak geolokalizacji.'; return; }
          gps.textContent = 'Szukam pozycji…';
          navigator.geolocation.getCurrentPosition(p => { gps.textContent = `Pozycja odebrana ✓ (dokładność ±${Math.round(p.coords.accuracy)} m). Współrzędne nie są zapisywane.`; }, e => { gps.textContent = 'Błąd GPS: ' + e.message; }, { enableHighAccuracy: true, timeout: 15000 });
        } }, '📍 GPS')),
      status, out, gps));
  },
},

/* ================= CPU ================= */
{
  id: 'cpu', icon: '🧠', title: 'Procesor (obciążenie, throttling)',
  desc: 'Obciążenie wszystkich rdzeni i wykres wydajności w czasie.',
  support: () => (window.Worker ? null : 'brak Web Workers'),
  run(ctx) {
    const cores = navigator.hardwareConcurrency || 4;
    const dur = el('select', { class: 'sel' }, [15, 30, 60, 120].map(s => el('option', { value: s, selected: s === 30 }, s + ' s')));
    const thr = el('select', { class: 'sel' },
      el('option', { value: 1 }, '1 wątek (wydajność 1 rdzenia)'),
      el('option', { value: Math.max(1, Math.floor(cores / 2)) }, `${Math.max(1, Math.floor(cores / 2))} wątków (połowa)`),
      el('option', { value: cores, selected: true }, `${cores} wątków (wszystkie)`));
    const cv = el('canvas', { class: 'chart' });
    const status = el('p', { class: 'mono' }, 'Gotowy.');
    const result = el('p', {});
    const btn = el('button', { class: 'btn primary', onclick: run }, '▶ Start');
    let workers = [], timer, running = false;
    const code = `onmessage=e=>{ if(e.data==='stop'){ close(); return; }
      let x=1.0001; const loop=()=>{ const end=performance.now()+150; let c=0;
        while(performance.now()<end){ for(let i=0;i<20000;i++){ x=Math.sin(x)*Math.cos(x)+Math.sqrt(x*x+1.0000001); } c+=20000; }
        postMessage(c); setTimeout(loop,0); }; loop(); };`;
    function stop() {
      clearInterval(timer); running = false;
      workers.forEach(w => { try { w.postMessage('stop'); w.terminate(); } catch (e) {} });
      workers = []; btn.textContent = '▶ Start';
    }
    function run() {
      if (running) { stop(); status.textContent = 'Przerwano.'; return; }
      running = true; btn.textContent = '⏹ Stop'; result.textContent = '';
      const n = +thr.value, total = +dur.value;
      let bucket = 0; const series = []; let elapsed = 0;
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      for (let i = 0; i < n; i++) {
        const w = new Worker(url);
        w.onmessage = e => { bucket += e.data; };
        w.postMessage('go'); workers.push(w);
      }
      timer = setInterval(() => {
        elapsed++;
        series.push(bucket / 1e6); bucket = 0;
        drawChart(cv, [{ data: series, color: '#f5b942' }], { xLabel: 'czas (s) → Mops/s (więcej = lepiej)' });
        status.textContent = `${elapsed}/${total} s · ${fmt(series[series.length - 1], 0)} Mops/s · wątki: ${n}`;
        if (elapsed >= total) {
          stop();
          const k = Math.min(3, Math.floor(series.length / 3));
          const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
          const first = avg(series.slice(1, 1 + k)), last = avg(series.slice(-k));
          const drop = ((first - last) / first) * 100;
          const mean = avg(series.slice(1));
          const bad = drop > 15;
          result.className = bad ? 'warnc' : 'okc';
          result.textContent = `Średnio ${fmt(mean, 0)} Mops/s. Spadek wydajności w trakcie testu: ${fmt(drop, 0)}%. ` + (bad ? '⚠ Procesor zwalnia pod obciążeniem (throttling: przegrzewanie lub słabe chłodzenie/zasilanie).' : '✓ Wydajność stabilna.');
          ctx.note(`CPU: ${fmt(mean, 0)} Mops/s, spadek ${fmt(drop, 0)}%` + (bad ? ' (throttling)' : ''));
        }
      }, 1000);
    }
    ctx.el.append(el('div', { class: 'panel' },
      el('p', { class: 'hint' }, `Wykryte rdzenie logiczne: ${cores}. Test mocno obciąża procesor. Na laptopie podłącz ładowarkę, a podczas testu dotknij obudowy i posłuchaj wentylatorów. Wynik porównuj z tym samym modelem, nie z innymi.`),
      el('div', { class: 'row' }, el('label', {}, 'Czas: '), dur, thr, btn),
      cv, status, result));
    ctx.onCleanup(stop);
  },
},

/* ================= GPU ================= */
{
  id: 'gpu', icon: '🎮', title: 'Karta graficzna (obciążenie, artefakty)',
  desc: 'Pełne obciążenie karty, wydajność w czasie, wykrywanie błędów obliczeń, a w programie także temperatura.',
  support: () => (gpuInfo() ? null : 'WebGL niedostępny'),
  run(ctx) {
    const T = (...a) => (window.T ? window.T(...a) : a[0].replace(/\{(\d)\}/g, (m, n) => a[+n + 1]));
    const g0 = gpuInfo();
    const sw = isSoftwareGPU(g0.renderer);
    const native = !!(window.__TAURI__ && window.__TAURI__.core);
    const dur = el('select', { class: 'sel', 'aria-label': 'Czas testu' }, [[30, '30 s'], [60, '1 min'], [180, '3 min'], [600, '10 min'], [1800, '30 min']].map(([s, t]) => el('option', { value: s, selected: s === 60 }, t)));
    const cv = el('canvas', { style: 'width:100%;height:220px;background:#000;border-radius:10px;display:block' });
    const chart = el('canvas', { class: 'chart' }), heat = el('canvas', { class: 'chart', style: 'margin-top:8px' });
    heat.hidden = true;
    const status = el('p', { class: 'mono', 'data-notr': true }, T('Gotowy.'));
    const result = el('div', {});
    const btn = el('button', { class: 'btn primary', onclick: toggle }, '▶ Start');
    let raf, running = false, gl = null;

    function toggle() { running ? stop(T('Przerwano.')) : start(); }
    function stop(msg) { running = false; cancelAnimationFrame(raf); btn.textContent = '▶ Start'; dur.disabled = false; if (msg) status.textContent = msg; }
    function say(cls, lines) { result.replaceChildren(...lines.filter(Boolean).map((t, i) => el('p', { class: i ? '' : cls, 'data-notr': true }, t))); }
    function start() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr);
      gl = gl || cv.getContext('webgl', { antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      if (!gl || gl.isContextLost()) { gl = null; status.textContent = T('Nie udało się utworzyć kontekstu WebGL.'); return; }
      const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const prog = gl.createProgram();
      gl.attachShader(prog, mk(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
      gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, `precision highp float;uniform float t;uniform vec2 r;
        void main(){ vec2 p=gl_FragCoord.xy/r; vec2 z=p*2.0-1.0; float a=0.0;
          for(int i=0;i<300;i++){ z=vec2(sin(z.y*1.3+t),cos(z.x*1.7-t))*1.1+p*0.5; a+=sin(dot(z,z)+float(i)*0.1); }
          a=a/300.0; gl_FragColor=vec4(0.5+0.5*sin(a*6.0),0.5+0.5*sin(a*6.0+2.1+p.x),0.5+0.5*sin(a*6.0+4.2+p.y),1.0); }`));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { status.textContent = 'Shader: ' + gl.getProgramInfoLog(prog); return; }
      gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const uT = gl.getUniformLocation(prog, 't'), uR = gl.getUniformLocation(prog, 'r');
      /* Kontrola obliczeń: ten sam obraz 256×256 liczony co sekundę musi wyjść identyczny co do bajtu. */
      const N = 256, tex = gl.createTexture(), fb = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const probe = () => { const out = new Uint8Array(N * N * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, N, N); gl.uniform2f(uR, N, N); gl.uniform1f(uT, 1.25); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return out; };
      const ref = probe();
      const px = new Uint8Array(4);
      cv.addEventListener('webglcontextlost', e => {
        e.preventDefault(); gl = null; if (!running) return; stop(T('Przerwano.'));
        say('failc', [T('Karta graficzna przestała odpowiadać. Sterownik ją zresetował.'), T('Powodem bywa przegrzanie, za słabe zasilanie, podkręcanie albo uszkodzona karta. Powtórz test po wyczyszczeniu chłodzenia.')]); ctx.note(T('Karta graficzna przestała odpowiadać. Sterownik ją zresetował.'));
      }, { once: true });

      running = true; dur.disabled = true; btn.textContent = '⏹ Stop'; result.replaceChildren();
      const total = +dur.value, series = [], temps = [], fans = []; let passes = 1, errors = 0, bad = 0, seconds = 0, drawn = 0, frames = 0;
      const t0 = performance.now(); let last = t0;
      const readHeat = async () => {
        if (!native) return;
        try {
          const list = (await window.__TAURI__.core.invoke('gpu_state')).filter(x => x.tempC != null); if (!list.length || !running) return;
          const key = g0.renderer.toLowerCase(), one = list.find(x => key.includes(x.name.toLowerCase())) || list.reduce((a, b) => (b.tempC > a.tempC ? b : a));
          temps.push(one.tempC); if (one.fanRpm) fans.push(one.fanRpm); heat.hidden = false;
          drawChart(heat, [{ data: temps, color: '#ff7a45' }], { xLabel: T('czas (s) → temperatura karty (°C)') });
          if (one.tempC >= 95) { stop(); finish(T('Test zatrzymany: karta osiągnęła {0} °C.', Math.round(one.tempC))); }
        } catch (e) { /* bez temperatury test działa dalej */ }
      };
      const frame = now => {
        if (!running || !gl) return;
        gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(uR, cv.width, cv.height);
        for (let i = 0; i < passes; i++) { gl.uniform1f(uT, (now - t0) / 1000 + i * 0.01); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // czekamy na kartę, więc kolejka nie rośnie
        frames++; drawn += passes;
        if (now - last >= 1000) {
          const span = (now - last) / 1000, fps = frames / span; seconds = Math.round((now - t0) / 1000);
          const speed = drawn / span * cv.width * cv.height * 300 / 1e9; frames = drawn = 0; last = now;
          if (seconds > 4) series.push(speed); // pierwsze sekundy służą do dobrania obciążenia
          if (fps > 45) passes = Math.min(4000, Math.ceil(passes * (fps > 55 ? 1.8 : 1.2))); else if (fps < 15) passes = Math.max(1, Math.floor(passes / 1.5));
          const got = probe(); let diff = 0; for (let i = 0; i < got.length; i++) if (got[i] !== ref[i]) diff++;
          if (diff) { bad++; errors += diff; }
          readHeat();
          drawChart(chart, [{ data: series, color: '#4f8cff' }], { xLabel: T('czas (s) → miliardy obliczeń na sekundę') });
          status.textContent = [`${seconds}/${total} s`, `${fmt(speed, 1)} G/s`, `${fmt(fps, 0)} FPS`, temps.length ? `${Math.round(temps[temps.length - 1])} °C` : '', fans.length ? `${fans[fans.length - 1]} RPM` : '', bad ? T('błędy obliczeń: {0}', bad) : ''].filter(Boolean).join(' · ');
          if (seconds >= total) { stop(); finish(); return; }
        }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      function finish(why) {
        const avg = a => a.reduce((s, v) => s + v, 0) / (a.length || 1), k = Math.max(1, Math.min(10, Math.floor(series.length / 4)));
        const first = avg(series.slice(0, k)), end = avg(series.slice(-k)), drop = first ? (first - end) / first * 100 : 0, top = temps.length ? Math.max(...temps) : null;
        const slow = drop > 15, hot = top != null && top >= 87;
        say(bad || why ? 'failc' : slow || hot ? 'warnc' : 'okc', [
          bad ? T('Karta pomyliła się w obliczeniach ({0} razy). To objaw uszkodzonej karty, pamięci karty albo zbyt mocnego podkręcenia.', bad) : why || (slow ? T('Karta zwalnia pod obciążeniem: o {0}%.', fmt(drop, 0)) : hot ? T('Karta mocno się grzeje.') : T('Karta działa stabilnie, bez błędów obliczeń.')),
          bad && why ? why : '', [`${fmt(avg(series), 1)} G/s`, T('spadek {0}%', fmt(Math.max(0, drop), 0)), top != null ? T('najwyższa temperatura {0} °C', Math.round(top)) : ''].filter(Boolean).join(' · '),
          slow || hot ? T('Wyczyść chłodzenie z kurzu, sprawdź wentylatory i wymień pastę.') : '', T('Jeśli widziałeś pasy, błyski lub zniekształcenia, oceń „Problem”.')]);
        ctx.note([bad ? T('błędy obliczeń: {0}', bad) : '', T('spadek {0}%', fmt(Math.max(0, drop), 0)), top != null ? `${Math.round(top)} °C` : ''].filter(Boolean).join(', '));
      }
    }
    ctx.el.append(el('div', { class: 'panel' },
      el('p', {}, el('b', {}, 'GPU: '), `${g0.renderer} (${g0.vendor})`),
      sw ? el('p', { class: 'failc' }, '⚠ To render programowy (bez akceleracji sprzętowej). Sterownik GPU nie działa albo przeglądarka go wyłączyła.') : null,
      el('p', { class: 'hint' }, 'Test sam dobiera obciążenie i co sekundę sprawdza, czy karta liczy bez błędów. Obserwuj obraz: pasy, migotanie albo kolorowe plamy to też objaw uszkodzenia. W laptopie podłącz ładowarkę.'),
      el('div', { class: 'row' }, el('label', {}, 'Czas: '), dur, btn),
      cv, chart, heat, status, result));
    ctx.onCleanup(() => { stop(); gl?.getExtension('WEBGL_lose_context')?.loseContext(); });
  },
},

/* ================= PAMIĘĆ MASOWA ================= */
{
  id: 'storage', icon: '💽', title: 'Szybkość zapisu (orientacyjnie)',
  desc: 'Zapis i odczyt 128 MB w pamięci przeglądarki, jako szybki sygnał, że dysk nie jest wolny.',
  support: () => (navigator.storage?.getDirectory && window.FileSystemFileHandle && 'createWritable' in FileSystemFileHandle.prototype ? null : 'wymaga Chrome/Edge (Origin Private File System)'),
  run(ctx) {
    const status = el('p', { class: 'mono' }, 'Gotowy.');
    const result = el('p', {});
    const btn = el('button', { class: 'btn primary', onclick: run }, '▶ Start');
    let busy = false;
    async function run() {
      if (busy) return; busy = true; btn.disabled = true; result.textContent = '';
      const MB = 4, N = 32, name = 'hardcheck-speed.bin';
      let root;
      try {
        root = await navigator.storage.getDirectory();
        const chunk = new Uint8Array(MB * 1024 * 1024);
        for (let o = 0; o < chunk.length; o += 65536) crypto.getRandomValues(chunk.subarray(o, o + 65536));
        status.textContent = 'Zapis…';
        const fh = await root.getFileHandle(name, { create: true });
        let t0 = performance.now();
        const w = await fh.createWritable();
        for (let i = 0; i < N; i++) { await w.write(chunk); status.textContent = `Zapis… ${i + 1}/${N}`; }
        await w.close();
        const wSpeed = (MB * N) / ((performance.now() - t0) / 1000);
        status.textContent = 'Odczyt…';
        t0 = performance.now();
        const f = await fh.getFile();
        let read = 0;
        const rd = f.stream().getReader();
        for (;;) { const { done, value } = await rd.read(); if (done) break; read += value.length; }
        const rSpeed = read / 1048576 / ((performance.now() - t0) / 1000);
        await root.removeEntry(name);
        status.textContent = 'Gotowe.';
        const slow = wSpeed < 40;
        result.className = slow ? 'warnc' : 'okc';
        result.textContent = `Zapis: ${fmt(wSpeed, 0)} MB/s · odczyt: ${fmt(rSpeed, 0)} MB/s. ` + (slow ? '⚠ Wolno, to może być stary HDD, przepełniony lub uszkodzony nośnik.' : '✓ Wynik w normie dla SSD/eMMC.') + ' (Odczyt może pochodzić z pamięci podręcznej systemu.)';
        ctx.note(`Zapis ${fmt(wSpeed, 0)} MB/s, odczyt ${fmt(rSpeed, 0)} MB/s`);
      } catch (e) {
        status.textContent = 'Błąd: ' + e.name + ' – ' + e.message;
        try { await root?.removeEntry(name); } catch (_) {}
      } finally { busy = false; btn.disabled = false; }
    }
    ctx.el.append(el('div', { class: 'panel' },
      el('p', { class: 'hint' }, 'To tylko przybliżenie. Przeglądarka nie widzi modelu dysku ani SMART. Pełny test SMART i ciągłego zapisu będzie w wersji desktop.'),
      btn, status, result));
  },
},

/* ================= SIEĆ ================= */
{
  id: 'net', icon: '📶', title: 'Internet / Wi-Fi',
  desc: 'Ping, pobieranie i wysyłanie (serwery Cloudflare). Sprawdza kartę Wi-Fi/LAN.',
  run(ctx) {
    const status = el('p', { class: 'mono' }, 'Gotowy.');
    const result = el('p', {});
    const btn = el('button', { class: 'btn primary', onclick: run }, '▶ Start');
    const base = 'https://speed.cloudflare.com/';
    let busy = false, abort;
    async function run() {
      if (busy) return; busy = true; btn.disabled = true; result.textContent = '';
      abort = new AbortController();
      try {
        status.textContent = 'Ping…';
        const pings = [];
        for (let i = 0; i < 6; i++) { const t = performance.now(); await fetch(base + '__down?bytes=0&r=' + Math.random(), { cache: 'no-store', signal: abort.signal }); pings.push(performance.now() - t); }
        pings.shift(); pings.sort((a, b) => a - b);
        const ping = pings[Math.floor(pings.length / 2)];
        status.textContent = `Ping ${fmt(ping, 0)} ms. Pobieranie…`;
        let t0 = performance.now(), got = 0;
        const res = await fetch(base + '__down?bytes=30000000&r=' + Math.random(), { cache: 'no-store', signal: abort.signal });
        const rd = res.body.getReader();
        for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; status.textContent = `Pobieranie… ${fmt(((got * 8) / 1e6) / ((performance.now() - t0) / 1000), 0)} Mb/s`; }
        const down = ((got * 8) / 1e6) / ((performance.now() - t0) / 1000);
        status.textContent = 'Wysyłanie…';
        t0 = performance.now();
        const body = new Uint8Array(8 * 1024 * 1024);
        await fetch(base + '__up', { method: 'POST', body, cache: 'no-store', signal: abort.signal });
        const up = ((body.length * 8) / 1e6) / ((performance.now() - t0) / 1000);
        status.textContent = 'Gotowe.';
        result.textContent = `Ping: ${fmt(ping, 0)} ms · pobieranie: ${fmt(down, 0)} Mb/s · wysyłanie: ${fmt(up, 0)} Mb/s`;
        result.className = 'okc';
        ctx.note(`Ping ${fmt(ping, 0)} ms, ↓${fmt(down, 0)} ↑${fmt(up, 0)} Mb/s`);
      } catch (e) {
        status.textContent = 'Błąd: ' + (e.name === 'AbortError' ? 'przerwano' : 'brak połączenia lub blokada serwera testowego (' + e.message + ')');
      } finally { busy = false; btn.disabled = false; }
    }
    ctx.el.append(el('div', { class: 'panel' },
      el('p', { class: 'hint' }, 'Połącz się z Wi-Fi, w którym chcesz sprawdzić sprzęt. Test pobiera ok. 30 MB i wysyła 8 MB do serwerów speed.cloudflare.com. To jedyny test, który coś wysyła do internetu. Zasięg i standard Wi-Fi (np. Wi-Fi 6) widać dopiero w aplikacji natywnej.'),
      btn, status, result));
    ctx.onCleanup(() => abort?.abort());
  },
},

];
