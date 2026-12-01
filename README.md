# 가연 META 소재 분석 대시보드 (정적 사이트)

서버 없이 파일만으로 동작하는 사이트예요. GitHub Pages 같은 정적 호스팅에 그대로 올리면 돼요.
탭은 캠페인 개요 / 메타 상세 효율 / 그룹별 효율(캠페인 × 타겟팅) / 소재별 효율 / 소재 라이브러리 5개예요.

## 폴더 구조

| 경로 | 내용 |
|---|---|
| `index.html` | 화면 틀 |
| `js/app.js` | 화면·계산 로직 (조정 가능한 값은 아래 "값 조정 위치" 참고) |
| `js/dash-shim.js` | `data/` 폴더의 JSON을 불러오는 얇은 런타임 |
| `data/*.json` | 대시보드에 보이는 데이터 |
| `images/` | 소재 이미지 (TOP 5 카드·소재 라이브러리용) |
| `fonts/`, `vendor/` | Pretendard 폰트, d3 (외부 CDN 없이 동작) |
| `scripts/sheet_to_ads.py` | 구글시트 CSV → `data/ads.json` 변환 |
| `.github/workflows/pages.yml` | 데이터 업데이트 + Pages 게시 자동화 |

## 로컬에서 먼저 보기

`index.html`을 더블클릭하면 데이터를 못 불러와요. 폴더에서 아래처럼 실행하세요.

```
npx serve .
```

## GitHub Pages로 올리기

1. GitHub에서 새 **공개(Public)** 저장소를 만들고, 이 폴더의 **내용물**을 올려요(폴더째가 아니라 안의 파일이 저장소 맨 위에 오게). `.github` 폴더도 같이 올라가야 해요.
   ```
   git init && git add . && git commit -m "가연 META 소재 분석 대시보드"
   git branch -M main
   git remote add origin https://github.com/<계정>/<저장소>.git
   git push -u origin main
   ```
2. 저장소 `Settings → Pages`에서 **Source를 `GitHub Actions`**로 바꾸세요. (`Deploy from a branch`가 아니에요)
3. `Actions` 탭에서 `데이터 업데이트 + 사이트 게시`가 도는지 확인해요. 끝나면 `https://<계정>.github.io/<저장소>/`에서 열려요. 이후 `main`에 push할 때마다, 그리고 매일 09:30(KST)에 자동으로 다시 게시돼요.

> GitHub Free에서는 Pages를 **공개 저장소**에서만 쓸 수 있고, 게시된 사이트는 누구나 열 수 있어요. `data/*.json`도 주소로 열려요(공개로 두기로 한 상태예요).

## 구글시트 → 자동 업데이트

시트에 RAW를 넣으면 매일 Actions가 시트를 읽어 `data/ads.json`을 갱신하고(바뀐 게 있을 때만 커밋), 사이트를 다시 게시해요.

1. **시트 준비**: RAW용 탭을 하나 두고 첫 줄에 아래 열 이름을 그대로 적어요. 순서는 상관없어요. **수식이 아니라 값**으로 붙여넣으세요.
   - 필수: `일자`, `캠페인`, `광고명`, `노출`, `클릭`, `광고비`
   - 있으면 좋은 것: `광고세트명`, `총DB`, `남성DB`, `여성DB`, `예약DB`, `결제수`, `가입비`
   - 한 줄은 **하루 × 광고 하나**예요. 광고비는 리포트의 **광고비(Net, 원)**를 넣으세요. 새 날짜는 아래에 이어 붙이고, 이전 줄은 지우지 마세요.
   - 일자는 `2026-12-01`처럼 적거나 날짜 서식이면 돼요. `캠페인`은 `결가점` / `미팅파티`예요(`캠페인명`의 `_con`은 자동으로 떼요).
2. **웹에 게시**: 구글시트 `파일 → 공유 → 웹에 게시`에서 **그 탭만**, 형식은 **CSV**로 게시하고 나온 주소를 복사해요. (메뉴 이름은 구글 화면에 따라 다를 수 있어요)
3. **GitHub에 주소 저장**: 저장소 `Settings → Secrets and variables → Actions → New repository secret`에서 이름 `SHEET_CSV_URL`, 값에 그 주소를 넣어요. 저장소가 공개여도 시크릿은 보이지 않아요.
4. **첫 실행**: `Actions → 데이터 업데이트 + 사이트 게시 → Run workflow`. 이후 매일 자동이에요. 시트를 고친 직후에 바로 반영하고 싶을 때도 이 버튼을 누르세요.

