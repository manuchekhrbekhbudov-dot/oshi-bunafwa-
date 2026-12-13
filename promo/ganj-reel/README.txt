GANJ — ролики рекламавии амудӣ (26 сония)
==========================================

Натиҷа
  out/ganj-reel.mp4          — ролики тайёр: 1080×1920, 30 к/с, 780 кадр, H.264 + AAC 48 kHz
  out/ganj-reel-end-of-track.mp4 — ҳамон ролик, садо аз 13.47 то 39.47 с (бо анҷоми табиии мусиқӣ)
  out/frames/t-*.png         — як кадр аз ҳар саҳна (барои санҷиш)

Садо
  assets/soundtrack.m4a — садои шумо (аз видеои 40-сонияи фиристодашуда). build.sh онро пешфарз истифода мебарад:
    ./build.sh                       → аз сонияи 0, дар охир 1.5 с нарм хомӯш мешавад
    MUSIC_START=13.47 ./build.sh     → 26 сонияи охир
    USE_SYNTH=1 ./build.sh           → мусиқӣ ва садоҳои синтезшуда (audio.py)
  Баландӣ: −14 LUFS (loudnorm), пик ≈ −1.5 dBTP.

Лоиҳаи таҳриршаванда
  scene.html   — ҳамаи элементҳо ва матнҳо (тарҳ, рангҳо, ҳарфҳо — CSS)
  scene.js     — ҳамаи ҳаракатҳо: window.renderAt(сония). Вақти ҳар саҳна дар сарлавҳаи файл.
  audio.py     — мусиқии асил (~120 BPM, Am–F–C–G) ва садоҳо (чоп, фиристодан, скан, зангӯла)
  render.cjs   — кадрҳоро бо Chromium (Playwright) мегирад ва ба ffmpeg медиҳад
  build.sh     — ҳамаашро аз нав месозад
  assets/GANJ.svg — логотип (бетағйир)
  fonts/       — Inter Medium/SemiBold/Bold/Black (OFL 1.1, ниг. LICENSE-Inter.txt)

Сохтан аз нав
  Лозим: Node.js 18+, пакети «playwright» бо Chromium, Python 3 + numpy, ffmpeg бо libx264 ва aac.
    npm i playwright && npx playwright install chromium     (агар насб набошад)
    pip install numpy                                        (агар насб набошад)
    ./build.sh
  Ё қадам ба қадам:
    python3 audio.py
    node render.cjs --video
    ffmpeg -y -i out/ganj-reel-silent.mp4 -i out/audio.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart out/ganj-reel.mp4

Пешнамоиш
  scene.html?play      — дар браузер бе садо, бо суръати воқеӣ
  scene.html?t=12.5    — як лаҳзаи муайян
  node render.cjs --stills 4.3,9.6,17.6   → out/frames/

Таҳрири зуд
  • Матнҳо: дар scene.html (сарлавҳаҳо .h, корти чек, огоҳиҳо, охир).
  • «45 такси» ва суръати чоп: scene.js → TYPED, TYPE_START, TYPE_STEP, SEND_AT
    (агар вақтро иваз кунед, ҳамон рақамҳоро дар audio.py ҳам иваз кунед — садои чоп).
  • Рақамҳо: 50 сомонӣ (90% / 10%) ва 750 аз 1 000 (75%) — scene.js, саҳнаҳои 4 ва 5.
  • Рангҳо: scene.html → :root (--night #09091A, --violet #8B5CF6, --blue #3B82F6, --gold #FBBF24).

Саҳнаҳо
  0–3     «Пулам куҷо рафт?»            тангаи тиллоии G чарх мезанад, нур аз канор мегузарад, танга гузаришро мепӯшонад
  3–7.5   «Дар Telegram нависед»        @Ganj_tj_bot · «45 такси» ҳарф ба ҳарф → Таксӣ · 45 сомонӣ · Сабт шуд
  7.5–11  «Ё чекро акс гиред»           чеки нон, хатти кабуди скан → Нон · 5 сомонӣ
  11–14.5 «Ҳисоботи рӯз»                доира 50 сомонӣ: Таксӣ 45 (90%), Нон 5 (10%)
  14.5–18.5 «Барои сафар пасандоз кунед» бахши тиллоӣ → офтоб болои Искандаркӯл · 750 аз 1 000 сомонӣ · 75%
  18.5–22 «Сари вақт ёдрас мекунем»     зангӯла ду бор → 08:00 Вақти дору · 09:00 Зодрӯзи модар
  22–26   «Ройгон оғоз кунед»           GANJ · @Ganj_tj_bot · hisob-pro.onrender.com (аз 23.2 с бе ҳаракат)

Ҷойи холӣ барои Reels: аз рост ~160 px ва аз поён ~380 px матни муҳим нест.
