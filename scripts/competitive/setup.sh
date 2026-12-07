#!/usr/bin/env bash
# Idempotent Android probe environment for competitive-app research.
# Re-running is always safe: every step checks before acting.
#
#   ./setup.sh              install sdk + image + AVD (probe, API 35, arm64)
#   ADX_AVD=probe2 ./setup.sh
#   ADX_API=34 ./setup.sh
#
# Deliberately NOT installed: Android Studio, Xcode, Play-Store system image,
# scrcpy. None of them are needed to read/tap/capture, and each adds RAM or
# region/Play-Integrity variables we do not want in a measurement tool.
set -euo pipefail

AVD="${ADX_AVD:-probe}"
API="${ADX_API:-35}"
IMAGE="system-images;android-${API};google_apis;arm64-v8a"
DEVICE_PROFILE="${ADX_DEVICE:-pixel_7}"

log() { printf '\n\033[1m[%s]\033[0m %s\n' "$1" "$2"; }
die() { printf '\033[31mFATAL:\033[0m %s\n' "$1" >&2; exit 1; }

# ---------------------------------------------------------------- 1. java
log 1/6 "JDK 17 (keg-only, no sudo)"
if [ -x /opt/homebrew/opt/openjdk@17/bin/java ]; then
  echo "already installed"
elif [ -x /opt/homebrew/opt/openjdk/bin/java ]; then
  echo "already installed (openjdk)"
else
  brew install openjdk@17
fi
JAVA_HOME="$(brew --prefix openjdk@17 2>/dev/null || brew --prefix openjdk)"
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"
java -version 2>&1 | head -1

# ---------------------------------------------------------------- 2. sdk
log 2/6 "Android command-line tools"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/homebrew/share/android-commandlinetools}}"
if [ ! -x "$SDK/cmdline-tools/latest/bin/sdkmanager" ] && [ ! -x "$SDK/cmdline-tools/bin/sdkmanager" ]; then
  brew install --cask android-commandlinetools
fi
if [ -x "$SDK/cmdline-tools/latest/bin/sdkmanager" ]; then
  BIN="$SDK/cmdline-tools/latest/bin"
elif [ -x "$SDK/cmdline-tools/bin/sdkmanager" ]; then
  BIN="$SDK/cmdline-tools/bin"
else
  die "sdkmanager not found under $SDK"
fi
export ANDROID_HOME="$SDK"
export PATH="$BIN:$SDK/platform-tools:$SDK/emulator:$PATH"
echo "SDK=$SDK"

# ---------------------------------------------------------------- 3. licences
log 3/6 "SDK licences"
if [ -f "$SDK/licenses/android-sdk-license" ]; then
  echo "already accepted"
else
  yes | "$BIN/sdkmanager" --licenses >/dev/null || true
fi

# ---------------------------------------------------------------- 4. packages
log 4/6 "platform-tools / emulator / system image ($API, arm64)"
need=()
[ -x "$SDK/platform-tools/adb" ] || need+=("platform-tools")
[ -x "$SDK/emulator/emulator" ] || need+=("emulator")
ls -d "$SDK"/build-tools/*/ >/dev/null 2>&1 || need+=("build-tools;35.0.0")
[ -d "$SDK/system-images/android-${API}/google_apis/arm64-v8a" ] || need+=("$IMAGE")
if [ ${#need[@]} -eq 0 ]; then
  echo "all present"
else
  "$BIN/sdkmanager" "${need[@]}"
fi

# ---------------------------------------------------------------- 5. avd
log 5/6 "AVD '$AVD'"
AVD_HOME="${ANDROID_AVD_HOME:-$HOME/.android/avd}"
if [ -f "$AVD_HOME/$AVD.avd/config.ini" ]; then
  echo "already exists"
else
  echo no | "$BIN/avdmanager" create avd -n "$AVD" -k "$IMAGE" -d "$DEVICE_PROFILE" --force
fi
CFG="$AVD_HOME/$AVD.avd/config.ini"
if [ -f "$CFG" ]; then
  # 8GB host: 2GB guest, software GPU, hardware keyboard for `adb shell input text`
  setcfg() {
    grep -qxF "$1" "$CFG" || echo "$1" >> "$CFG"
  }
  setcfg 'hw.ramSize=2048'
  setcfg 'hw.keyboard=yes'
  setcfg 'hw.gpu.mode=swiftshader_indirect'
  setcfg 'disk.dataPartition.size=4G'
  # drop earlier duplicates (e.g. ramSize=2G) so the last-wins order is unambiguous
  cp "$CFG" "$CFG.bak"
  awk -F= '
    /^[A-Za-z0-9_.]+=/ { if ($1 in pos) line[pos[$1]]=""; pos[$1]=NR }
    { line[NR]=$0 }
    END { for (i=1;i<=NR;i++) if (line[i]!="") print line[i] }
  ' "$CFG.bak" > "$CFG.tmp"
  [ -s "$CFG.tmp" ] && mv "$CFG.tmp" "$CFG"
  rm -f "$CFG.bak"
  grep -E '^(hw.ramSize|hw.lcd.width|hw.lcd.height|hw.lcd.density|hw.keyboard|hw.gpu.mode)=' "$CFG"
fi

# ---------------------------------------------------------------- 6. verify
log 6/6 "smoke check"
node "$(dirname "$0")/adx.mjs" doctor || {
  echo
  echo "doctor did not pass yet — expected if the emulator is not running."
  echo "next: node scripts/competitive/adx.mjs boot && node scripts/competitive/adx.mjs doctor"
}
echo
echo "done. adb/emulator stay off PATH by default; adx resolves them itself."