**안전장치** — 아래 경우에는 `data/ads.json`을 덮어쓰지 않고 Actions를 실패로 표시해요(로그에 이유가 나와요).
- 같은 일자·광고가 두 줄 이상 있을 때(중복 붙여넣기)
- 새 데이터 행이 기존보다 줄었을 때(시트 일부만 붙여넣은 경우)
- CSV 대신 웹페이지가 내려왔을 때 / 필수 열이 없을 때 / 일자·숫자를 읽지 못했을 때
- `data/ad_setup.json`에 없는 광고명은 경고만 표시해요. 새 광고를 추가했다면 `ad_setup.json`·`creative_master.json`·`creative_images.json`에도 줄을 더하세요.

로컬에서 시험하려면: `SHEET_CSV_URL="<주소 또는 file:///경로/파일.csv>" python3 scripts/sheet_to_ads.py`

## 현재 데이터

`디플랜360_가연_Daily_Report_261202.xlsx`(기준일 12/01)의 `RAW_매체` 시트를 그대로 옮긴 값이에요. 리포트 Summary와 합계가 같아요(광고비 ₩233,147 · 노출 13,241 · 클릭 428 · DB 9 · 예약 1).

## 매일 데이터 업데이트

(구글시트 자동 업데이트를 쓰지 않을 때) `data/ads.json` 한 파일에 **일자 × 광고** 행을 이어 붙이면 돼요. 일별·캠페인별·타겟팅별·소재별 화면이 모두 이 파일에서 계산돼요. 광고비는 리포트의 **광고비(Net, VAT-) 그대로** 넣으세요. 화면에서 Gross를 고르면 ×1.1로 보여줘요.

| `RAW_매체` 열 | `ads.json` 필드 |
|---|---|
| 일자 | `date` (YYYY-MM-DD) |
| 캠페인 | `camp` (결가점 / 미팅파티) |
| 광고세트명 | `adset` |
| 광고명 | `ad` (광고 세팅 시트의 소재명과 똑같이) |
| 노출 / 클릭 | `imp` / `clk` |
| 광고비 | `cost` |
| 총DB / 남성DB / 여성DB | `db` / `db_m` / `db_f` |
| 예약DB / 결제수 / 가입비 | `rsv` / `pay` / `fee` |

CTR, CPC, CPM, CVR, DB CPA, 예약 CPA, ROAS는 화면이 합계에서 다시 계산하니 넣지 않아도 돼요.

| 그 밖의 파일 | 내용 |
|---|---|
| `campaigns.json` | 캠페인 목록 (캠페인 드롭다운). 연애유형 캠페인이 시작하면 한 줄 추가 |
| `ad_setup.json` | 광고 세팅 시트(트래킹 코드·타겟팅·광고명) |
| `creative_master.json` | 소재별 속성: concept(소재 이름), appeal(소구유형), style(스타일), gender, copy, **active** |
| `creative_images.json` | 소재 키(날짜_유형_소재명) → 이미지 경로(`images/파일명`) |

- 광고명은 `날짜_유형_소재명_타겟`(예: `20261201_이미지_송년모임_ALC`) 규칙이에요. 끝의 타겟(`_ALC`, `_LAL`, `_interest_economic`, `_interest_marriage`)을 뗀 소재 키로 `creative_master.json`·`creative_images.json`을 찾아요. 마스터에 없는 소재는 '미분류'로 잡혀요.
- 인연 소재는 `creative_master.json`에서 `active: false`라 대시보드에 보이지 않아요(광고 세팅 표 4줄도 숨김). 나중에 추가할 때 `true`로 바꾸세요.
- 새 소재를 추가할 때는 `ad_setup.json`, `creative_master.json`, `creative_images.json`에 줄을 더하고 이미지를 `images/`에 넣어요.

## 값 조정 위치 (`js/app.js`)

- `kpi_cards` 계산 안의 `T=30000`: DB CPA 목표(Net 기준, Gross를 고르면 ×1.1로 맞춰 비교해요).
- `ads_g` 계산 안의 `1.1`: Gross 환산 계수(수수료 10%).
- `campaign_progress` 안의 `START`, `END`, `BUDGET`: 캠페인 기간(12/01~12/31)과 예산(₩20,000,000 Net).
- `MIN_DB`: 표 색칠·유형별 차트의 최소 표본(DB 건수).

## 주의

- 정적 사이트는 주소를 아는 사람이면 누구나 볼 수 있어요. `data/*.json` 파일도 주소로 바로 열려요. GitHub Pages는 Free 플랜에서 공개 저장소·공개 사이트만 되고, 사이트를 비공개로 게시하는 기능은 GitHub Enterprise Cloud가 필요해요. 광고비·DB를 숨겨야 하면 로그인이 붙는 호스팅(예: Cloudflare Pages + Access)이나 데이터 암호화가 필요해요. `index.html`의 `noindex`는 검색 노출만 막을 뿐 접근 제한이 아니에요.
- `data/`에 이름·연락처 같은 개인정보는 넣지 마세요.
- Pretendard 폰트는 SIL Open Font License, d3는 ISC 라이선스예요 (`fonts/`, `vendor/`에 원문 포함).
