#!/bin/sh
set -eu
bin=${FFMPEG:-ffmpeg}
A=../../assets
for f in $(seq 0 1919); do test -s "frames/$(printf "%04d" "$f").jpg"; done
"$bin" -loglevel error -y -framerate 120 -i frames/%04d.jpg -frames:v 1920 -vf 'scale=1024:576:flags=lanczos,format=yuv420p' -an -c:v libx264 -crf 23 -g 240 -preset slow -movflags +faststart "$A/harbor.mp4"
i=1;for f in 0125 0630 1130 1740;do
"$bin" -loglevel error -y -i frames/$f.jpg -vf 'scale=1024:576:flags=lanczos' -q:v 3 "$A/harbor-$i.jpg"
i=$((i+1))
done
ls -lh $A/harbor*
"$bin" -hide_banner -i "$A/harbor.mp4" -f null - 2>&1 |tail -n5
