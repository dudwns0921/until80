# 차량용 앱

웹(https://elioground.com/until80/)의 넓은 화면을 안드로이드 오토모티브(AAOS) 앱에 띄우고, 차의 배터리와 남은 충전 시간을 넘깁니다.

- 읽는 값: `EV_BATTERY_LEVEL`, `INFO_EV_BATTERY_CAPACITY`, `EV_CHARGE_STATE`, `EV_CHARGE_TIME_REMAINING`. 차가 주지 않으면 웹처럼 직접 넣습니다.
- 주행하면 차가 화면을 가리고, 다시 주차하면 보던 화면으로 돌아옵니다.
- AI 답변 원문은 앱 안에서 열고 "돌아가기"로 닫습니다.

## 에뮬레이터에서 돌려 보기

### 1. 준비

- Android Studio의 Device Manager에서 Automotive 가상 기기를 하나 만듭니다. 이 앱은 1408×792 가로 화면에서 확인했습니다.
- 앱을 빌드할 Gradle 9.1과 JDK 17 이상이 필요합니다.
- `sim.sh`는 macOS에서 썼습니다. SDK가 `~/Library/Android/sdk`에 없으면 `ANDROID_HOME`을 정해 주세요.

```sh
~/Library/Android/sdk/emulator/emulator -list-avds    # 가상 기기 이름 확인
export UNTIL80_AVD=Automotive_1408p_landscape          # 내 가상 기기 이름으로
(cd aaos && gradle assembleDebug)
```

### 2. 순서대로 해 보기

저장소 맨 위 폴더에서 실행합니다.

| 명령 | 차에서 일어나는 일 | 화면에서 볼 것 |
|---|---|---|
| `./aaos/sim.sh start` | 성수동에 주차, 배터리 34% | 가까운 급속충전소. 하나를 고르면 추천과 QR이 나옵니다 |
| `./aaos/sim.sh before 52` | 충전 전, 배터리 52% | 예상 시간이 바뀝니다 |
| `./aaos/sim.sh charging 41` | 충전 중, 41분 남음 | 차가 알려 준 시간으로 바뀌고 못 돌아올 곳이 빠집니다 |
| `./aaos/sim.sh drive` | 주행 시작 | 차가 화면을 잠급니다 |
| `./aaos/sim.sh park` | 다시 주차 | 보던 화면이 그대로 나옵니다 |
| `./aaos/sim.sh done` | 충전 끝 | "충전이 끝났어요" |
| `./aaos/sim.sh stop` | 에뮬레이터 끄기 | |

QR은 실제 휴대폰으로 찍으면 일정이 이어집니다. 차 상태를 바꿔도 휴대폰 시간은 따라 바뀌지 않습니다.

### 3. 한 번에 확인하기

```sh
node aaos/check_transitions.mjs emulator-5554 /tmp/carshots
```

내 컴퓨터의 웹을 차에서 보려면 `npm run preview`를 켜고 `gradle assembleDebug -PhomeUrl=http://localhost:4321/`로 빌드합니다.
