#!/bin/bash
# 차량 에뮬레이터에서 가상 충전과 주행을 해 본다. 쓰는 법: ./aaos/sim.sh start|before [%]|charging [분]|drive|park|done|stop
set -eu
SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
AVD="${UNTIL80_AVD:-Automotive_1408p_landscape}"
APP=com.elioground.until80
HERE="$(cd "$(dirname "$0")" && pwd)"

find_car() {
  local s
  for s in $("$SDK/platform-tools/adb" devices | awk '/^emulator-.*device$/{print $1}'); do
    [ "$("$SDK/platform-tools/adb" -s "$s" emu avd name 2>/dev/null | head -1 | tr -d '\r')" = "$AVD" ] && { echo "$s"; return; }
  done
  return 0
}
CAR="$(find_car)"
car() { "$SDK/platform-tools/adb" -s "$CAR" "$@"; }
need() { [ -n "$CAR" ] || { echo "차량 에뮬레이터가 꺼져 있어요. 먼저 ./aaos/sim.sh start"; exit 1; }; }
root() { car root >/dev/null; car wait-for-device; }
put() { car shell dumpsys android.hardware.automotive.vehicle.IVehicle/default --set "$1" -a 0 "$2" "$3" >/dev/null; }
number() { [[ "$1" =~ ^[0-9]+$ ]] && [ "$1" -ge "$2" ] && [ "$1" -le "$3" ] || { echo "${2}부터 ${3}까지의 숫자를 넣어 주세요"; exit 1; }; }
# 가상 차의 배터리는 150kWh
battery() { put 0x11600309 -f "$(( $1 * 1500 + 100 )).0"; }

case "${1:-}" in
  start)
    if [ -z "$CAR" ]; then
      echo "에뮬레이터를 켜는 중이에요. 1분쯤 걸려요"
      nohup "$SDK/emulator/emulator" -avd "$AVD" -no-snapshot-save >/tmp/until80-emulator.log 2>&1 &
      for _ in $(seq 1 60); do sleep 2; CAR="$(find_car)"; [ -n "$CAR" ] && [ "$(car shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; done
      need; sleep 5
    fi
    root
    car reverse tcp:4321 tcp:4321 >/dev/null # -PhomeUrl=http://localhost:4321/ 로 만든 앱일 때
    APK="$HERE/app/build/outputs/apk/debug/app-debug.apk"
    [ -f "$APK" ] || { echo "앱 파일이 없어요. aaos 폴더에서 gradle assembleDebug 를 먼저 하세요"; exit 1; }
    car install -r -g "$APK" >/dev/null
    car shell cmd car_service emulate-driving-state park >/dev/null
    battery 34; put 0x11400F41 -i 3; put 0x11400F43 -i 0
    U="$(car shell am get-current-user | tr -d '\r')"
    # 가상 차를 성수동에 세운다. 위치가 꺼져 있으면 현위치를 찾지 못한다
    car shell cmd location set-location-enabled true --user "$U"
    car emu geo fix 127.0559 37.5446 >/dev/null
    car shell am force-stop --user "$U" "$APP"
    car shell am start --user "$U" -n "$APP/.MainActivity" >/dev/null
    echo "열었어요. 화면에서 충전소를 고르세요" ;;
  before) need; root; N="${2:-34}"; number "$N" 1 99; battery "$N"; put 0x11400F41 -i 3; put 0x11400F43 -i 0; echo "충전 전, 배터리 $N%" ;;
  charging) need; root; N="${2:-41}"; number "$N" 1 60; put 0x11400F43 -i "$((N * 60))"; put 0x11400F41 -i 1; echo "충전 중, ${N}분 남음" ;;
  done) need; root; put 0x11400F41 -i 2; echo "충전 끝" ;;
  drive|park) need; car shell cmd car_service emulate-driving-state "$1" >/dev/null; [ "$1" = drive ] && echo "주행 중" || echo "주차" ;;
  stop) need; car emu kill >/dev/null; echo "에뮬레이터를 껐어요" ;;
  *) sed -n 2p "$0"; exit 1 ;;
esac
