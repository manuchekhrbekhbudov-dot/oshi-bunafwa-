#!/usr/bin/env bash
# GANJ — сохтани ролик: садо → кадрҳо → MP4 (H.264 + AAC)
# Лозим: Node.js + playwright (бо Chromium), Python 3 + numpy, ffmpeg (libx264, aac)
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p out/frames

echo "1/4  Садо…"
# Пешфарз: садои шумо — assets/soundtrack.m4a (аз сонияи MUSIC_START, 26 с).
# Агар файл набошад ё USE_SYNTH=1 — мусиқии синтезшуда аз audio.py.
MUSIC_START="${MUSIC_START:-0}"
if [ -f assets/soundtrack.m4a ] && [ "${USE_SYNTH:-0}" != "1" ]; then
  AUDIO_IN=assets/soundtrack.m4a
  AF="atrim=${MUSIC_START}:$(python3 -c "print(${MUSIC_START}+26)"),asetpts=PTS-STARTPTS,afade=t=in:d=0.25,afade=t=out:st=24.5:d=1.5,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000"
else
  python3 audio.py
  AUDIO_IN=out/audio.wav
  AF="anull"
fi

echo "2/4  Кадрҳо (780 кадр, 1080×1920, 30 к/с)…"
node render.cjs --video

echo "3/4  Якҷоя кардан: H.264 + AAC…"
ffmpeg -y -loglevel error -i out/ganj-reel-silent.mp4 -i "$AUDIO_IN" -filter_complex "[1:a]${AF}[a]" \
  -map 0:v:0 -map "[a]" -c:v copy -c:a aac -b:a 192k -ar 48000 -t 26 -movflags +faststart out/ganj-reel.mp4

echo "4/4  Кадрҳои санҷишӣ (як кадр аз ҳар саҳна)…"
node render.cjs --stills 0,1.20,6.60,9.80,13.80,17.80,21.20,25.00

ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate,nb_frames -of compact out/ganj-reel.mp4
echo "Тайёр: out/ganj-reel.mp4"
