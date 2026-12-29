# 코코나라와 달콤아재 자사몰 후기

예약·결제와 분리된 Worker입니다. 손님이 남긴 후기는 운영자가 확인한 뒤에만 공개됩니다. 관리자 화면, 구매 인증, 포인트 지급, 스마트스토어 후기 수집은 포함하지 않습니다.

## 후기 확인과 공개

관리용 키가 있는 운영자 컴퓨터에서 이 폴더로 이동하세요. 두 매장에서 기존 관리용 키 하나를 사용합니다. 명령에서 매장을 생략하면 코코나라를 선택합니다.

### 코코나라

```sh
node moderate.mjs list
node moderate.mjs list 다음커서
node moderate.mjs approve 후기ID
node moderate.mjs reject 후기ID
node moderate.mjs remove 후기ID
```

### 달콤아재

```sh
node moderate.mjs --store dalkom list
node moderate.mjs --store dalkom list 다음커서
node moderate.mjs --store dalkom approve 후기ID
node moderate.mjs --store dalkom reject 후기ID
node moderate.mjs --store dalkom remove 후기ID
```

### 공통 검수 절차

- `list`로 대기 중인 후기를 20개씩 확인합니다. 다음 페이지가 있으면 `nextCursor` 값을 사용합니다.
- 승인 전 개인정보, 광고 링크, 욕설이 있는지 확인하세요. 고객 만족도나 별점은 승인 기준이 아닙니다.
- `approve`는 공개합니다. `reject`는 대기 중인 후기를 삭제합니다. `remove`는 이미 공개된 후기를 삭제합니다. 삭제하기 전에 ID를 확인하세요.
- 이미 공개된 후기의 ID는 해당 매장의 공개 목록에서 확인합니다. 운영자 경로는 관리용 키가 필요하며 브라우저에서 보낸 `Origin` 헤더가 있으면 거부합니다.
- 목록은 공개 전 고객 작성 내용을 포함하므로 로그나 저장소에 올리지 마세요. 관리용 키 파일도 마찬가지입니다.

## 연동

`https://feedback.udosignature.com`에서 다음 경로를 사용합니다.

| 매장 | 공개 목록 및 접수 | 운영자 검수 | 후기 선택 항목 |
| --- | --- | --- | --- |
| 코코나라 | `/reviews` | `/moderation` | `vehicle`에 `pami`, `open`, `coco` 또는 `other` |
| 달콤아재 | `/dalkom/reviews` | `/dalkom/moderation` | `menu`에 `peanut`, `hallabong`, `latte` 또는 `other` |

두 매장은 각각 독립된 저장소를 사용합니다. 대기열과 공개 목록, 별점 평균, 중복 확인, 요청 횟수 제한은 매장별로 적용됩니다. 다른 매장의 선택 항목을 함께 보내면 접수가 거부됩니다.

- 공개 경로의 `GET`은 승인된 후기를 최신순으로 6개씩 보냅니다. 응답에는 `items`, `nextCursor`, 전체 공개 건수 `total`, 공개 후기 평균 `average`가 있습니다. 다음 페이지는 `?cursor=...`로 요청합니다. 마지막 페이지의 커서와 후기가 없을 때의 평균은 `null`입니다.
- 공개 경로의 `POST`에는 JSON으로 `rating`(정수 1~5), `nickname`(1~16자), 위 표의 매장별 선택 항목, `body`(10~1,000자), `website`(빈 문자열)를 보냅니다. 접수 시 HTTP 201과 `{"status":"pending"}`, 오류 시 `error`와 한국어 `message`를 보냅니다.
- 각 항목에 ID, 접수 시각, 상태, 출처(`direct`)를 기록합니다. 브라우저에서 출처나 상태를 지정할 수 없습니다. 나중에 외부 후기를 이관할 때는 전용 경로와 원본 ID 중복 검사가 필요합니다.
- 연락처나 주문번호는 요청하지 않습니다. 입력 필터가 모든 개인정보를 인식하지는 못합니다. 사용자 입력은 화면에 일반 텍스트로만 출력하세요.
- 단시간 요청 제한에는 Cloudflare의 접속 주소 기반 카운터를 사용합니다. 후기 데이터베이스에는 접속 주소를 저장하지 않습니다. 같은 닉네임·본문은 24시간 내 중복 등록할 수 없습니다. 요청 출처 제한은 구매 인증 수단이 아닙니다.

## 배포와 로컬 확인

Node.js 24와 Wrangler 4로 테스트합니다. 기존 Worker에 달콤아재를 추가할 때는 코드를 배포하면 됩니다. 기존 키와 마이그레이션 설정은 그대로 유지합니다. 아래 키 생성과 등록은 새 Worker를 처음 설정할 때만 필요합니다.

```sh
wrangler deploy
node moderate.mjs init
wrangler secret put REVIEW_MODERATION_TOKEN < "$HOME/.config/udosignature/coco-reviews.token"
```

`init`은 현재 사용자만 읽고 쓸 수 있는 키 파일을 만들며 기존 파일을 덮어쓰지 않습니다. 키를 잃어버린 경우 새 키를 만들고 Worker의 값도 함께 교체하세요. 이후 코드만 변경할 때는 `wrangler deploy`만 실행합니다. SQLite 저장소는 기존 `BOOK` 바인딩과 `ReviewBook` 클래스를 사용합니다. 코코나라 인스턴스명은 `coconara`, 달콤아재 인스턴스명은 `dalkom`입니다. 인스턴스명을 바꾸면 기존 후기에 접근할 수 없습니다.

Wrangler와 같은 node_modules의 Miniflare로 로컬 통합 검사를 실행합니다. 이 검사는 외부 요청을 보내거나 운영 데이터베이스에 쓰지 않습니다.

```sh
NODE_PATH="$(dirname "$(command -v wrangler)")/.." node test.cjs
wrangler deploy --dry-run
wrangler dev --local --var DEV:1 --port 8793
```

로컬 API 주소는 코코나라 `http://127.0.0.1:8793/reviews`, 달콤아재 `http://127.0.0.1:8793/dalkom/reviews`입니다. 배포 설정에는 `DEV`를 넣지 마세요. 운영 중 브라우저에서 요청할 수 있는 출처는 코코나라 `https://coconara.udosignature.com`, 달콤아재 `https://dalkom-aje.udosignature.com`으로 각각 제한됩니다. 출처가 없는 공개 요청은 승인된 목록 조회만 가능합니다.
