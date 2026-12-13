#!/usr/bin/env bash
# GANJ — видеои дастурии «Сабти ном»: кадрҳо → садо (мусиқӣ + пахшҳо) → MP4 (H.264 + AAC)
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p out/frames
python3 sfx.py
node render.cjs --video
# мусиқӣ (assets/soundtrack.m4a) оромтар + садоҳои пахш, баландӣ −14 LUFS
ffmpeg -y -loglevel error -i out/ganj-register-silent.mp4 -i assets/soundtrack.m4a -i out/sfx.wav -filter_complex \
  "[1:a]atrim=0:30,asetpts=PTS-STARTPTS,volume=0.55,afade=t=out:st=28.3:d=1.7[m];[2:a]volume=1.0[s];[m][s]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]" \
  -map 0:v:0 -map "[a]" -c:v copy -c:a aac -b:a 192k -ar 48000 -t 30 -movflags +faststart out/ganj-register.mp4
node render.cjs --stills 1.20,6.25,10.25,15.30,17.00,19.50,22.00,24.50,28.00
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,nb_frames -of compact out/ganj-register.mp4
echo "Тайёр: out/ganj-register.mp4"
