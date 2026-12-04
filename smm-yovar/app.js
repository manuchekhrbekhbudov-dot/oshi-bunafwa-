{
const D = window.SMM;
const SEC = {}; D.S.forEach(s => { SEC[s.id] = s; });
const NICHES = []; D.S.forEach(s => s.ns.forEach(n => NICHES.push({ s: s.id, n })));
const PROFILES = NICHES.length * D.SEG.length;
const MON = ['январ', 'феврал', 'март', 'апрел', 'май', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'];
const SEGCAP = ['Нархҳои дастрас — сифат ҳамон.', 'Сифате, ки фарқ мекунад.', 'Бо тамоми оила биёед — барои ҳама ҷой ҳаст.', 'Бо дӯстон биёед — донишҷӯён тахфиф доранд.', 'Фармоиш бо доставка — ба Direct ё WhatsApp нависед.'];
const KEY = 'smmYovar1';
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const nice = d => D.DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()];
const fmtN = n => Math.round(n).toLocaleString('ru-RU');
const hs = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = (r, a) => a[Math.floor(r() * a.length)];
const lf = s => s.charAt(0).toLowerCase() + s.slice(1);
const fcol = f => 'var(--' + (f || 'R') + ')';

let st;
function sample() {
  const out = [], r = rng(7), end = addD(new Date(), -1);
  let fol = 3180;
  for (let i = 27; i >= 0; i--) {
    const d = addD(end, -i), f = D.DOWF[d.getDay()];
    const k = f === 'R' ? 1.85 : f === 'C' ? 1.1 : 0.7;
    const reach = Math.round((1500 + (27 - i) * 28) * k * (0.8 + r() * 0.45));
    fol += Math.round(4 + r() * 18 + (f === 'R' ? 8 : 0));
    const visits = Math.round(reach * (0.025 + r() * 0.015));
    out.push({ d: ymd(d), f, reach, likes: Math.round(reach * (0.045 + r() * 0.03)), com: Math.round(reach * (0.003 + r() * 0.005)),
      saves: Math.round(reach * (f === 'C' ? 0.016 : 0.004) * (0.7 + r() * 0.6)), shares: Math.round(reach * (0.002 + r() * 0.004)), fol, visits, dm: Math.round(visits * (0.03 + r() * 0.05)) });
  }
  return out;
}
function load() {
  try { st = JSON.parse(localStorage.getItem(KEY)); } catch (e) { st = null; }
  if (!st || !Array.isArray(st.projects) || !st.projects.length) {
    st = { projects: [{ id: 'p1', name: 'Навбаҳор', s: 'food', n: 'Ресторани миллӣ', g: 2, c: 0, sample: true }], cur: 'p1', ent: { p1: sample() }, done: {}, shuf: {} };
  }
  ['ent', 'done', 'shuf'].forEach(k => { st[k] = st[k] || {}; });
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* бе хотира ҳам кор мекунад */ } }
const P = () => st.projects.find(p => p.id === st.cur) || st.projects[0];
const fill = (s, p) => s.replace(/\{n\}/g, lf(p.n)).replace(/\{b\}/g, p.name).replace(/\{c\}/g, D.CITIES[p.c][0]);
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), 1800); }
function copy(t) {
  const done = () => toast('Нусха гирифта шуд');
  const fb = () => { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Нусха нашуд — матнро дастӣ интихоб кунед'); } a.remove(); };
  try { navigator.clipboard.writeText(t).then(done, fb); } catch (e) { fb(); }
}

/* ---------- Нақшаи рӯз ---------- */
function tagsFor(p, r) {
  const s = SEC[p.s], c = D.CITIES[p.c];
  const pool = s.h.slice().sort(() => r() - 0.5).slice(0, 4);
  const t = [p.n.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), ...pool, c[0].toLowerCase(), c[1], 'тоҷикистон', lf(p.name).replace(/[^\p{L}\p{N}]/gu, '')];
  return [...new Set(t.filter(Boolean))].map(x => '#' + x).join(' ');
}
function plan(p, d, k) {
  const s = SEC[p.s], dow = d.getDay(), rub = D.DOW[dow], r = rng(hs(p.id + p.n + p.g + ymd(d) + '|' + (k || 0)));
  const own = s.i.filter(x => x[0] === rub), uni = D.U.filter(x => x[0] === rub);
  const idea = own.length && r() < 0.72 ? pick(r, own) : pick(r, uni);
  const f = idea[1] || D.DOWF[dow];
  const hook = fill(pick(r, D.HOOK[f]), p), title = fill(idea[2], p), how = fill(idea[3], p);
  const st3 = D.STORY.slice().sort(() => r() - 0.5).slice(0, 3).map(x => fill(x, p));
  const ti = dow === 0 || dow === 6 ? 1 : (r() < 0.5 ? 0 : 1);
  const tags = tagsFor(p, r), cta = pick(r, D.CTA);
  const cap = hook + '\n\n' + title + '. ' + SEGCAP[p.g] + '\n\n' + cta + '\n📍 ' + p.name + ', ' + D.CITIES[p.c][0] + '\n\n' + tags;
  return { d, rub, f, title, how, hook, cap, tags, stories: st3, time: s.t[ti], alt: s.t[1 - ti], act: fill(pick(r, s.act), p), eng: fill(pick(r, D.ENG), p) };
}
function events(from, days) {
  const out = [], y = from.getFullYear(), t0 = pd(ymd(from));
  D.HOL.forEach(([k, n]) => {
    const ds = k.length === 5 ? [pd(y + '-' + k), pd((y + 1) + '-' + k)] : [pd(k)];
    ds.forEach(d => { const diff = Math.round((d - t0) / 864e5); if (diff >= 0 && diff <= days) out.push({ d, n, diff }); });
  });
  return out.sort((a, b) => a.diff - b.diff);
}

