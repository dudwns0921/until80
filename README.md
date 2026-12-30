# 80%까지

**급속충전하는 동안 어디까지 다녀올 수 있을까요?** 충전기 앞에 차를 세운 운전자가 내리기 전에 여는 웹입니다. AI가 자주 추천한 카페, 식당, 가볼 곳 중 충전이 끝나기 전에 걸어서 돌아올 수 있는 곳만 남깁니다.

- 써 보기: https://elioground.com/until80/ (가입 없음)
- 시연 영상: https://youtu.be/3vNUpY-pjDs (1분)
- 출처: [GenRank.com](https://www.genrank.com/ko-kr)

![휴대폰 화면: 주변 충전소, 추천, 시간 넣기, 일정, 돌아서기](docs/phone.png)

![찾은 사실, 장소, 지역 페이지](docs/pages.png)

![차 화면: 추천, 답변 원문, 주행 중 잠금, 충전 끝](docs/car.png)

## 쓰는 순서

| | 휴대폰만으로 | 차 화면에서 시작 |
|---|---|---|
| 1 | 현위치에서 가까운 급속충전소를 고릅니다 | 같습니다 |
| 2 | 충전기에 뜬 시간을 넣거나 배터리 %로 계산합니다 | 차가 배터리와 남은 시간을 알려 줍니다 |
| 3 | 시간 안에 돌아올 수 있는 곳만 남습니다 | 같습니다 |
| 4 | "이 일정으로 출발하기"를 누릅니다 | QR을 휴대폰으로 찍고 내립니다 |
| 5 | 휴대폰이 돌아설 시각을 셉니다. 일찍 도착했다고 누르면 다시 계산합니다 | 휴대폰에서 이어집니다 |

휴대폰과 차는 서로 연결되어 있지 않습니다. QR 주소에 충전소, 장소, 시간만 담아 넘깁니다. 서버도 계정도 없습니다.

## 따로 열리는 주소

| 주소 | 수 | 담긴 것 |
|---|---|---|
| [`/found/`](https://elioground.com/until80/found/) | 1 | 아래의 찾은 사실과 해당 가게 목록 |
| [`/p/장소/`](https://elioground.com/until80/p/차경-jeonju/) | 5,367 | 필요한 충전 시간, AI마다 추천한 횟수, 가까운 급속충전소 |
| `/q/질문/` | 357 | AI에게 물은 말과 추천된 곳 |
| [`/r/지역/`](https://elioground.com/until80/r/) | 80 | 카페, 식당, 가볼 곳 |
| [`/b/브랜드/`](https://elioground.com/until80/b/) | 36 | AI마다 추천한 횟수 |

모두 빌드할 때 HTML로 만들고 제목, 설명, 공유 그림([`src/lib/og.ts`](src/lib/og.ts))을 따로 답니다. 주소 목록은 [`sitemap.xml`](https://elioground.com/until80/sitemap.xml)에 있습니다. 추천 옆마다 GenRank.com 기록과 답변 원문 링크, 측정한 주가 있습니다([`src/pages/p/[slug].astro:30`](src/pages/p/[slug].astro#L30), [`src/ui/panel.ts:33`](src/ui/panel.ts#L33)).

## GenRank.com 자료에서 찾은 사실

- **충전을 30분에서 40분으로 늘리면 다녀올 수 있는 식당이 173곳에서 2,813곳으로 16배가 됩니다.** AI가 추천한 식당 4,282곳 기준입니다. 25분 식사와 직선거리로 어림한 걷는 시간을 더한 값입니다.
- **24번 물어 18번 넘게 나온 식당이 가장 많은 도시는 목포(4곳)입니다.**
- **24번 모두 추천된 곳은 5,367곳 중 국립중앙박물관과 에버랜드뿐입니다.**

위 세 가지는 [찾은 사실 화면](https://elioground.com/until80/found/)에서 가게 목록과 원문까지 볼 수 있고, [`src/lib/pages.ts:56`](src/lib/pages.ts#L56)이 빌드할 때마다 다시 셉니다.

2026년 12월 27일 주의 답변 2,232개와 그 답에 붙은 4주 기록을 셌습니다.

- **전기차 충전을 챙긴 답은 0개였습니다.** 질문이 충전을 묻지 않았으니 AI의 잘못은 아닙니다. 그래서 그 시간 계산을 이 웹이 합니다.
- **이름이 나온 12,023곳 중 한 AI가 4주 내내 추천한 곳은 2,574곳(21%)입니다.** 4,378곳(36%)은 어느 AI도 두 주 이상 추천하지 않았습니다. 그래서 오늘 답 하나가 아니라 4주 동안 나온 횟수로 줄을 세웁니다. 표기가 바뀐 가게는 따로 세어져 실제보다 덜 꾸준해 보일 수 있습니다.
- **위치를 찾은 5,367곳 중 4,784곳(89%)은 급속충전기에서 직선 540m 안입니다.**
- **전국 공용 급속충전소 21,152곳 중 13,078곳 둘레에 추천할 곳이 있습니다.** 브랜드 매장을 더한 수입니다.

숫자는 [`src/data/meta.json`](src/data/meta.json)에 있고 [`scripts/build_data.py`](scripts/build_data.py)가 셉니다. 충전을 말한 답을 찾은 방법은 [`docs/match-check.md`](docs/match-check.md)에 있습니다.

## 고르는 법

1. 걸어서 다녀오고 머무는 시간이 충전 시간을 넘으면 뺍니다. 카페 10분, 식당 25분, 가볼 곳 20분을 머문다고 봅니다.
2. 5분 이상 남는 곳을 먼저 둡니다. 덜 남으면 "빠듯해요"라고 적습니다.
3. AI 2곳 이상이 추천한 동네 가게, AI가 많이 추천한 브랜드의 가까운 매장, AI 1곳만 추천한 가게 순입니다.
4. 같은 묶음에서는 많이 나온 곳이 먼저입니다. "24번 중 17번"은 AI 6곳에 4주 동안 매주 물었을 때 나온 횟수입니다.

브랜드의 횟수는 그 매장이 아니라 브랜드가 나온 횟수라서 화면에 "브랜드 추천"이라고 적습니다. 급속충전구역에는 1시간까지만 세울 수 있어 계산도 60분에서 멈춥니다.

코드: [`src/lib/engine.ts`](src/lib/engine.ts)(시간), [`src/lib/pick.ts`](src/lib/pick.ts)(순서), [`src/lib/itinerary.ts`](src/lib/itinerary.ts)(일정)

## 쓴 GenRank.com API

| 경로 | 쓰는 곳 | 화면 |
|---|---|---|
| `GET /api/v2/runs` | [`scripts/fetch.py`](scripts/fetch.py) | 새로 잰 주가 있는지 확인, 출처 옆 측정 주 |
| `GET /api/v2/regions` | [`scripts/fetch.py`](scripts/fetch.py) | 지역별 질문 찾기 |
| `GET /api/v2/questions/results` | [`scripts/fetch.py`](scripts/fetch.py) | 추천한 곳, AI의 문장, 24번 중 나온 횟수 |
| `GET /api/v2/questions/{slug}/results` | [`scripts/fetch.py`](scripts/fetch.py) | "지난주 답에는 없던 곳" |

추천마다 GenRank.com의 기록과 AI 답변 원문으로 가는 링크, 측정한 주를 붙입니다.

응답은 저장해 두고 화면에서는 `public/data`만 읽습니다. `scripts/fetch.py`는 새 주가 나왔을 때만 다시 받습니다. 지금은 손으로 돌립니다.

```sh
export GENRANK_API_KEY=...      # 저장소에는 넣지 않습니다
python3 scripts/fetch.py week answers prev
python3 scripts/build_data.py
python3 scripts/questions.py
```

## 안 될 때 화면에 나오는 말

| 상황 | 화면 |
|---|---|
| 자료가 3초 넘게 안 옴 | "자료가 오래 걸려요. 조금만 기다려 주세요" |
| 10초가 지나거나 연결이 끊김 | "자료를 못 받았어요. 연결을 확인해 주세요"와 다시 해 보기 |
| 지도만 못 받음 | "지도를 못 받았어요. 추천은 그대로 쓸 수 있어요" |
| 시간 안에 다녀올 곳이 없음 | "이번엔 차에서 쉬세요" |

![갈 곳이 없을 때, 자료를 못 받았을 때, 잘못된 QR, 그만하기](docs/states.png)

문구는 HTML에 적혀 있습니다: [`src/pages/index.astro:51`](src/pages/index.astro#L51), [`src/pages/go.astro:8`](src/pages/go.astro#L8). 3초와 10초를 재는 코드는 [`src/ui/notice.ts`](src/ui/notice.ts)에 있습니다. 없는 주소는 [`src/pages/404.astro`](src/pages/404.astro)가 받습니다.

## 화면을 만든 기준

운전석에서 바로 읽히도록 검은 바탕에 흰 글씨를 쓰고, 초록은 고른 것과 시간에만 씁니다. 휴대폰에서는 지도 위에 아래 판이 놓이고 접기, 절반, 다 펴기로 움직입니다. 색과 글꼴은 [`src/styles/base.css`](src/styles/base.css), 첫 화면은 [`src/styles/home.css`](src/styles/home.css), 장소와 지역 페이지는 [`src/styles/page.css`](src/styles/page.css)에 있습니다.

폭 320px과 390px에서 옆으로 넘치는 화면이 없고 가장 작은 본문 글자는 14px입니다. [`scripts/check_screens.mjs`](scripts/check_screens.mjs)가 첫 화면과 일정 화면의 글자 겹침, 잘림, 단추 크기를 봅니다.

## 실행

Node 22.23.4 이상이 필요합니다. API 키 없이 돌아갑니다.

```sh
npm ci
npm run build
npm run preview    # http://localhost:4321
```

시험:

```sh
npm test
python3 -m unittest discover -s tests
node scripts/check_flows.mjs http://localhost:4321/     # 휴대폰 단독과 QR 흐름 13개, 크롬 필요
node scripts/check_screens.mjs http://localhost:4321/ /tmp/shots    # 화면마다 잘림과 겹침
```

## 차 화면 돌려 보기

실제 차가 없어도 안드로이드 차량 에뮬레이터에서 충전, 주행, 충전 끝을 바꿔 가며 볼 수 있습니다. 순서는 [`aaos/README.md`](aaos/README.md)에 있습니다. 에뮬레이터가 없으면 컴퓨터 브라우저를 넓게 열어도 차와 같은 배치가 나옵니다.

## 알고 쓸 점

- 걷는 시간은 직선거리에 1.5를 곱하고 1분에 70m로 계산한 추정입니다. 실제 길은 카카오맵으로 넘깁니다.
- 충전 시간도 추정이라 충전기에 뜬 시간을 넣는 편이 맞습니다.
- 나온 횟수는 맛 점수가 아니고, 직접 센 값이라 GenRank 순위와 다를 수 있습니다.
- 영업시간은 자료에 없습니다. 일정 화면에 "영업 중인지 확인" 링크를 둡니다.
- 휴대폰 화면이 꺼지면 알림이 울리지 않을 수 있습니다.
- 차량용 앱은 에뮬레이터에서만 확인했습니다. 실제 차는 배터리 값을 주지 않을 수 있습니다.

## 자료와 도구

- AI 답변: [GenRank.com](https://www.genrank.com/ko-kr)
- 충전소: 한국환경공단 전기자동차 충전소 정보
- 가게 위치: 소상공인시장진흥공단 상가(상권)정보
- 가볼 곳 위치: Wikidata (CC0)
- 지도: OpenFreeMap, OpenMapTiles, OpenStreetMap
- 글꼴: Pretendard
- 코드와 시험은 Claude Code로 썼고, 무엇을 만들지와 화면 방향은 사람이 정했습니다.
