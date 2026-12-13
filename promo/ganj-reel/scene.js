/* GANJ — ролики амудии 26 сония (1080×1920, 30 к/с, 780 кадр).
 * Ҳамаи ҳаракатҳо аз вақт ҳисоб мешаванд: window.renderAt(t) — бе таймер, бе тасодуф,
 * бинобар ин ҳар кадр ҳамеша якхела мебарояд.
 * Вақти саҳнаҳо (сония):
 *   1  0–3      «Пулам куҷо рафт?»        — танга
 *   2  3–7.5    «Дар Telegram нависед»   — «45 такси» → «Сабт шуд»
 *   3  7.5–11   «Ё чекро акс гиред»      — Нон 5 сомонӣ
 *   4  11–14.5  «Ҳисоботи рӯз»           — 50 сомонӣ (90% / 10%)
 *   5  14.5–18.5 «Барои сафар пасандоз кунед» — Искандаркӯл 750 аз 1 000 (75%)
 *   6  18.5–22  «Сари вақт ёдрас мекунем» — 08:00 / 09:00
 *   7  22–26    «Ройгон оғоз кунед»       — @Ganj_tj_bot, hisob-pro.onrender.com
 */
'use strict';
const FPS = 30;
const DURATION = 26;
const TYPED = '45 такси';
const TYPE_START = 3.55;
const TYPE_STEP = 0.13;
const SEND_AT = 4.92;

/* ---------------- ёрирасонҳо ---------------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, x) => a + (b - a) * x;
const eOut = (x) => 1 - Math.pow(1 - x, 3);
const eIn = (x) => x * x * x;
const eIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const eBack = (x) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const $ = (id) => document.getElementById(id);
const css = (el, o) => { for (const k in o) el.style[k] = o[k]; };
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const nb = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); // 1 000

function heading(el, t, in0, in1, out0, out1) {
  const a = seg(t, in0, in1), b = seg(t, out0, out1);
  css(el, { opacity: String(a * (1 - b)), transform: `translateY(${(1 - eOut(a)) * 36 - eIn(b) * 24}px)` });
}
function scene(id, t, a, b) { $(id).style.display = t >= a && t <= b ? 'block' : 'none'; $(id).style.opacity = '1'; }

/* ---------------- сохтани элементҳо (як бор) ---------------- */
function buildCoin() {
  const coin = $('coin');
  for (let i = 0; i < 18; i++) {
    const d = document.createElement('div');
    d.className = 'edge';
    d.style.transform = `translateZ(${-17 + i * 2}px)`;
    coin.appendChild(d);
  }
  const g = `<svg viewBox="0 0 64 64">
      <defs><linearGradient id="cgMain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FCD34D"/><stop offset="1" stop-color="#C2610C"/></linearGradient></defs>
      <path d="M43.5 21.5A15 15 0 1 0 46.5 34H33.5" fill="none" stroke="#7C2D12" stroke-opacity=".55" stroke-width="8.4" stroke-linecap="round" stroke-linejoin="round" transform="translate(1 1.2)"/>
      <path d="M43.5 21.5A15 15 0 1 0 46.5 34H33.5" fill="none" stroke="url(#cgMain)" stroke-width="7.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M43.5 21.5A15 15 0 1 0 46.5 34H33.5" fill="none" stroke="#FFF7D6" stroke-opacity=".75" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(-.9 -1.1)"/>
    </svg>`;
  for (const side of ['front', 'back']) {
    const f = document.createElement('div');
    f.className = 'face';
    f.style.transform = side === 'front' ? 'translateZ(18px)' : 'rotateY(180deg) translateZ(18px)';
    f.innerHTML = g + `<div class="sheen" id="sheen_${side}"></div><div class="rim" id="rim_${side}"></div>`;
    coin.appendChild(f);
  }
}