function renderToday() {
  const p = P(), today = new Date(), key = p.id + '|' + ymd(today), k = st.shuf[key] || 0, x = plan(p, today, k), dn = st.done[key] || {};
  const seg = D.SEG[p.g], ev = events(today, 45);
  const evHtml = ev.length ? ev.map(e => `<li><b>${esc(e.n)}</b> — ${e.diff === 0 ? 'имрӯз' : 'баъди ' + e.diff + ' рӯз'} <span class="muted small">(${e.d.getDate()} ${MON[e.d.getMonth()]})</span><br><span class="small muted">${e.diff === 0 ? 'Табрик + аксияи рӯз; дар Stories ҳар 3 соат.' : e.diff <= 7 ? 'Ҳозир: пости эълон ва аксия. Ҳар рӯз Stories бо таймер.' : e.diff <= 21 ? 'Ин ҳафта: аксия ва визуалро тайёр кунед; 7 рӯз пеш эълон.' : 'Барнома кашед: чӣ пешниҳод мекунед ва кай эълон мекунед.'}</span></li>`).join('') : '<li class="muted">Дар 45 рӯзи наздик иди калон нест — вақти беҳтарин барои контенти фоиданок.</li>';
  $('today').innerHTML = `
  <div class="today">
    <div class="phone" aria-label="Намунаи пост">
      <div class="ph-bar"><span class="av">${esc(p.name.charAt(0))}</span><span>${esc(lf(p.name).replace(/\s+/g, '_'))}</span></div>
      <div class="tile"><span class="badge">${D.FMT[x.f]}</span><b>${esc(x.title)}</b></div>
      <div class="ph-cap">${esc(x.cap).replace(/\n/g, '<br>')}</div>
    </div>
    <div class="brief">
      <div class="meta"><span class="chip">${nice(today)}</span><span class="chip hot">${D.RUB[x.rub]}</span><span class="chip"><i class="dot" style="background:${fcol(x.f)}"></i>${D.FMT[x.f]}</span><span class="chip">${esc(p.n)} · ${seg.n}</span></div>
      <h2>${esc(x.title)}</h2>
      <p style="margin:0">${esc(x.how)}</p>
      <div class="row" style="gap:18px"><span class="big-time">${x.time}</span><span class="muted small">вақти беҳтарини нашр барои «${esc(SEC[p.s].n)}»<br>захира: ${x.alt}</span></div>
      <div class="box"><h3>Ҷумлаи аввал (hook)</h3><p style="margin:0;font-weight:600">«${esc(x.hook)}»</p></div>
      <div class="box"><h3>Матни пост</h3><pre id="cap">${esc(x.cap)}</pre>
        <div class="row" style="margin-top:12px"><button type="button" id="cpy">Нусха гирифтан</button><button type="button" class="ghost" id="shuf">Ғояи дигар</button></div></div>
      <div class="row" role="group" aria-label="Иҷро">
        ${[['p', 'Пост гузошта шуд'], ['s', 'Stories гузошта шуд'], ['t', 'Вазифаи фаъолсозӣ']].map(([k2, t]) => `<label class="check"><input type="checkbox" data-k="${k2}" ${dn[k2] ? 'checked' : ''}>${t}</label>`).join('')}
      </div>
    </div>
  </div>
  <div class="grid3" style="margin-top:32px">
    <div class="box"><h3>3 Stories барои имрӯз</h3><ol class="clean">${x.stories.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>
    <div class="box"><h3>Мизоҷонро фаъол кунед</h3><ul class="clean"><li>${esc(x.act)}</li><li>${esc(x.eng)}</li></ul></div>
    <div class="box"><h3>Барои сегменти «${seg.n}»</h3><p style="margin:0 0 10px">${esc(seg.tip)}</p><p class="small muted" style="margin:0">Оҳанги матн: ${seg.tone}.</p></div>
    <div class="box"><h3>Ҳештегҳо</h3><p class="tags" style="margin:0 0 10px">${esc(x.tags)}</p><button type="button" class="ghost sm" id="cpt">Нусхаи ҳештегҳо</button></div>
    <div class="box" style="grid-column:1/-1"><h3>Идҳо ва санаҳои наздик</h3><ul class="clean">${evHtml}</ul></div>
  </div>`;
  $('cpy').onclick = () => copy(x.cap);
  $('cpt').onclick = () => copy(x.tags);
  $('shuf').onclick = () => { st.shuf[key] = k + 1; save(); renderToday(); toast('Ғояи нав'); };
  $('today').querySelectorAll('input[data-k]').forEach(c => { c.onchange = () => { const o = st.done[key] = st.done[key] || {}; o[c.dataset.k] = c.checked ? 1 : 0; save(); if (c.checked) toast('Офарин!'); }; });
}

