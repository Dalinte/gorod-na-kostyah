#!/usr/bin/env bash
# Насколько изменился вид: tools/look.sh <папка до> <папка после>. Больше 40 дБ глаз не различает, меньше 30 видно сразу.
# Рядом кладёт листы «до, после, разница ×4» в <папка после>/diff-*.png
set -eu
for a in "$1"/*.png; do
  n=$(basename "$a"); b="$2/$n"; [ -e "$b" ] || continue
  db=$(ffmpeg -hide_banner -i "$a" -i "$b" -lavfi psnr -f null - 2>&1 | grep -o 'average:[0-9.inf]*' | cut -d: -f2)
  ffmpeg -hide_banner -loglevel error -y -i "$a" -i "$b" -filter_complex "[0]split[x][y];[1]split[z][w];[y][w]blend=all_mode=difference,lutrgb=r=val*4:g=val*4:b=val*4[d];[x][z][d]hstack=3,scale=2880:-1" "$2/diff-$n"
  echo "$n: $db дБ"
done
