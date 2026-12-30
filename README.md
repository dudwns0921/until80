# 80%까지

전기차 급속충전이 끝나기 전에 걸어서 다녀올 수 있는 곳을 골라 주는 웹입니다. AI에게 추천을 물었을 때 자주 나온 곳을 먼저 보여 줍니다.

- 주소: https://elioground.com/until80/
- 쓰는 때: 급속충전기 앞에 차를 세우고, 내리기 전

## 하는 일

1. 주변 급속충전소를 고릅니다.
2. 충전 시간 안에 돌아올 수 있는 카페, 식당, 가볼 곳만 남깁니다. 5분 이상 남는 곳이 먼저입니다.
3. 그 안에서 동네 가게(AI 2곳 이상 추천), 브랜드 매장, AI 1곳만 추천한 가게 순으로, 그리고 많이 나온 순으로 보여 줍니다.
4. 차 화면의 QR을 휴대폰으로 찍으면 일정과 돌아설 시각이 이어집니다. 길 찾기는 카카오맵으로 넘깁니다.

"24번 중 17번"은 AI 6곳에 최근 4주 동안 매주 같은 질문을 했을 때 나온 횟수입니다. GenRank.com 자료로 직접 센 값이라 GenRank 순위와 다를 수 있고, 맛 점수가 아닙니다.

걷는 시간과 충전 시간은 추정입니다. 걷는 시간은 직선거리에 1.5를 곱하고 1분에 70m로 계산합니다.

## 실행

Node 22.23.4 이상이 필요합니다.

```sh
npm ci
npm run build
npm run preview
```

시험은 `npm test`와 `python3 -m unittest discover -s tests`입니다.

## 쓴 GenRank.com API

- `GET /api/v2/runs`: 새로 측정한 주가 있는지 확인
- `GET /api/v2/questions/results`: 이번 주 답변
- `GET /api/v2/questions/{slug}/results`: 지난주 답변

받은 응답으로 `public/data`를 만들어 두고 씁니다. 키는 환경 변수 `GENRANK_API_KEY`로만 읽습니다.

## 자료 출처

- AI 답변: [GenRank.com](https://www.genrank.com/ko-kr)
- 충전소: 한국환경공단 전기자동차 충전소 정보
- 가게 위치: 소상공인시장진흥공단 상가(상권)정보
- 가볼 곳 위치: Wikidata (CC0)
- 지도: OpenFreeMap, OpenMapTiles, OpenStreetMap
- 글꼴: Pretendard

코드와 시험은 Claude Code로 썼습니다.
