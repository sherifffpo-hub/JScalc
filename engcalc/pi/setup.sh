#!/usr/bin/env bash
# EngCalc kiosk setup for Raspberry Pi OS (Bookworm or newer, desktop image).
# Run once from inside the engcalc folder:  bash pi/setup.sh
set -euo pipefail
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
URL="file://$APP_DIR/index.html"

sudo apt-get update
# Browser package name differs between releases
sudo apt-get install -y chromium-browser 2>/dev/null || sudo apt-get install -y chromium
# Offline fonts (the app falls back to these when there is no internet)
sudo apt-get install -y fonts-ibm-plex fonts-noto-core || true

BROWSER="$(command -v chromium-browser || command -v chromium)"
FLAGS="--kiosk --noerrdialogs --disable-infobars --disable-session-crashed-bubble --disable-pinch --overscroll-history-navigation=0 --check-for-update-interval=31536000 --password-store=basic"

# labwc (default compositor on newer Bookworm images)
mkdir -p "$HOME/.config/labwc"
grep -q "engcalc" "$HOME/.config/labwc/autostart" 2>/dev/null || \
  echo "$BROWSER $FLAGS \"$URL\" & # engcalc" >> "$HOME/.config/labwc/autostart"

# wayfire (older Bookworm images)
if [ -f "$HOME/.config/wayfire.ini" ] && ! grep -q "engcalc" "$HOME/.config/wayfire.ini"; then
  printf '\n[autostart]\nengcalc = %s %s "%s"\n' "$BROWSER" "$FLAGS" "$URL" >> "$HOME/.config/wayfire.ini"
fi

echo "Done. Reboot with: sudo reboot"
