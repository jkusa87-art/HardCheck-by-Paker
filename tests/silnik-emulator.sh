#!/usr/bin/env bash
# Emulator dla próby silnik.sh: gotowy APK, brak pamięci w oknie i w tle.
# bash tests/silnik-emulator.sh <plik.apk> <pakiet> <ekran>
set -euo pipefail
apk=$1; pkg=$2; act=$3; here=$(cd "$(dirname "$0")" && pwd)
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules >/dev/null
sudo udevadm control --reload-rules; sudo udevadm trigger --name-match=kvm
sdk=$(dirname "$(find "$ANDROID_HOME/cmdline-tools" -name sdkmanager | sort -V | tail -1)"); image='system-images;android-34;google_apis;x86_64'
for n in 1 2 3; do "$sdk/sdkmanager" "$image" emulator platform-tools >/dev/null && break; [[ $n == 3 ]] && exit 1; sleep 20; done
export ANDROID_AVD_HOME="$RUNNER_TEMP/silnik-avd" PATH="$ANDROID_HOME/platform-tools:$PATH"; mkdir -p "$ANDROID_AVD_HOME"
echo no | "$sdk/avdmanager" create avd -n silnik -k "$image" -d pixel_6 --force >/dev/null
"$ANDROID_HOME/emulator/emulator" -avd silnik -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -no-snapshot > /tmp/silnik-emulator.log 2>&1 &
emu=$!; trap 'kill "$emu" 2>/dev/null || true' EXIT
timeout 300 adb wait-for-device || { tail -40 /tmp/silnik-emulator.log; exit 1; }
for n in $(seq 1 100); do [[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]] && break; sleep 3; done
[[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]] || { tail -40 /tmp/silnik-emulator.log; exit 1; }
adb shell input keyevent 82; adb install -r "$apk"
bash "$here/silnik.sh" "$pkg" "$act"
