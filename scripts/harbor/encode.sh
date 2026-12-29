#!/bin/sh
set -eu
bin=${FFMPEG:-ffmpeg}
A=../../assets
for f in $(seq 0 383); do test -s "frames/$(printf "%04d" "$f").jpg"; done
"$bin" -loglevel error -y -framerate 24 -i frames/%04d.jpg -vf 'scale=1024:576:flags=lanczos,format=yuv420p' -an -c:v libx264 -crf 25 -preset slow -movflags +faststart "$A/harbor.mp4"
i=1;for f in 0025 0126 0226 0348;do
"$bin" -loglevel error -y -i frames/$f.jpg -vf 'scale=1024:576:flags=lanczos' -q:v 3 "$A/harbor-$i.jpg"
i=$((i+1))
done
ls -lh $A/harbor*
"$bin" -hide_banner -i "$A/harbor.mp4" -f null - 2>&1 |tail -n5
