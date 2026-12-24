#!/usr/bin/env bash
# Prepara um vídeo do celular para o card de um produto: quadrado, sem som, leve, sem dados de localização,
# começando pela parte que mostra a cor (o começo original, com a etiqueta, vai para o fim),
# e tira dele a foto real (que também é a imagem parada enquanto o vídeo carrega).
# Uso: tools/preparar-video.sh video.mp4 FIL-090 <segundo em que a cor aparece> [segundo da foto] [altura do corte, 0 a 1]
# Gera img/FIL-090-video.mp4 e img/FIL-090-real.jpg (se a foto real já existe, não mexe nela).
# Depois, no index.html: VIDEO["FIL-090"]="img/FIL-090-video.mp4" e a foto em REAL["FIL-090"].
set -euo pipefail
v=$1; id=$2; cor=$3; seg=${4:-$3}; alt=${5:-0.5}
cd "$(dirname "$0")/.."
quad="crop='min(iw,ih)':'min(iw,ih)':(iw-ow)/2:(ih-oh)*$alt"
base="[0:v]$quad,scale=540:540:flags=lanczos,fps=30,format=yuv420p"
if [ "$cor" = 0 ]; then filtro="$base[o]"
else filtro="$base,split[a][b];[a]trim=start=$cor,setpts=PTS-STARTPTS[x];[b]trim=end=$cor,setpts=PTS-STARTPTS[y];[x][y]concat=n=2:v=1[o]"; fi
ffmpeg -v error -y -i "$v" -an -map_metadata -1 -filter_complex "$filtro" -map "[o]" \
  -c:v libx264 -preset slow -crf 29 -maxrate 900k -bufsize 1800k -movflags +faststart "img/$id-video.mp4"
[ -e "img/$id-real.jpg" ] || ffmpeg -v error -y -ss "$seg" -i "$v" -frames:v 1 -map_metadata -1 -vf "$quad,scale='min(1080,iw)':-2" -q:v 4 "img/$id-real.jpg"
ls -l "img/$id-video.mp4" "img/$id-real.jpg"