function buildBread() {
  const s = $('bread');
  svgEl('ellipse', { cx: 150, cy: 278, rx: 120, ry: 14, fill: 'rgba(0,0,0,.12)' }, s);
  const defs = svgEl('defs', {}, s);
  const rg = svgEl('radialGradient', { id: 'gBread', cx: '45%', cy: '40%', r: '60%' }, defs);
  svgEl('stop', { offset: '0', 'stop-color': '#F8CF86' }, rg);
  svgEl('stop', { offset: '.7', 'stop-color': '#D9893A' }, rg);
  svgEl('stop', { offset: '1', 'stop-color': '#A8581F' }, rg);
  svgEl('circle', { cx: 150, cy: 150, r: 138, fill: 'url(#gBread)' }, s);
  svgEl('circle', { cx: 150, cy: 150, r: 126, fill: 'none', stroke: 'rgba(255,232,186,.4)', 'stroke-width': 6 }, s);
  // кунҷид дар канор
  for (let i = 0; i < 34; i++) {
    const a = i * 2.39996, r = 100 + ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 26;
    svgEl('ellipse', { cx: 150 + r * Math.cos(a), cy: 150 + r * Math.sin(a), rx: 4.2, ry: 2.2, fill: '#FFF1D0', transform: `rotate(${(a * 57.3) % 180} ${150 + r * Math.cos(a)} ${150 + r * Math.sin(a)})` }, s);
  }
  // мобайни ҳамвор бо нақши «чакич»
  svgEl('circle', { cx: 150, cy: 150, r: 86, fill: '#F2CF94', stroke: '#C98A43', 'stroke-width': 4 }, s);
  for (const [r, n, rr] of [[70, 26, 3.6], [52, 18, 3.4]]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      svgEl('circle', { cx: 150 + r * Math.cos(a), cy: 150 + r * Math.sin(a), r: rr, fill: '#B9763A' }, s);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = i * 45;
    svgEl('ellipse', { cx: 150, cy: 126, rx: 7, ry: 17, fill: '#C8843F', transform: `rotate(${a} 150 150)` }, s);
  }
  svgEl('circle', { cx: 150, cy: 150, r: 9, fill: '#B06E31' }, s);
}

function buildCorners() {
  const box = { l: 176, t: 418, r: 804, b: 1286 };
  const c = $('corners');
  const defs = [
    { left: box.l, top: box.t, bw: '8px 0 0 8px', br: '26px 0 0 0' },
    { left: box.r - 90, top: box.t, bw: '8px 8px 0 0', br: '0 26px 0 0' },
    { left: box.l, top: box.b - 90, bw: '0 0 8px 8px', br: '0 0 0 26px' },
    { left: box.r - 90, top: box.b - 90, bw: '0 8px 8px 0', br: '0 0 26px 0' },
  ];
  for (const d of defs) {
    const e = document.createElement('div');
    e.className = 'corner';
    css(e, { left: d.left + 'px', top: d.top + 'px', borderWidth: d.bw, borderRadius: d.br });
    c.appendChild(e);
  }
}

const BACK = [[0, 520], [0, 330], [90, 262], [170, 300], [262, 150], [332, 212], [420, 92], [500, 172], [562, 132], [650, 40], [742, 150], [822, 108], [902, 222], [982, 160], [1082, 262], [1162, 200], [1242, 300], [1300, 282], [1300, 520]];
const FRONT_L = [[0, 520], [0, 196], [80, 168], [160, 248], [242, 226], [332, 330], [420, 402], [500, 470], [566, 520]];
const FRONT_R = [[756, 520], [842, 420], [922, 332], [1002, 262], [1092, 212], [1172, 252], [1300, 176], [1300, 520]];
const pts = (a) => a.map((p) => p.join(',')).join(' ');