/* ---------- Ҳафта ---------- */
function renderWeek() {
  const p = P(), now = new Date(), mon = addD(now, -((now.getDay() + 6) % 7));
  const days = [...Array(7)].map((_, i) => addD(mon, i)).map(d => { const key = p.id + '|' + ymd(d); return plan(p, d, ymd(d) === ymd(now) ? (st.shuf[key] || 0) : 0); });
  const cnt = { R: 0, C: 0, P: 0 }; days.forEach(x => cnt[x.f]++);
  const txt = 'Нақшаи ҳафта — ' + p.name + '\n' + days.map(x => `${nice(x.d)} · ${x.time} · ${D.FMT[x.f]} · ${x.title}`).join('\n');
  $('week').innerHTML = `
  <div class="row" style="justify-content:space-between;margin-bottom:8px"><h2>Нақшаи ҳафта</h2><button type="button" class="ghost" id="cpw">Нусха барои мизоҷ</button></div>
  <p class="muted" style="margin:0 0 20px">${cnt.R} Reels · ${cnt.C} карусел · ${cnt.P} сурат дар ҳафта. Reels обуначии нав меорад, карусел — нигоҳдорӣ (save), сурат — эътимод.</p>
  <div class="week">${days.map(x => `<div class="wd ${ymd(x.d) === ymd(now) ? 'now' : ''}">
    <div class="d">${D.DAYS[x.d.getDay()]}<div class="small" style="font-weight:500;font-family:Inter">${x.d.getDate()} ${MON[x.d.getMonth()]}</div></div>
    <div class="f"><span class="chip"><i class="dot" style="background:${fcol(x.f)}"></i>${D.FMT[x.f]}</span></div>
    <div class="i"><b>${esc(x.title)}</b><div class="small" style="opacity:.8">${D.RUB[x.rub]} — ${esc(x.how)}</div></div>
    <div class="t">${x.time}</div></div>`).join('')}</div>`;
  $('cpw').onclick = () => copy(txt);
}

