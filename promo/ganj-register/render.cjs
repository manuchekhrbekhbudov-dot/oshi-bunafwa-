// Сохтани кадрҳо аз scene.html бо Playwright ва фиристодан ба ffmpeg.
//   node render.cjs --stills 0,1.5,5 ...   → out/frames/t-<сония>.png (барои санҷиш)
//   node render.cjs --video                → out/ganj-register-silent.mp4 (бе садо; build.sh садоро илова мекунад)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const W = 1080, H = 1920;
const root = __dirname;
const out = path.join(root, 'out');
fs.mkdirSync(path.join(out, 'frames'), { recursive: true });

(async () => {
  const args = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.join(root, 'scene.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => (i.onload = r))))));
  const fps = await page.evaluate(() => window.FPS);
  const dur = await page.evaluate(() => window.DURATION);
  const total = Math.round(fps * dur);

  if (args[0] === '--stills') {
    for (const s of (args[1] || '').split(',').filter(Boolean)) {
      const t = Number(s);
      await page.evaluate((x) => window.renderAt(x), t);
      await page.screenshot({ path: path.join(out, 'frames', `t-${t.toFixed(2)}.png`) });
    }
  } else if (args[0] === '--video') {
    const target = path.join(out, 'ganj-register-silent.mp4');
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(fps), '-movflags', '+faststart', target], { stdio: ['pipe', 'inherit', 'inherit'] });
    const started = Date.now();
    for (let i = 0; i < total; i++) {
      await page.evaluate((x) => window.renderAt(x), i / fps);
      const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % 60 === 0) process.stdout.write(`кадр ${i}/${total} (${((Date.now() - started) / 1000).toFixed(0)} с)\n`);
    }
    ff.stdin.end();
    await new Promise((r, j) => ff.on('close', (c) => (c === 0 ? r() : j(new Error('ffmpeg ' + c)))));
    console.log(`тайёр: ${target} — ${total} кадр`);
  }
  await browser.close();
  if (errors.length) { console.error('Хатоҳои саҳифа:', errors); process.exit(1); }
})();