function mountainSvg(svg, layer) {
  const defs = svgEl('defs', {}, svg);
  const gb = svgEl('linearGradient', { id: 'gb' + layer, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  svgEl('stop', { offset: 0, 'stop-color': layer === 'back' ? '#5A4796' : '#1C1838' }, gb);
  svgEl('stop', { offset: 1, 'stop-color': layer === 'back' ? '#2A2156' : '#0F0D24' }, gb);
  if (layer === 'back') {
    svgEl('polygon', { points: pts(BACK), fill: 'url(#gbback)' }, svg);
    for (const [x, y] of BACK) {
      if (y < 180 && y > 0) svgEl('polygon', { points: `${x - 44},${y + 52} ${x - 18},${y + 34} ${x},${y} ${x + 20},${y + 30} ${x + 40},${y + 46} ${x + 10},${y + 40}`, fill: '#EDE9FE', opacity: 0.85 }, svg);
    }
  } else {
    svgEl('polygon', { points: pts(FRONT_L), fill: 'url(#gbfront)' }, svg);
    svgEl('polygon', { points: pts(FRONT_R), fill: 'url(#gbfront)' }, svg);
  }
}

const STRIPS = 13;
function buildLand() {
  mountainSvg($('mBack'), 'back');
  mountainSvg($('mFront'), 'front');
  const refl = $('refl');
  for (let i = 0; i < STRIPS; i++) {
    const strip = document.createElement('div');
    css(strip, { position: 'absolute', left: '0', top: i * 40 + 'px', width: '1080px', height: '40px', overflow: 'hidden' });
    const svg = svgEl('svg', { width: 1300, height: 520, viewBox: '0 0 1300 520' });
    css(svg, { position: 'absolute', left: '-110px', top: -i * 40 + 'px' });
    const g = svgEl('g', { transform: 'translate(0 520) scale(1 -1)', opacity: 0.85 }, svg);
    svgEl('polygon', { points: pts(BACK), fill: '#4A3B86' }, g);
    for (const [x, y] of BACK) if (y < 180 && y > 0) svgEl('polygon', { points: `${x - 44},${y + 52} ${x},${y} ${x + 40},${y + 46}`, fill: '#B9B0E6', opacity: 0.55 }, g);
    svgEl('polygon', { points: pts(FRONT_L), fill: '#15122C' }, g);
    svgEl('polygon', { points: pts(FRONT_R), fill: '#15122C' }, g);
    strip.appendChild(svg);
    strip.className = 'strip';
    refl.appendChild(strip);
  }
  // инъикоси офтоб
  for (let i = 0; i < 8; i++) {
    const b = document.createElement('div');
    b.className = 'sunbar';
    css(b, { position: 'absolute', height: '8px', borderRadius: '4px', top: 18 + i * 40 + 'px', background: '#FBBF24' });
    refl.appendChild(b);
  }
  // мавҷҳо
  for (let i = 0; i < 6; i++) {
    const w = document.createElement('div');
    w.className = 'wave';
    css(w, { position: 'absolute', height: '3px', borderRadius: '2px', background: 'rgba(200,210,255,.16)', top: 60 + i * 70 + 'px', width: 160 + i * 40 + 'px' });
    refl.appendChild(w);
  }
  const shade = document.createElement('div');
  css(shade, { position: 'absolute', inset: '0', background: 'linear-gradient(180deg, rgba(20,30,70,.15) 0%, rgba(9,9,26,.35) 45%, rgba(9,9,26,1) 100%)' });
  refl.appendChild(shade);
}

function buildBellWaves() {
  const w = $('bellWaves');
  for (let i = 0; i < 2; i++) {
    const r = document.createElement('div');
    r.className = 'ring';
    css(r, { position: 'absolute', borderRadius: '50%', border: '6px solid #FBBF24' });
    w.appendChild(r);
  }
}

buildCoin();
buildBread();
buildCorners();
buildLand();
buildBellWaves();

/* ---------------- кадр ---------------- */
const DONUT = { cx: 480, cy: 882, r: 260 };
const C = 2 * Math.PI * DONUT.r;
const GOLD_MID = (() => { const a = (-90 + 0.95 * 360) * Math.PI / 180; return { x: DONUT.cx + DONUT.r * Math.cos(a), y: DONUT.cy + DONUT.r * Math.sin(a) }; })();
const SUN = { x: 560, y: 516, r: 98 };
const BELL = { x: 480, y: 700 };

function renderAt(t) {
  t = clamp(t, 0, DURATION);
  const tb = Math.min(t, 23.2); // фон баъд аз 23.2 ором

  /* фон */
  css($('g1'), { left: -330 + 70 * Math.sin(tb * 0.4) + 'px', top: 140 + 90 * Math.cos(tb * 0.3) + 'px' });
  css($('g2'), { left: 420 + 60 * Math.cos(tb * 0.35) + 'px', top: 1080 + 70 * Math.sin(tb * 0.5) + 'px' });
  const g3Pos = t < 3 ? [240, 780] : t < 22 ? [260, 620] : [240, 260];
  css($('g3'), { left: g3Pos[0] + 'px', top: g3Pos[1] + 'px', opacity: String(t < 3 ? 1 : t > 22 ? 0.9 : 0.35) });

  /* ===== 1. танга ===== */
  scene('s1', t, 0, 3.15);
  if (t <= 3.15) {
    heading($('h1'), t, -1, 0, 2.15, 2.5);
    const angle = t < 2.2 ? t * 300 : 660 + 60 * eOut(seg(t, 2.2, 2.75));
    const sc = 1 + 11 * eIn(seg(t, 2.3, 3.0));
    const mv = eIO(seg(t, 2.25, 2.95));
    const bob = Math.sin(t * 2.2) * 12 * (1 - mv);
    css($('coinWrap'), { left: lerp(540, 540, mv) + 'px', top: lerp(1090, 960, mv) + bob + 'px', transform: `scale(${sc})`, opacity: String(1 - seg(t, 2.92, 3.1)) });
    $('coin').style.transform = `rotateX(${8 * (1 - mv)}deg) rotateY(${angle}deg)`;
    const rimA = t * 260;
    const rimBg = `conic-gradient(from ${rimA}deg, rgba(255,255,255,0) 0deg, rgba(255,255,255,.95) 14deg, rgba(255,255,255,0) 36deg, rgba(255,255,255,0) 180deg, rgba(255,255,255,.35) 196deg, rgba(255,255,255,0) 216deg, rgba(255,255,255,0) 360deg)`;
    const sw1 = seg(t, 0.35, 1.25), sw2 = seg(t, 1.5, 2.2);
    const sx = sw1 > 0 && sw1 < 1 ? lerp(-70, 70, eIO(sw1)) : sw2 > 0 && sw2 < 1 ? lerp(-70, 70, eIO(sw2)) : -200;
    for (const side of ['front', 'back']) {
      $('rim_' + side).style.background = rimBg;
      css($('sheen_' + side), { background: 'linear-gradient(105deg, rgba(255,255,255,0) 42%, rgba(255,255,255,.7) 50%, rgba(255,255,255,0) 58%)', transform: `translateX(${sx}%)` });
    }
  }

  /* ===== 2. Telegram ===== */
  scene('s2', t, 2.75, 7.8);
  if (t >= 2.75 && t <= 7.8) {
    heading($('h2'), t, 3.1, 3.4, 7.15, 7.45);
    const en = eOut(seg(t, 2.95, 3.35));
    const ex = eIn(seg(t, 7.15, 7.5));
    const zoom = 1 + 0.05 * eIO(seg(t, 3.25, 3.6)) - 0.05 * eIO(seg(t, 5.2, 5.7));
    css($('phone'), { opacity: String(en * (1 - ex)), transformOrigin: '50% 100%', transform: `translateY(${-150 * ex}px) scale(${(0.92 + 0.08 * en) * zoom * (1 - 0.08 * ex)})` });
    // чоп кардан
    let n = t < SEND_AT ? clamp(Math.floor((t - TYPE_START) / TYPE_STEP) + 1, 0, TYPED.length) : 0;
    $('typed').textContent = TYPED.slice(0, n);
    $('ph').style.display = n === 0 ? 'inline' : 'none';
    const typing = t >= TYPE_START && t < TYPE_START + TYPED.length * TYPE_STEP;
    $('caret').style.visibility = t >= 3.35 && t < SEND_AT && (typing || Math.floor(t * 2.6) % 2 === 0) ? 'visible' : 'hidden';
    // тугмаи фиристодан
    const pr = seg(t, SEND_AT - 0.2, SEND_AT);
    css($('send'), { transform: `scale(${1 - 0.16 * Math.sin(pr * Math.PI)})`, boxShadow: pr > 0 && pr < 1 ? '0 0 0 14px rgba(42,171,238,.25)' : 'none' });
    // паёми корбар
    const u1 = eOut(seg(t, SEND_AT, SEND_AT + 0.33)), u2 = eIO(seg(t, 5.55, 5.85));
    css($('uMsg'), { display: t >= SEND_AT ? 'block' : 'none', top: lerp(lerp(900, 600, u1), 400, u2) + 'px', opacity: String(seg(t, SEND_AT, SEND_AT + 0.08)), transform: `scale(${0.9 + 0.1 * u1})`, transformOrigin: '100% 100%' });
    // ҷавоби бот
    const b1 = eOut(seg(t, 5.55, 5.85));
    css($('bMsg'), { display: t >= 5.55 ? 'block' : 'none', top: lerp(620, 540, b1) + 'px', opacity: String(seg(t, 5.55, 5.8)), transform: `scale(${0.95 + 0.05 * b1})`, transformOrigin: '0 100%' });
    const okp = seg(t, 5.85, 6.1);
    $('bMsg').querySelector('.ok').style.transform = `scale(${t < 5.85 ? 0.6 : eBack(okp)})`;
    $('bMsg').querySelector('.ok').style.opacity = String(seg(t, 5.85, 5.95));
  }

  /* ===== 3. чек ===== */
  scene('s3', t, 7.4, 11.35);
  if (t >= 7.4 && t <= 11.35) {
    heading($('h3'), t, 7.6, 7.9, 10.72, 10.98);
    const en = eOut(seg(t, 7.5, 8.0)), ex = eIn(seg(t, 10.72, 11.02));
    css($('receipt'), { opacity: String(seg(t, 7.55, 7.8) * (1 - ex)), transform: `translate(${-260 * ex}px, ${300 * (1 - en)}px) rotate(${lerp(-6, -1.5, en) - 6 * ex}deg)` });
    const cIn = eOut(seg(t, 7.95, 8.15));
    css($('corners'), { position: 'absolute', inset: '0', opacity: String(cIn * (1 - ex)), transform: `scale(${1.12 - 0.12 * cIn})`, transformOrigin: '490px 852px' });
    // скан
    const p = seg(t, 8.2, 9.2);
    const on = p > 0 && p < 1;
    const y = lerp(452, 1252, eIO(p));
    const op = on ? Math.min(1, p * 8, (1 - p) * 8) : 0;
    css($('scan'), { top: y - 4 + 'px', opacity: String(op) });
    const h = Math.min(200, y - 452);
    css($('scanTrail'), { top: y - h + 'px', height: h + 'px', opacity: String(op) });
    // қатори «Нон» шинохта шуд
    const line = $('itemLine');
    const hb = { l: 210 + 46 - 18, t: 452 + line.offsetTop - 14, w: 560 - 92 + 36, h: line.offsetHeight + 28 };
    css($('hit'), { left: hb.l + 'px', top: hb.t + 'px', width: hb.w + 'px', height: hb.h + 'px', opacity: String(seg(t, 9.0, 9.2) * (1 - ex)), transform: `rotate(-1.5deg) scale(${1.06 - 0.06 * eOut(seg(t, 9.0, 9.2))})` });
    const r = eOut(seg(t, 9.4, 9.75));
    css($('result'), { opacity: String(seg(t, 9.4, 9.6) * (1 - seg(t, 10.72, 10.98))), transform: `translateY(${60 * (1 - r)}px)` });
  }

  /* ===== 4. ҳисобот ===== */
  scene('s4', t, 10.9, 15.0);
  if (t >= 10.9 && t <= 15.0) {
    heading($('h4'), t, 11.2, 11.5, 14.5, 14.8);
    const en = eOut(seg(t, 11.05, 11.45));
    css($('donut'), { opacity: String(seg(t, 11.05, 11.3)), transform: `scale(${0.8 + 0.2 * en})` });
    const p = eIO(seg(t, 11.35, 12.85));
    const gap = 8;
    const taxi = Math.max(0, Math.min(p, 0.9) * C - (p > 0.9 ? gap : 0));
    const gold = Math.max(0, (p - 0.9) * C - gap);
    const fade = 1 - seg(t, 14.5, 14.85);
    $('arcTaxi').setAttribute('stroke-dasharray', `${taxi} ${C}`);
    $('arcGold').setAttribute('stroke-dasharray', `${gold} ${C}`);
    $('arcGold').setAttribute('stroke-dashoffset', String(-(0.9 * C + gap / 2)));
    $('arcTaxi').style.opacity = String(fade);
    $('track').style.opacity = String(fade);
    $('arcGold').style.opacity = String(1 - seg(t, 14.62, 14.8));
    $('total').textContent = String(Math.round(50 * p));
    css($('donutText'), { opacity: String(seg(t, 11.1, 11.4) * (1 - seg(t, 14.5, 14.75))), transform: `scale(${0.8 + 0.2 * en})` });
    const r1 = eOut(seg(t, 12.3, 12.6)), r2 = eOut(seg(t, 12.5, 12.8));
    const rf = 1 - seg(t, 14.5, 14.8);
    css($('r1'), { opacity: String(seg(t, 12.3, 12.5) * rf), transform: `translateX(${-40 * (1 - r1)}px)` });
    css($('r2'), { opacity: String(seg(t, 12.5, 12.7) * rf), transform: `translateX(${-40 * (1 - r2)}px)` });
  }

  /* ===== офтоб: бахши тиллоӣ → офтоб → зангӯла ===== */
  const sun = $('sun');
  if (t >= 14.6 && t <= 18.9) {
    let x, y, r, op = 1;
    if (t < 15.45) {
      const m = eIO(seg(t, 14.6, 15.45));
      x = lerp(GOLD_MID.x, SUN.x, m); y = lerp(GOLD_MID.y, SUN.y, m); r = lerp(39, SUN.r, m);
    } else if (t < 18.3) {
      x = SUN.x; y = SUN.y - 16 * eIO(seg(t, 15.45, 18.3)); r = SUN.r;
    } else {
      const m = eIO(seg(t, 18.3, 18.85));
      x = lerp(SUN.x, BELL.x, m); y = lerp(SUN.y - 16, BELL.y, m); r = lerp(SUN.r, 70, m); op = 1 - m;
    }
    const glow = 60 + 20 * Math.sin(t * 2.4);
    css(sun, { display: 'block', left: x - r + 'px', top: y - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', opacity: String(op),
      boxShadow: `0 0 ${glow}px ${glow * 0.45}px rgba(251,191,36,.55), 0 0 ${glow * 3}px ${glow}px rgba(245,158,11,.25)` });
  } else sun.style.display = 'none';

  /* ===== 5. Искандаркӯл ===== */
  scene('s5', t, 14.5, 18.9);
  if (t >= 14.5 && t <= 18.9) {
    heading($('h5'), t, 15.0, 15.4, 18.3, 18.6);
    const land = seg(t, 14.7, 15.5) * (1 - seg(t, 18.3, 18.85));
    $('land').style.opacity = String(land);
    const rise = 70 * (1 - eOut(seg(t, 14.7, 15.6)));
    const dt = t - 14.5;
    $('mBack').style.transform = `translate(${-8 * dt}px, ${rise * 0.6}px)`;
    $('mFront').style.transform = `translate(${-22 * dt}px, ${rise}px)`;
    $('mist').style.transform = `translateX(${24 * dt}px)`;
    document.querySelectorAll('#refl .strip').forEach((s, i) => {
      s.firstChild.style.transform = `translateX(${-15 * dt + Math.sin(t * 2.2 + i * 0.9) * (1.5 + i * 0.55)}px)`;
    });
    document.querySelectorAll('#refl .sunbar').forEach((b, i) => {
      const w = (150 - i * 13) * (0.72 + 0.28 * Math.sin(t * 3 + i * 1.3));
      css(b, { left: SUN.x - w / 2 + Math.sin(t * 2 + i) * 4 + 'px', width: w + 'px', opacity: String(Math.max(0, 0.6 - i * 0.065) * seg(t, 15.2, 15.6)) });
    });
    document.querySelectorAll('#refl .wave').forEach((w, i) => {
      w.style.left = ((i * 173 + dt * (30 + i * 6)) % 1300) - 200 + 'px';
    });
    const c = eOut(seg(t, 15.3, 15.7)), cx = eIn(seg(t, 18.2, 18.6));
    css($('goalCard'), { opacity: String(seg(t, 15.3, 15.55) * (1 - cx)), transform: `translateY(${80 * (1 - c) + 90 * cx}px)` });
    const q = eIO(seg(t, 15.8, 17.3));
    $('goalBar').style.width = 75 * q + '%';
    $('goalAmt').textContent = `${nb(Math.round(750 * q))} аз 1 000 сомонӣ`;
    $('goalPct').textContent = Math.round(75 * q) + '%';
  }

  /* ===== 6. ёдраскунӣ ===== */
  scene('s6', t, 18.3, 22.5);
  if (t >= 18.3 && t <= 22.5) {
    heading($('h6'), t, 18.85, 19.2, 21.75, 22.0);
    const en = seg(t, 18.55, 18.95), ex = eIn(seg(t, 21.75, 22.08));
    let ang = 0;
    if (t >= 18.8 && t < 20.6) { const u = t - 18.8; ang = 15 * Math.sin(2 * Math.PI * 1.3 * u) * Math.exp(-1.25 * u); }
    css($('bell'), { opacity: String(seg(t, 18.55, 18.8) * (1 - ex)), transform: `translateY(${-40 * ex}px) scale(${(0.6 + 0.4 * eBack(en)) * (1 - 0.2 * ex)}) rotate(${ang}deg)` });
    $('clapper').setAttribute('cx', String(160 - ang * 1.6));
    document.querySelectorAll('#bellWaves .ring').forEach((rg, i) => {
      const hit = [18.99, 19.38][i];
      const k = seg(t, hit, hit + 0.7);
      const rr = 60 + 200 * eOut(k);
      css(rg, { left: -rr + 'px', top: -rr + 'px', width: 2 * rr + 'px', height: 2 * rr + 'px', opacity: String(k > 0 && k < 1 ? 0.7 * (1 - k) : 0) });
    });
    const n1 = eOut(seg(t, 19.3, 19.65)), n2 = eOut(seg(t, 20.15, 20.5));
    css($('n1'), { opacity: String(seg(t, 19.3, 19.5) * (1 - ex)), transform: `translate(${160 * (1 - n1)}px, ${-30 * ex}px)` });
    css($('n2'), { opacity: String(seg(t, 20.15, 20.35) * (1 - ex)), transform: `translate(${160 * (1 - n2)}px, ${-30 * ex}px)` });
  }

  /* ===== 7. охир ===== */
  scene('s7', t, 21.9, 26);
  if (t >= 21.9) {
    const l = seg(t, 22.12, 22.65);
    const sc = 0.5 + 0.5 * eBack(l);
    css($('logo'), { opacity: String(seg(t, 22.12, 22.35)), transform: `scale(${sc})`, boxShadow: `0 0 ${80 * l}px rgba(139,92,246,.6)` });
    css($('logoShine'), { opacity: String(seg(t, 22.12, 22.35)), transform: `scale(${sc})` });
    const sh = seg(t, 22.7, 23.15);
    $('shineBand').style.left = (sh > 0 && sh < 1 ? lerp(-150, 330, eIO(sh)) : -400) + 'px';
    const up = (a, b, d = 40) => { const k = eOut(seg(t, a, b)); return { opacity: String(seg(t, a, b)), transform: `translateY(${d * (1 - k)}px)` }; };
    css($('word'), up(22.35, 22.7));
    css($('free'), up(22.5, 22.85));
    css($('botPill'), up(22.6, 22.95));
    css($('site'), up(22.75, 23.1));
  }
}
window.renderAt = renderAt;
window.FPS = FPS;
window.DURATION = DURATION;

// Пешнамоиш дар браузер: scene.html?play
if (location.search.includes('play')) {
  const t0 = performance.now();
  const tick = () => { renderAt(((performance.now() - t0) / 1000) % DURATION); requestAnimationFrame(tick); };
  document.fonts.ready.then(tick);
} else {
  renderAt(Number(new URLSearchParams(location.search).get('t') || 0));
}