/* ---------- Аналитика ---------- */
const ER = e => e.reach ? (e.likes + e.com + e.saves + e.shares) / e.reach * 100 : 0;
const sum = (a, k) => a.reduce((s, e) => s + (+e[k] || 0), 0);
const avg = (a, f) => a.length ? a.reduce((s, e) => s + f(e), 0) / a.length : 0;
function windows(E) {
  if (!E.length) return { l: [], pv: [] };
  const last = pd(E[E.length - 1].d), c1 = ymd(addD(last, -6)), c2 = ymd(addD(last, -13));
  return { l: E.filter(e => e.d >= c1), pv: E.filter(e => e.d >= c2 && e.d < c1) };
}
function insights(E) {
  const out = [], { l, pv } = windows(E);
  if (E.length < 3) return [['warn', 'Камаш 3 рӯз маълумот ворид кунед — баъд маслиҳатҳо пайдо мешаванд.']];
  const er = avg(l, ER);
  out.push(er >= 3 ? ['ok', `ER ${er.toFixed(1)}% — хуб (меъёр 1–3%). Ин навъи контентро идома диҳед ва шарҳҳоро бе ҷавоб нагузоред.`]
    : er >= 1 ? ['warn', `ER ${er.toFixed(1)}% — муқаррарӣ. Барои баланд кардан: дар охири ҳар пост савол, дар Stories ҳар рӯз овоздиҳӣ.`]
      : ['bad', `ER ${er.toFixed(1)}% — паст. Матнҳоро кӯтоҳ кунед, ҷумлаи аввалро қавӣ кунед ва Reels-ро ба 3–4 дар ҳафта расонед.`]);
  const f0 = pv.length ? pv[pv.length - 1].fol : l[0].fol, gr = l[l.length - 1].fol - f0;
  out.push(gr <= 0 ? ['bad', `Обуначиён дар 7 рӯз зиёд нашуданд (${gr >= 0 ? '+' : ''}${gr}). Озмуни муштарак бо бизнеси ҳамсоя ва 2 Reels бо садои трендӣ гузоред.`]
    : gr / f0 >= 0.02 ? ['ok', `+${fmtN(gr)} обуначӣ дар 7 рӯз (${(gr / f0 * 100).toFixed(1)}%) — суръати хуб.`]
      : ['warn', `+${fmtN(gr)} обуначӣ дар 7 рӯз — суст. Reels-ро бо «hook»-и қавӣ дар 2 сонияи аввал оғоз кунед.`]);
  if (pv.length) {
    const a = sum(l, 'reach'), b = sum(pv, 'reach'), ch = b ? (a - b) / b * 100 : 0;
    if (Math.abs(ch) >= 5) out.push(ch > 0 ? ['ok', `Қамрав нисбат ба ҳафтаи гузашта ${ch.toFixed(0)}% зиёд шуд.`] : ['bad', `Қамрав ${Math.abs(ch).toFixed(0)}% кам шуд. Санҷед: оё вақти нашр иваз шуд ё постҳо кам буданд?`]);
  }
  const byF = {}; E.slice(-28).forEach(e => { (byF[e.f] = byF[e.f] || []).push(e); });
  const fs = Object.keys(byF).filter(f => byF[f].length >= 2).map(f => ({ f, r: avg(byF[f], e => e.reach) })).sort((a, b) => b.r - a.r);
  if (fs.length >= 2) out.push(['ok', `${D.FMT[fs[0].f]} ба ҳисоби миёна ${(fs[0].r / fs[fs.length - 1].r).toFixed(1)}× бештар аз ${D.FMT[fs[fs.length - 1].f]} қамрав дорад → ин форматро дар ҳафта 3–5 бор гузоред.`]);
  const sv = sum(l, 'saves') / Math.max(1, sum(l, 'reach')) * 100;
  if (sv < 0.6) out.push(['warn', `Нигоҳдорӣ (save) ${sv.toFixed(2)}% — кам. Бештар карусели фоиданок: рӯйхатҳо, маслиҳатҳо, «5 хато».`]);
  const cm = sum(l, 'com') / Math.max(1, sum(l, 'reach')) * 100;
  if (cm < 0.4) out.push(['warn', `Шарҳҳо кам (${cm.toFixed(2)}% аз қамрав). Саволи оддӣ диҳед: «А ё Б?», озмун бо қайди дӯст гузоред.`]);
  const vi = sum(l, 'visits'), dm = sum(l, 'dm');
  if (vi > 0) { const cv = dm / vi * 100; out.push(cv < 5 ? ['warn', `Аз ${fmtN(vi)} ташрифи профил танҳо ${dm} паём (${cv.toFixed(1)}%). Bio-ро равшан кунед: пешниҳод + нарх + тугмаи WhatsApp; Highlights «Нархҳо».`] : ['ok', `Профил ${cv.toFixed(1)}% ташрифкунандагонро ба паём табдил медиҳад — хуб.`]); }
  if (E.length >= 10) {
    const w = {}; E.slice(-42).forEach(e => { const g = pd(e.d).getDay(); (w[g] = w[g] || []).push(e.reach); });
    const best = Object.keys(w).map(g => ({ g, r: w[g].reduce((a, b) => a + b, 0) / w[g].length })).sort((a, b) => b.r - a.r)[0];
    out.push(['ok', `Беҳтарин рӯз аз рӯи қамрав: ${D.DAYS[best.g]}. Пешниҳодҳои асосӣ ва аксияҳоро ба ҳамин рӯз гузоред.`]);
  }
  if (l.length < 5) out.push(['warn', `Дар 7 рӯзи охир танҳо ${l.length} рӯз пост гузошта шуд. Мунтазамӣ: ҳадди ақал 5 пост ва ҳар рӯз Stories.`]);
  return out;
}
function drawReach(svg, E) {
  const W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return;
  const a = E.slice(-28), mx = Math.max(1, ...a.map(e => e.reach)), pl = W < 520 ? 4 : 46, pb = 26, bw = (W - pl) / Math.max(1, a.length);
  let g = '';
  if (W >= 520) [0, 0.5, 1].forEach(t => { const y = (H - pb) * (1 - t) + 4; g += `<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" stroke="currentColor" opacity=".12"/><text x="${pl - 8}" y="${y + 4}" text-anchor="end" font-size="12" fill="currentColor" opacity=".6">${fmtN(mx * t)}</text>`; });
  a.forEach((e, i) => { const h = (H - pb - 4) * e.reach / mx, x = pl + i * bw + bw * 0.15; g += `<rect x="${x}" y="${H - pb - h}" width="${Math.max(2, bw * 0.7)}" height="${h}" rx="3" fill="${fcol(e.f)}"><title>${e.d}: ${fmtN(e.reach)} (${D.FMT[e.f]})</title></rect>`; });
  const step = W < 520 ? 7 : 4;
  a.forEach((e, i) => { if (i % step === 0) g += `<text x="${pl + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle" font-size="12" fill="currentColor" opacity=".6">${+e.d.slice(8)}.${e.d.slice(5, 7)}</text>`; });
  svg.innerHTML = g;
}
function drawFol(svg, E) {
  const W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return;
  const a = E.slice(-28); if (a.length < 2) { svg.innerHTML = ''; return; }
  const v = a.map(e => e.fol), mn = Math.min(...v), mx = Math.max(...v), rg = Math.max(1, mx - mn), pl = 8, pr = W < 520 ? 8 : 64, pt = 16, pb = 26;
  const X = i => pl + i * (W - pl - pr) / (a.length - 1), Y = n => pt + (H - pt - pb) * (1 - (n - mn) / rg);
  const pts = v.map((n, i) => X(i).toFixed(1) + ',' + Y(n).toFixed(1)).join(' ');
  let g = `<polygon points="${X(0)},${H - pb} ${pts} ${X(a.length - 1)},${H - pb}" fill="var(--co)" opacity=".14"/><polyline points="${pts}" fill="none" stroke="var(--co)" stroke-width="3" stroke-linejoin="round"/>`;
  g += `<circle cx="${X(a.length - 1)}" cy="${Y(v[v.length - 1])}" r="5" fill="var(--co)"/>`;
  if (W >= 520) g += `<text x="${X(a.length - 1) + 10}" y="${Y(v[v.length - 1]) + 4}" font-size="13" font-weight="700" fill="currentColor">${fmtN(v[v.length - 1])}</text><text x="${X(0)}" y="${H - 6}" font-size="12" fill="currentColor" opacity=".6">${fmtN(mn)}</text>`;
  svg.innerHTML = g;
}
let ro1, ro2;
function renderStats() {
  const p = P(), E = (st.ent[p.id] || []).slice().sort((a, b) => a.d < b.d ? -1 : 1), { l, pv } = windows(E);
  const last = E[E.length - 1];
  const kp = [];
  if (last) {
    const f0 = pv.length ? pv[pv.length - 1].fol : l[0].fol, gr = last.fol - f0;
    const rA = sum(l, 'reach'), rB = sum(pv, 'reach'), rc = rB ? (rA - rB) / rB * 100 : null;
    const eA = avg(l, ER), eB = avg(pv, ER);
    kp.push(['Обуначиён', fmtN(last.fol), `<span class="${gr >= 0 ? 'up' : 'down'}">${gr >= 0 ? '+' : ''}${fmtN(gr)}</span> дар 7 рӯз`]);
    kp.push(['Қамрав, 7 рӯз', fmtN(rA), rc === null ? 'ҳафтаи аввал' : `<span class="${rc >= 0 ? 'up' : 'down'}">${rc >= 0 ? '+' : ''}${rc.toFixed(0)}%</span> нисбат ба ҳафтаи пеш`]);
    kp.push(['ER, миёна', eA.toFixed(1) + '%', pv.length ? `<span class="${eA >= eB ? 'up' : 'down'}">${eA >= eB ? '+' : ''}${(eA - eB).toFixed(1)}</span> банд` : 'меъёр 1–3%']);
    kp.push(['Паём ва фармоиш, 7 рӯз', fmtN(sum(l, 'dm')), `${fmtN(sum(l, 'visits'))} ташрифи профил`]);
  }
  const byF = {}; E.slice(-28).forEach(e => { (byF[e.f] = byF[e.f] || []).push(e); });
  const fr = Object.keys(byF).map(f => ({ f, r: avg(byF[f], e => e.reach), er: avg(byF[f], ER), n: byF[f].length })).sort((a, b) => b.r - a.r);
  const fmx = Math.max(1, ...fr.map(x => x.r));
  const ins = insights(E);
  const best = l.slice().sort((a, b) => b.reach - a.reach)[0];
  const rep = last ? `Ҳисоботи ҳафта — ${p.name} (${p.n})\nДавра: ${l[0].d} … ${last.d}\n\nОбуначиён: ${fmtN(last.fol)} (${kp[0][2].replace(/<[^>]+>/g, '')})\nҚамрав: ${fmtN(sum(l, 'reach'))}\nER миёна: ${avg(l, ER).toFixed(1)}%\nЛайк: ${fmtN(sum(l, 'likes'))} · Шарҳ: ${fmtN(sum(l, 'com'))} · Нигоҳдорӣ: ${fmtN(sum(l, 'saves'))}\nПаём/фармоиш: ${fmtN(sum(l, 'dm'))}\nБеҳтарин пост: ${best.d}, ${D.FMT[best.f]}, қамрав ${fmtN(best.reach)}\n\nХулоса ва қадамҳои навбатӣ:\n${ins.map(x => '• ' + x[1]).join('\n')}` : '';
  const today = ymd(new Date());
  $('stats').innerHTML = `
  <div class="row" style="justify-content:space-between;margin-bottom:6px"><h2>Аналитика: ${esc(p.name)}</h2>${p.sample ? '<button type="button" class="ghost sm" id="clr">Маълумоти намунаро тоза кардан</button>' : ''}</div>
  ${p.sample ? '<p class="note" style="margin:0 0 16px">Рақамҳои поён намуна мебошанд — маълумоти воқеии Instagram-и худро ворид кунед.</p>' : '<p class="note" style="margin:0 0 16px">Рақамҳоро ҳар бегоҳ аз Instagram → «Панели касбӣ» → «Статистика» ворид кунед.</p>'}
  ${last ? `<div class="kpis">${kp.map(k => `<div class="kpi"><span>${k[0]}</span><b>${k[1]}</b><span>${k[2]}</span></div>`).join('')}</div>
  <div class="charts" style="margin-top:32px">
    <div><h3>Қамрав аз рӯи рӯз</h3><div class="row small muted" style="margin:6px 0 4px">${Object.keys(D.FMT).map(f => `<span><i class="dot" style="background:${fcol(f)}"></i> ${D.FMT[f]}</span>`).join('')}</div><div class="fig" style="min-height:260px"><svg id="g1" role="img" aria-label="Қамрав аз рӯи рӯз"></svg></div></div>
    <div><h3>Обуначиён</h3><div class="fig" style="min-height:260px;margin-top:30px"><svg id="g2" role="img" aria-label="Обуначиён"></svg></div></div>
  </div>
  <div class="charts" style="margin-top:32px">
    <div><h3 style="margin-bottom:12px">Чӣ кор кунем — маслиҳатҳо</h3><ul class="ins">${ins.map(x => `<li><i class="dot" style="background:var(--${x[0]})"></i><span>${esc(x[1])}</span></li>`).join('')}</ul></div>
    <div><h3 style="margin-bottom:12px">Форматҳо: қамрави миёна</h3><div class="bars">${fr.map(x => `<div class="bar"><div class="row" style="justify-content:space-between"><b>${D.FMT[x.f]}</b><span class="small muted">${fmtN(x.r)} · ER ${x.er.toFixed(1)}% · ${x.n} пост</span></div><div class="tr"><div class="fl" style="width:${(x.r / fmx * 100).toFixed(1)}%;background:${fcol(x.f)}"></div></div></div>`).join('')}</div>
      <h3 style="margin:28px 0 10px">Ҳисобот барои мизоҷ</h3><pre id="rep" style="max-height:220px;overflow:auto">${esc(rep)}</pre><button type="button" class="ghost sm" id="cpr" style="margin-top:10px">Нусха гирифтан</button></div>
  </div>` : '<div class="box"><h3>Ҳанӯз маълумот нест</h3><p style="margin:0">Аввалин рӯзро дар форма ворид кунед. Пас аз 3 рӯз маслиҳатҳо, пас аз 7 рӯз муқоисаи ҳафта пайдо мешавад.</p></div>'}
  <h3 style="margin:36px 0 12px">Маълумоти рӯзро ворид кунед</h3>
  <form id="ef" class="form">
    <label>Сана<input type="date" name="d" value="${today}" max="${today}" required></label>
    <label>Формати асосӣ<select name="f">${Object.keys(D.FMT).map(f => `<option value="${f}">${D.FMT[f]}</option>`).join('')}</select></label>
    ${[['reach', 'Қамрав'], ['likes', 'Лайк'], ['com', 'Шарҳ'], ['saves', 'Нигоҳдорӣ'], ['shares', 'Фиристодан'], ['fol', 'Обуначиён (ҳамагӣ)'], ['visits', 'Ташрифи профил'], ['dm', 'Паём/фармоиш']].map(([k, t]) => `<label>${t}<input type="number" inputmode="numeric" min="0" name="${k}" ${k === 'reach' || k === 'fol' ? 'required' : ''} value="${k === 'fol' && last ? last.fol : ''}"></label>`).join('')}
    <button type="submit">Сабт кардан</button>
  </form>
  ${E.length ? `<div class="scroll" style="margin-top:20px"><table><thead><tr><th>Сана</th><th>Формат</th><th>Қамрав</th><th>ER</th><th>Шарҳ</th><th>Нигоҳдорӣ</th><th>Обуначиён</th><th>Паём</th><th></th></tr></thead><tbody>
    ${E.slice(-14).reverse().map(e => `<tr><td>${e.d}</td><td>${D.FMT[e.f]}</td><td>${fmtN(e.reach)}</td><td>${ER(e).toFixed(1)}%</td><td>${fmtN(e.com)}</td><td>${fmtN(e.saves)}</td><td>${fmtN(e.fol)}</td><td>${fmtN(e.dm)}</td><td><button type="button" class="ghost sm" data-del="${e.d}" aria-label="Нест кардани ${e.d}">×</button></td></tr>`).join('')}</tbody></table></div>` : ''}
  <details style="margin-top:28px"><summary style="cursor:pointer;font-weight:700;min-height:44px">Нусхаи эҳтиётӣ (ҳамаи лоиҳаҳо)</summary>
    <p class="note">Ин матнро нусха гиред ва дар дастгоҳи дигар ба ҳамин ҷо гузоред → «Барқарор кардан».</p>
    <textarea id="bk" rows="5">${esc(JSON.stringify(st))}</textarea>
    <div class="row" style="margin-top:10px"><button type="button" class="ghost sm" id="bkc">Нусха гирифтан</button><button type="button" class="ghost sm" id="bkr">Барқарор кардан</button></div>
  </details>`;
  if (last) {
    const g1 = $('g1'), g2 = $('g2');
    if (ro1) ro1.disconnect(); if (ro2) ro2.disconnect();
    ro1 = new ResizeObserver(() => drawReach(g1, E)); ro1.observe(g1);
    ro2 = new ResizeObserver(() => drawFol(g2, E)); ro2.observe(g2);
    $('cpr').onclick = () => copy(rep);
  }
  if ($('clr')) $('clr').onclick = () => { st.ent[p.id] = []; p.sample = false; save(); renderStats(); toast('Тоза шуд'); };
  $('ef').onsubmit = ev => {
    ev.preventDefault();
    const fd = new FormData(ev.target), e = { d: fd.get('d'), f: fd.get('f') };
    ['reach', 'likes', 'com', 'saves', 'shares', 'fol', 'visits', 'dm'].forEach(k => { e[k] = Math.max(0, +fd.get(k) || 0); });
    if (p.sample) { st.ent[p.id] = []; p.sample = false; }
    const arr = st.ent[p.id] = (st.ent[p.id] || []).filter(x => x.d !== e.d); arr.push(e);
    save(); renderStats(); toast('Сабт шуд');
  };
  $('stats').querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { st.ent[p.id] = (st.ent[p.id] || []).filter(x => x.d !== b.dataset.del); save(); renderStats(); toast('Нест шуд'); }; });
  $('bkc').onclick = () => copy($('bk').value);
  $('bkr').onclick = () => {
    try { const o = JSON.parse($('bk').value); if (!Array.isArray(o.projects) || !o.projects.length) throw 0; st = o; ['ent', 'done', 'shuf'].forEach(k => { st[k] = st[k] || {}; }); save(); renderAll(); toast('Барқарор шуд'); }
    catch (e) { toast('Матн нодуруст аст'); }
  };
}

