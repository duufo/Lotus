#!/usr/bin/env bash
# Run under dbus-run-session and xvfb-run on a Linux desktop runner.
set -euo pipefail
tmp=$(mktemp -d)
export XDG_CONFIG_HOME="$tmp/config" XDG_STATE_HOME="$tmp/state"
export XDG_CACHE_HOME="$tmp/cache" XDG_DATA_HOME="$tmp/data"
mkdir -p "$tmp/Музыка Lotus"
tar --zstd -xf release-linux/Portable/Lotus-*-linux-x86_64.tar.zst -C "$tmp/Музыка Lotus"
cd "$tmp/Музыка Lotus/Lotus"
./resources/bin/yt-dlp --version
./resources/bin/deno --version
./Lotus --ozone-platform=x11 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..45}; do
  kill -0 "$pid"
  if playerctl -p lotuscloud status && test -s "$XDG_CONFIG_HOME/lotuscloud/vibecloud-data.json"; then
    playerctl -l
    test "$(playerctl -l | grep -c '^lotuscloud$')" -eq 1
    gdbus call --session --dest org.mpris.MediaPlayer2.lotuscloud --object-path /org/mpris/MediaPlayer2 --method org.mpris.MediaPlayer2.Quit
    wait "$pid"
    trap - EXIT
    exit 0
  fi
  sleep 1
done
cat "$XDG_STATE_HOME/lotuscloud/app-debug.log" || true
exit 1
