/* GANJ — видеои дастурӣ «Сабти ном» (1080×1920, 30 к/с, 30 с = 900 кадр).
 *  0–3     муқаддима
 *  3–8.4   1/4 «Сабти ном бо Telegram»-ро пахш кунед      (пахш: 6.2)
 *  8.4–13.9 2/4 Дар Telegram «START»                       (пахш: 10.2)
 *  13.9–20.3 3/4 «📱 Фиристодани рақам» ва «OK»            (пахш: 15.3, 17.0)
 *  20.3–25.8 4/4 Ба сайт баргардед — шумо дохилед!
 *  26–30   охир (аз 27.3 бе ҳаракат)
 */
'use strict';
const FPS = 30, DURATION = 30;
const TAPS = [6.2, 10.2, 15.3, 17.0];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, x) => a + (b - a) * x;
const eOut = (x) => 1 - Math.pow(1 - x, 3);
const eIn = (x) => x * x * x;
const eIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const eBack = (x) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const $ = (id) => document.getElementById(id);
const css = (el, o) => { for (const k in o) el.style[k] = o[k]; };
const SCALE = 492 / 552;
$('tg').style.transform = `translateY(0) scale(${SCALE})`;

const STEPS = [
  { a: 3.0, b: 7.45, n: 1, html: '<span class="gold">«Сабти ном бо Telegram»</span>-ро пахш кунед' },
  { a: 7.45, b: 13.9, n: 2, html: 'Дар Telegram <span class="gold">«START»</span>-ро пахш кунед' },
  { a: 13.9, b: 20.3, n: 3, html: '<span class="gold">«📱 Фиристодани рақам»</span> ва «OK»' },
  { a: 20.3, b: 25.8, n: 4, html: 'Ба сайт баргардед — <span class="gold">шумо дохилед!</span>' },
];

/** маркази элемент дар координатаҳои саҳна (бо ҳамаи transform-ҳо) */
function centerOf(el) {
  const st = $('stage').getBoundingClientRect(), r = el.getBoundingClientRect();
  return { x: r.left - st.left + r.width / 2, y: r.top - st.top + r.height / 2 };
}