/* ---------- Соҳаҳо ---------- */
let cq = '', cs = '';
function renderNiches() {
  const q = cq.trim().toLowerCase();
  const list = NICHES.filter(x => (!cs || x.s === cs) && (!q || x.n.toLowerCase().includes(q) || SEC[x.s].n.toLowerCase().includes(q)));
  $('niches').innerHTML = `
  <h2>Соҳаҳо ва намудҳои бизнес</h2>
  <p class="muted" style="margin:8px 0 18px">${D.S.length} соҳа · ${NICHES.length} намуди бизнес × ${D.SEG.length} сегменти аудитория = <b style="color:var(--ink)">${fmtN(PROFILES)}</b> профил. Ҳар профил нақшаи рӯзонаи худро дорад. Сегментро пахш кунед — лоиҳаи нав сохта мешавад.</p>
  <label for="cq" class="small">Ҷустуҷӯ</label><input id="cq" type="search" placeholder="масалан: пицца, салон, карго…" value="${esc(cq)}" style="margin:4px 0 12px">
  <div class="chips" role="group" aria-label="Соҳа"><button type="button" data-s="" aria-pressed="${!cs}">Ҳама</button>${D.S.map(s => `<button type="button" data-s="${s.id}" aria-pressed="${cs === s.id}">${esc(s.n)}</button>`).join('')}</div>
  <p class="small muted" id="cn">${list.length} намуд</p>
  <div class="cat" id="cl">${list.map(x => `<div class="ni"><div><b>${esc(x.n)}</b><div class="s">${esc(SEC[x.s].n)}</div></div><div class="segs">${D.SEG.map((g, i) => `<button type="button" data-n="${esc(x.n)}" data-sec="${x.s}" data-g="${i}" title="${esc(g.d)}">${g.n}</button>`).join('')}</div></div>`).join('') || '<p class="muted">Чизе ёфт нашуд. Намуди наздиктаринро интихоб кунед — маслиҳатҳои соҳа мувофиқ мешаванд.</p>'}</div>`;
  const inp = $('cq');
  inp.oninput = () => { cq = inp.value; const pos = inp.selectionStart; renderNiches(); const n = $('cq'); n.focus(); n.setSelectionRange(pos, pos); };
  $('niches').querySelectorAll('[data-s]').forEach(b => { b.onclick = () => { cs = b.dataset.s; renderNiches(); }; });
  $('niches').querySelectorAll('[data-g]').forEach(b => { b.onclick = () => openForm({ s: b.dataset.sec, n: b.dataset.n, g: +b.dataset.g }); });
}

