// 🧪 Санҷиши суръат бо 1 000 000 корбар (базаи ganj_load). Сервер: BASE=http://localhost:4200
// node scripts/loadtest/bench.mjs
const BASE = process.env.BASE || 'http://localhost:4200';
const DUR = Number(process.env.DUR || 12_000); // мс барои ҳар санҷиш
const CONC = Number(process.env.CONC || 50);
const N_USERS = 1_000_000;

const rnd = (n) => 1 + Math.floor(Math.random() * n);
const ip = () => `10.${rnd(250)}.${rnd(250)}.${rnd(250)}`; // ҳар дархост — «IP»-и дигар (то лимити воридшавӣ халал нарасонад)
const phone = (i) => '+99290' + String(i).padStart(7, '0');

async function req(method, path, { cookie, body } = {}) {
  const t0 = performance.now();
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip(), origin: BASE, ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const txt = await res.text();
  return { ms: performance.now() - t0, status: res.status, setCookie: res.headers.get('set-cookie'), txt };
}

const pct = (a, p) => a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))];
async function run(name, fn, { dur = DUR, conc = CONC } = {}) {
  const lat = [];
  let err = 0, n = 0;
  const end = performance.now() + dur;
  await Promise.all(
    Array.from({ length: conc }, async () => {
      while (performance.now() < end) {
        try {
          const r = await fn();
          n++;
          if (r.status >= 400) err++;
          lat.push(r.ms);
        } catch {
          err++;
        }
      }
    }),
  );
  lat.sort((a, b) => a - b);
  const row = { name, rps: +(n / (dur / 1000)).toFixed(1), p50: +pct(lat, 50).toFixed(0), p95: +pct(lat, 95).toFixed(0), p99: +pct(lat, 99).toFixed(0), errors: err, total: n };
  console.log(JSON.stringify(row));
  return row;
}

async function login(i) {
  const r = await req('POST', '/api/auth/login', { body: { login: phone(i), password: 'parol1234' } });
  if (r.status !== 200) throw new Error(`login ${i}: ${r.status} ${r.txt.slice(0, 120)}`);
  return r.setCookie.split(';')[0];
}

const results = [];
console.log(`BASE=${BASE} CONC=${CONC} DUR=${DUR}ms`);
results.push(await run('GET /api/health', () => req('GET', '/api/health')));
results.push(await run('GET /api/auth/registration (count users)', () => req('GET', '/api/auth/registration')));

// воридшавӣ (scrypt — бори CPU)
const cookies = [];
results.push(
  await run('POST /api/auth/login (scrypt)', async () => {
    const r = await req('POST', '/api/auth/login', { body: { login: phone(rnd(N_USERS)), password: 'parol1234' } });
    if (r.status === 200 && cookies.length < 400) cookies.push(r.setCookie.split(';')[0]);
    return r;
  }, { conc: 16 }),
);
const ck = () => cookies[rnd(cookies.length) - 1];
results.push(await run('GET /api/auth/me', () => req('GET', '/api/auth/me', { cookie: ck() })));
results.push(await run('GET /api/accounts', () => req('GET', '/api/accounts', { cookie: ck() })));
results.push(await run('GET /api/transactions', () => req('GET', '/api/transactions', { cookie: ck() })));
results.push(await run('GET /api/reports/dashboard', () => req('GET', '/api/reports/dashboard', { cookie: ck() })));
results.push(
  await run('POST /api/transactions', async () => {
    const c = ck();
    const uid = (await (await fetch(BASE + '/api/accounts', { headers: { cookie: c, 'x-forwarded-for': ip() } })).json()).accounts[0].id;
    return req('POST', '/api/transactions', { cookie: c, body: { type: 'EXPENSE', amount: '12', accountId: uid, occurredAt: '2026-12-13T10:00' } });
  }),
);

// админ (соҳиб = корбари №1)
const owner = await login(1);
results.push(await run('GET /api/admin/stats', () => req('GET', '/api/admin/stats', { cookie: owner }), { conc: 4 }));
results.push(await run('GET /api/admin/users', () => req('GET', '/api/admin/users', { cookie: owner }), { conc: 4 }));
results.push(await run('GET /api/admin/users?q=… (ҷустуҷӯ)', () => req('GET', `/api/admin/users?q=${encodeURIComponent('Корбар ' + rnd(N_USERS))}`, { cookie: owner }), { conc: 4 }));

console.log('\nRESULTS ' + JSON.stringify(results));
