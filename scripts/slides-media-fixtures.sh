#!/bin/sh
# Original synthetic fixtures, licensed MIT with OpenDesk. Requires local ffmpeg; not shipped to browsers.
set -eu
ffmpeg -y -v error -f lavfi -i 'sine=frequency=440:sample_rate=8000:duration=2' -c:a pcm_s16le fixtures/slide-tone.wav
ffmpeg -y -v error -f lavfi -i 'color=c=green:s=160x90:r=10:d=2' -c:v libx264 -pix_fmt yuv420p -movflags +faststart fixtures/slide-video.mp4