/* ---------- Лоиҳаҳо ---------- */
function renderPS() {
  $('ps').innerHTML = st.projects.map(p => `<option value="${esc(p.id)}" ${p.id === st.cur ? 'selected' : ''}>${esc(p.name)} — ${esc(p.n)}</option>`).join('');
}
function openForm(pre, edit) {
  const f = $('pform'), p = edit ? P() : null;
  const v = p || Object.assign({ name: '', s: 'food', n: 'Ресторани миллӣ', g: 0, c: 0 }, pre || {});
  f.hidden = false;
  f.innerHTML = `<form id="pf" class="form" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))">
    <h3 style="grid-column:1/-1">${edit ? 'Таҳрири лоиҳа' : 'Лоиҳаи нав'}</h3>
    <label>Номи бизнес<input name="name" required maxlength="40" value="${esc(v.name)}" placeholder="масалан: Роҳат"></label>
    <label style="position:relative">Намуди бизнес<input id="pn" autocomplete="off" required value="${esc(v.n)}" data-s="${esc(v.s)}"><div class="sugg" id="sg"></div></label>
    <label>Сегмент<select name="g">${D.SEG.map((g, i) => `<option value="${i}" ${+v.g === i ? 'selected' : ''}>${g.n} — ${g.d}</option>`).join('')}</select></label>
    <label>Шаҳр<select name="c">${D.CITIES.map((c, i) => `<option value="${i}" ${+v.c === i ? 'selected' : ''}>${c[0]}</option>`).join('')}</select></label>
    <div class="row" style="grid-column:1/-1"><button type="submit">Нигоҳ доштан</button><button type="button" class="ghost" id="pfc">Бекор</button>${edit && st.projects.length > 1 ? '<button type="button" class="ghost" id="pfd">Нест кардани лоиҳа</button>' : ''}</div>
  </form>`;
  const pn = $('pn'), sg = $('sg');
  const sug = () => {
    const q = pn.value.trim().toLowerCase();
    const m = q ? NICHES.filter(x => x.n.toLowerCase().includes(q)).slice(0, 8) : [];
    const exact = NICHES.find(x => x.n.toLowerCase() === q);
    if (exact) pn.dataset.s = exact.s;
    sg.innerHTML = exact ? '' : m.map(x => `<button type="button" data-n="${esc(x.n)}" data-s="${x.s}">${esc(x.n)} <span class="muted small">· ${esc(SEC[x.s].n)}</span></button>`).join('');
    sg.querySelectorAll('button').forEach(b => { b.onclick = () => { pn.value = b.dataset.n; pn.dataset.s = b.dataset.s; sg.innerHTML = ''; }; });
  };
  pn.oninput = sug;
  $('pfc').onclick = () => { f.hidden = true; };
  if ($('pfd')) $('pfd').onclick = () => { st.projects = st.projects.filter(x => x.id !== p.id); delete st.ent[p.id]; st.cur = st.projects[0].id; save(); f.hidden = true; renderAll(); toast('Лоиҳа нест шуд'); };
  $('pf').onsubmit = ev => {
    ev.preventDefault();
    const fd = new FormData(ev.target), nm = pn.value.trim();
    const ok = NICHES.find(x => x.n.toLowerCase() === nm.toLowerCase());
    if (!ok) { toast('Намудро аз рӯйхат интихоб кунед'); sug(); pn.focus(); return; }
    const o = { name: String(fd.get('name')).trim(), s: ok.s, n: ok.n, g: +fd.get('g'), c: +fd.get('c') };
    if (edit) { Object.assign(p, o); } else { o.id = 'p' + Date.now().toString(36); st.projects.push(o); st.ent[o.id] = []; st.cur = o.id; }
    save(); f.hidden = true; renderAll(); location.hash = 'today'; toast(edit ? 'Нигоҳ дошта шуд' : 'Лоиҳа сохта шуд');
  };
  f.querySelector('input[name=name]').focus();
  f.scrollIntoView({ block: 'nearest' });
}

/* ---------- Роутинг ---------- */
const VIEWS = { today: renderToday, week: renderWeek, stats: renderStats, niches: renderNiches };
function route() {
  const v = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'today';
  Object.keys(VIEWS).forEach(k => { $('v-' + k).hidden = k !== v; });
  document.querySelectorAll('nav.tabs a').forEach(a => { if (a.getAttribute('href') === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  VIEWS[v]();
}
function renderAll() { renderPS(); route(); }

load();
$('cnt').textContent = fmtN(PROFILES);
$('ps').onchange = () => { st.cur = $('ps').value; save(); route(); };
$('newp').onclick = () => openForm(null, false);
const eb = document.createElement('button'); eb.type = 'button'; eb.className = 'ghost'; eb.textContent = 'Таҳрир'; eb.onclick = () => openForm(null, true);
$('newp').after(eb);
window.addEventListener('hashchange', route);
renderAll();
}
