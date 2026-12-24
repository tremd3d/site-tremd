#!/usr/bin/env bash
# Prepara um vídeo do celular para o card de um produto: quadrado, sem som, leve, sem dados de localização,
# e tira dele a foto real (que também é a capa do vídeo).
# Uso: tools/preparar-video.sh video.mp4 FIL-090 [segundo da foto] [altura do corte, 0 a 1] [início] [duração]
# Gera img/FIL-090-video.mp4 e img/FIL-090-real.jpg (não troca foto que já existe: nesse caso usa -video.jpg).
# Depois, no index.html: VIDEO["FIL-090"]="img/FIL-090-video.mp4" e a foto em REAL["FIL-090"].
set -euo pipefail
v=$1; id=$2; seg=${3:-1}; alt=${4:-0.5}; ini=${5:-0}; dur=${6:-15}
cd "$(dirname "$0")/.."
quad="crop='min(iw,ih)':'min(iw,ih)':(iw-ow)/2:(ih-oh)*$alt"
foto="img/$id-real.jpg"; [ -e "$foto" ] && foto="img/$id-video.jpg"
ffmpeg -v error -y -ss "$ini" -t "$dur" -i "$v" -an -map_metadata -1 -vf "$quad,scale=640:640:flags=lanczos,fps=30,format=yuv420p" \
  -c:v libx264 -preset slow -crf 28 -maxrate 1400k -bufsize 2800k -movflags +faststart "img/$id-video.mp4"
ffmpeg -v error -y -ss "$seg" -i "$v" -frames:v 1 -map_metadata -1 -vf "$quad,scale='min(1080,iw)':-2" -q:v 4 "$foto"
ls -l "img/$id-video.mp4" "$foto"