function renderAt(t) {
  t = clamp(t, 0, DURATION);
  const tb = Math.min(t, 27.3);
  css($('g1'), { left: -330 + 70 * Math.sin(tb * 0.4) + 'px', top: 160 + 90 * Math.cos(tb * 0.3) + 'px' });
  css($('g2'), { left: 420 + 60 * Math.cos(tb * 0.35) + 'px', top: 1080 + 70 * Math.sin(tb * 0.5) + 'px' });

  /* муқаддима */
  const iOut = seg(t, 2.6, 3.0);
  $('intro').style.display = t < 3.05 ? 'block' : 'none';
  css($('iLogo'), { opacity: String(seg(t, 0, 0.3) * (1 - iOut)), transform: `scale(${(0.6 + 0.4 * eBack(seg(t, 0, 0.6))) * (1 - 0.2 * iOut)})` });
  css($('iT1'), { opacity: String(seg(t, 0.15, 0.5) * (1 - iOut)), transform: `translateY(${30 * (1 - eOut(seg(t, 0.15, 0.6)))}px)` });
  css($('iT2'), { opacity: String(seg(t, 0.45, 0.8) * (1 - iOut)), transform: `translateY(${30 * (1 - eOut(seg(t, 0.45, 0.9)))}px)` });

  /* сарлавҳаи қадам */
  const st = STEPS.find((s) => t >= s.a && t < s.b);
  if (st) {
    const k = seg(t, st.a, st.a + 0.3) * (1 - seg(t, st.b - 0.25, st.b));
    const firstOrLast = st.n === 1 || st.n === 4;
    $('capNum').textContent = String(st.n);
    $('capOf').textContent = 'аз 4';
    if ($('capText').dataset.n !== String(st.n)) { $('capText').innerHTML = st.html; $('capText').dataset.n = String(st.n); }
    css($('cap'), { display: 'block', opacity: String(st.n === 4 ? k * (1 - seg(t, 25.6, 25.8)) : k), transform: `translateY(${20 * (1 - eOut(seg(t, st.a, st.a + 0.35)))}px)` });
    void firstOrLast;
  } else $('cap').style.display = 'none';

  /* телефон */
  const pin = eOut(seg(t, 2.85, 3.35)), pout = eIn(seg(t, 25.8, 26.3));
  // 🔍 наздикшавӣ ба тугма ҳангоми пахш (нуқтаи марказ — дар координатаҳои телефон)
  const ZOOMS = [
    // y ≤ 330 — телефон ба поён калон мешавад, навиштаи қадам дар боло пӯшида намешавад
    { a: 5.0, b: 7.2, x: 260, y: 330 }, // «Сабти ном бо Telegram»
    { a: 9.2, b: 11.0, x: 260, y: 330 }, // START
    { a: 14.2, b: 17.6, x: 260, y: 330 }, // «Фиристодани рақам» → OK
  ];
  let zs = 1, zx = 260, zy = 546;
  for (const z of ZOOMS) {
    const k = eIO(seg(t, z.a, z.a + 0.6)) * (1 - eIO(seg(t, z.b - 0.5, z.b)));
    if (k > 0) { zs = 1 + 0.24 * k; zx = z.x; zy = z.y; }
  }
  css($('phone'), { display: t >= 2.85 && t < 26.35 ? 'block' : 'none', opacity: String(seg(t, 2.85, 3.15) * (1 - pout)), transformOrigin: `${zx}px ${zy}px`, transform: `translateY(${60 * (1 - pin)}px) scale(${(0.94 + 0.06 * pin) * (1 - 0.1 * pout) * zs})` });

  // экранҳои сайт
  $('shReg').style.opacity = t < 20.3 ? '1' : '0';
  $('shWait').style.opacity = String(seg(t, 6.35, 6.6) * (t < 20.3 ? 1 : 0));
  $('shWel').style.opacity = String(t >= 20.3 ? 1 - seg(t, 23.3, 23.7) : 0);
  $('shDash').style.opacity = String(seg(t, 23.3, 23.7));

  // Telegram: аз поён боло меояд (7.3–7.9), баъд ба поён меравад (20.3–20.9)
  const up = eIO(seg(t, 7.3, 7.9)), down = eIO(seg(t, 20.3, 20.9));
  const tgY = 1065 * (1 - up) + 1065 * down;
  css($('tg'), { display: t >= 7.3 && t < 20.95 ? 'block' : 'none', transform: `translateY(${tgY}px) scale(${SCALE})` });

  if (t >= 7.3 && t < 20.95) {
    $('info').style.opacity = String(1 - seg(t, 10.35, 10.6));
    $('startBar').style.display = t < 10.4 ? 'grid' : 'none';
    // клавиатура: 250 → 102 баъди фиристодани рақам
    const kShrink = eIO(seg(t, 17.15, 17.4));
    const kh = lerp(250, 102, kShrink);
    css($('kbd'), { display: t >= 10.4 ? 'block' : 'none', height: kh + 'px' });
    $('kbdBtn').style.opacity = String(1 - kShrink);
    $('kbdBtn').style.transform = `scale(${t >= 15.2 && t < 15.5 ? 0.95 : 1})`;
    const bottom = 1195 - (t >= 10.4 ? kh : 120);
    // паёмҳо: навтарин дар поён, кӯҳнаҳо боло мераванд
    const msgs = [
      ['mStart', 10.45], ['mAsk', 11.2], ['mContact', 17.4], ['mDone', 18.3],
    ];
    let y = bottom - 18;
    for (let i = msgs.length - 1; i >= 0; i--) {
      const [id, at] = msgs[i];
      const el = $(id);
      if (t < at) { el.style.display = 'none'; continue; }
      el.style.display = id === 'mContact' ? 'flex' : 'block';
      const a = eOut(seg(t, at, at + 0.35));
      const h = el.offsetHeight;
      css(el, { top: y - h + 40 * (1 - a) + 'px', opacity: String(seg(t, at, at + 0.2) * (y - h > 150 ? 1 : 0)) });
      y -= (h + 16) * a;
    }
    // тирезаи тасдиқ
    const dIn = seg(t, 15.6, 15.85), dOut = seg(t, 17.05, 17.25);
    const dOn = t >= 15.6 && t < 17.25;
    css($('dim'), { display: dOn ? 'block' : 'none', opacity: String(dIn * (1 - dOut)) });
    css($('dialog'), { display: dOn ? 'block' : 'none', opacity: String(dIn * (1 - dOut)), transform: `scale(${0.9 + 0.1 * eOut(dIn)})` });
  }

  /* ангушт ва мавҷи пахш */
  const finger = $('finger'), ripple = $('ripple');
  const targets = { reg: centerOf($('regMark')) };
  const tgOn = t >= 7.3 && t < 20.95;
  const startC = tgOn && t < 10.4 ? centerOf($('startBar')) : { x: 540, y: 1400 };
  const kbdC = tgOn && t >= 10.4 && t < 17.2 ? centerOf($('kbdBtn')) : { x: 540, y: 1400 };
  const okC = tgOn && t >= 15.6 && t < 17.25 ? centerOf($('okBtn')) : { x: 700, y: 900 };
  const off = { x: 960, y: 1760 };
  // [вақт, нуқта, намоён]
  const path = [
    [5.2, off, 0], [5.4, off, 1], [6.0, targets.reg, 1], [6.5, targets.reg, 1], [6.9, { x: 820, y: 1300 }, 0],
    [9.3, off, 0], [9.5, off, 1], [10.0, startC, 1], [10.5, startC, 1], [10.9, { x: 820, y: 1500 }, 0],
    [14.4, off, 0], [14.6, off, 1], [15.1, kbdC, 1], [15.45, kbdC, 1], [16.75, okC, 1], [17.25, okC, 1], [17.7, { x: 880, y: 1200 }, 0],
  ];
  let fx = off.x, fy = off.y, fv = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [t0, p0, v0] = path[i], [t1, p1, v1] = path[i + 1];
    if (t >= t0 && t < t1) {
      const k = eIO(seg(t, t0, t1));
      fx = lerp(p0.x, p1.x, k); fy = lerp(p0.y, p1.y, k); fv = lerp(v0, v1, k);
      break;
    }
  }
  const press = TAPS.some((tp) => t >= tp - 0.05 && t < tp + 0.15);
  css(finger, { display: fv > 0.01 ? 'block' : 'none', left: fx + 'px', top: fy + 'px', opacity: String(fv), transform: `scale(${press ? 0.8 : 1})` });
  const tap = TAPS.find((tp) => t >= tp && t < tp + 0.55);
  if (tap !== undefined) {
    const k = seg(t, tap, tap + 0.55);
    const r = 30 + 90 * eOut(k);
    css(ripple, { display: 'block', left: fx - r + 'px', top: fy - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', opacity: String(0.9 * (1 - k)) });
  } else ripple.style.display = 'none';

  /* «Парол лозим нест» */
  css($('badge'), { display: t >= 23.8 && t < 26.3 ? 'inline-flex' : 'none', opacity: String(seg(t, 23.8, 24.1) * (1 - seg(t, 25.8, 26.1))), transform: `scale(${0.8 + 0.2 * eBack(seg(t, 23.8, 24.2))})` });

  /* охир */
  $('outro').style.display = t >= 26.1 ? 'block' : 'none';
  if (t >= 26.1) {
    const up2 = (a, b, d = 40) => { const k = eOut(seg(t, a, b)); return { opacity: String(seg(t, a, b)), transform: `translateY(${d * (1 - k)}px)` }; };
    css($('oLogo'), { opacity: String(seg(t, 26.1, 26.35)), transform: `scale(${0.5 + 0.5 * eBack(seg(t, 26.1, 26.6))})` });
    css($('oT1'), up2(26.3, 26.65));
    css($('oT2'), up2(26.45, 26.8));
    css($('oBot'), up2(26.6, 26.95));
    css($('oSite'), up2(26.8, 27.15));
  }
}
window.renderAt = renderAt;
window.FPS = FPS;
window.DURATION = DURATION;
if (location.search.includes('play')) {
  const t0 = performance.now();
  const tick = () => { renderAt(((performance.now() - t0) / 1000) % DURATION); requestAnimationFrame(tick); };
  document.fonts.ready.then(tick);
} else renderAt(Number(new URLSearchParams(location.search).get('t') || 0));
