#!/usr/bin/env bash
# Render a fresh take by default. Pass --encode to use a complete local capture.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" != "--encode" ]]; then
    python3 tools/record.py
fi
mkdir -p site
for ((i=0; i<448; i++)); do
    test -s "build/fleet-frames/$(printf '%05d' "$i").jpg"
done
ffmpeg -nostdin -hide_banner -loglevel error -y -framerate 16 -i build/fleet-frames/%05d.jpg \
    -stream_loop -1 -i web/harbor.mp3 -t 28 -c:v libx264 -threads 4 -preset medium \
    -pix_fmt yuv420p -crf 23 -maxrate 2000k -bufsize 4900k -g 32 -force_key_frames 0,5,10,16,24 \
    -af 'afade=t=in:d=0.6,afade=t=out:st=26.6:d=1.4' -c:a aac -b:a 96k \
    -metadata title="潮汐铸造 · 远洋船队 | Foundry Tide" -movflags +faststart site/voyages.mp4
cp build/fleet-frames/00045.jpg site/voyages.jpg
ffprobe -v error -show_entries stream=codec_name,width,height,duration,nb_frames site/voyages.mp4
