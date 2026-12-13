#!/usr/bin/env bash
# GANJ — сохтани ролик: садо → кадрҳо → MP4 (H.264 + AAC)
# Лозим: Node.js + playwright (бо Chromium), Python 3 + numpy, ffmpeg (libx264, aac)
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p out/frames

echo "1/4  Садо (мусиқӣ + эффектҳо)…"
python3 audio.py

echo "2/4  Кадрҳо (780 кадр, 1080×1920, 30 к/с)…"
node render.cjs --video

echo "3/4  Якҷоя кардан: H.264 + AAC…"
ffmpeg -y -loglevel error -i out/ganj-reel-silent.mp4 -i out/audio.wav \
  -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart out/ganj-reel.mp4

echo "4/4  Кадрҳои санҷишӣ (як кадр аз ҳар саҳна)…"
node render.cjs --stills 0,1.20,6.60,9.80,13.80,17.80,21.20,25.00

ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate,nb_frames -of compact out/ganj-reel.mp4
echo "Тайёр: out/ganj-reel.mp4"
