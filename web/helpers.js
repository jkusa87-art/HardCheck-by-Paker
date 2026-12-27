'use strict';
/* Małe narzędzia wspólne dla aplikacji i modułów */

const $ = (s, r = document) => r.querySelector(s);

function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(kid));
  return e;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const fmt = (n, d = 1) => (Number.isFinite(n) ? Number(n).toFixed(d) : '–');

function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

/* Prosty wykres liniowy na <canvas>. series: [{data:[...], color, label}] */
function drawChart(canvas, series, opts = {}) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const all = series.flatMap(s => s.data).filter(Number.isFinite);
  if (!all.length) return;
  const min = opts.min ?? 0;
  const max = opts.max ?? (Math.max(...all) * 1.15 || 1);
  const padL = 44, padR = 8, padT = 8, padB = 18;
  const X = (i, n) => padL + (n <= 1 ? 0 : (i / (n - 1)) * (w - padL - padR));
  const Y = v => padT + (1 - (v - min) / (max - min || 1)) * (h - padT - padB);
  c.font = '11px system-ui';
  c.fillStyle = '#93a1bd';
  c.strokeStyle = '#2b3956';
  c.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const v = min + ((max - min) * i) / 4;
    const y = Y(v);
    c.beginPath(); c.moveTo(padL, y); c.lineTo(w - padR, y); c.stroke();
    c.fillText(v >= 100 ? v.toFixed(0) : v.toFixed(1), 4, y + 4);
  }
  if (opts.xLabel) c.fillText(window.T ? T(opts.xLabel) : opts.xLabel, padL, h - 4);
  for (const s of series) {
    c.strokeStyle = s.color || '#4f8cff';
    c.lineWidth = 2;
    c.beginPath();
    s.data.forEach((v, i) => {
      const x = X(i, s.data.length), y = Y(v);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.stroke();
  }
}

/* Info o GPU z WebGL (nazwa karty zdradza m.in. podróbki i render programowy) */
function gpuInfo() {
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl') || cv.getContext('experimental-webgl');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    };
  } catch (e) { return null; }
}
const isSoftwareGPU = r => /swiftshader|llvmpipe|software|basic render|softpipe/i.test(r || '');

/* Szacowanie częstotliwości odświeżania ekranu przez requestAnimationFrame */
function measureHz() {
  return new Promise(resolve => {
    const ts = [];
    const tick = t => {
      ts.push(t);
      if (ts.length < 70 && t - ts[0] < 1500) requestAnimationFrame(tick);
      else {
        const d = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b);
        const med = d[Math.floor(d.length / 2)] || 16.7;
        resolve(Math.round(1000 / med));
      }
    };
    requestAnimationFrame(tick);
  });
}

let _info = null;
async function collectInfo(force) {
  if (_info && !force) return _info;
  const i = {};
  i['Przeglądarka'] = navigator.userAgent;
  i['Platforma'] = navigator.userAgentData?.platform || navigator.platform || '?';
  i['Rdzenie logiczne CPU'] = navigator.hardwareConcurrency || '?';
  i['RAM (przybliżony, zaokrąglony)'] = navigator.deviceMemory ? '≥ ' + navigator.deviceMemory + ' GB' : 'niedostępne w tej przeglądarce';
  i['Ekran'] = `${screen.width}×${screen.height}, DPR ${window.devicePixelRatio}`;
  i['Głębia kolorów'] = screen.colorDepth + ' bit';
  i['Gamut kolorów'] = matchMedia('(color-gamut: rec2020)').matches ? 'Rec.2020' : matchMedia('(color-gamut: p3)').matches ? 'Display P3' : 'sRGB';
  i['HDR'] = matchMedia('(dynamic-range: high)').matches ? 'tak' : 'nie';
  i['Punkty dotyku'] = navigator.maxTouchPoints || 0;
  i['Odświeżanie ekranu'] = (await measureHz()) + ' Hz (szacunek)';
  const g = gpuInfo();
  i['GPU'] = g ? `${g.renderer} (${g.vendor})` : 'WebGL niedostępny';
  if (g && isSoftwareGPU(g.renderer)) i['GPU'] += ' ⚠ render programowy, brak akceleracji';
  const cn = navigator.connection;
  if (cn) i['Sieć (deklarowana)'] = [cn.effectiveType, cn.downlink ? cn.downlink + ' Mb/s' : '', cn.rtt ? 'RTT ' + cn.rtt + ' ms' : ''].filter(Boolean).join(', ');
  try {
    const est = await navigator.storage?.estimate?.();
    if (est?.quota) i['Limit pamięci przeglądarki'] = fmt(est.quota / 1e9, 1) + ' GB (to nie pojemność dysku)';
  } catch (e) {}
  try {
    const devs = await navigator.mediaDevices?.enumerateDevices?.();
    if (devs) {
      const n = k => devs.filter(d => d.kind === k).length;
      i['Kamery / mikrofony / głośniki'] = `${n('videoinput')} / ${n('audioinput')} / ${n('audiooutput')}`;
    }
  } catch (e) {}
  i['Język'] = navigator.language;
  return (_info = i);
}
