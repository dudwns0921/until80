# 차량용 앱

웹(https://elioground.com/until80/)의 넓은 화면을 AAOS 앱 안에 띄우고, 차의 배터리와 남은 충전 시간을 넘긴다.

- 읽는 값: `EV_BATTERY_LEVEL`, `INFO_EV_BATTERY_CAPACITY`, `EV_CHARGE_STATE`, `EV_CHARGE_TIME_REMAINING`. 차가 주지 않으면 웹처럼 직접 넣는다
- 주행하면 차가 화면을 가리고, 다시 주차하면 보던 화면으로 돌아온다
- AI 답변 원문은 앱 안에서 열고 "돌아가기"로 닫는다

빌드는 Gradle 9.1, JDK 17 이상으로 `gradle assembleDebug`. 배포된 웹을 연다. 이 컴퓨터의 웹을 보려면 `npm run preview`를 켜고 `-PhomeUrl=http://localhost:4321/`을 붙인다.
직접 해 보기: `./aaos/sim.sh start`, 그다음 `before`, `charging 41`, `drive`, `park`, `done`.
전환 확인: `node aaos/check_transitions.mjs emulator-5554 /tmp/carshots`
