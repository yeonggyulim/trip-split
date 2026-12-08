# 모임·여행 정산기 (trip-split)

모임·여행 경비를 넣으면 **누가 누구에게 얼마 보내면 되는지 최소 송금 횟수**로 정리하고,
카카오톡 단톡방에 그대로 붙여넣을 **정산 메시지를 원클릭 복사**하는 웹앱입니다.

- 라이브: https://yeonggyulim.github.io/trip-split/
- 저장소: https://github.com/yeonggyulim/trip-split

## 기능

- **모임·참가자 관리** — 모임 이름, 참가자 일괄 추가(쉼표·줄바꿈), 4명·4건 샘플 원클릭 채우기
- **지출 입력** — 결제자·항목명·금액(원), 정산 대상자 체크(전체/일부), 1인당 부담금 즉시 표시
- **최소 이체 계산** — 각자 낸 돈과 부담액의 차액만으로 송금 목록 생성 (참가자 수 − 1건 이내)
- **카톡 정산 메시지 복사** — 총 지출, 1인당 평균, 항목별 내역, 정산 결과, 송금 안내, (선택) 총무 계좌
- **자동 저장** — `localStorage`에만 저장 (서버 전송 없음), '새 정산'으로 초기화

## 계산 규칙

- 1원 단위 나머지는 정산 대상자 순서대로 1원씩 더해 배분합니다. (예: 10,000원 ÷ 3명 → 3,334 / 3,333 / 3,333)
- 차액(`낸 돈 − 부담액`)이 양수면 받을 사람, 음수면 낼 사람입니다.
- 받을 사람·낼 사람을 큰 금액끼리 짝지어 송금 횟수를 줄입니다.
- 합이 0이 되지 않는 지출(대상자 없음 등)은 계산에서 제외합니다.

## 개발

```bash
npm install
npm run dev      # http://127.0.0.1:5173/trip-split/
npm test         # 계산 로직 테스트 (vitest)
npm run build    # 타입 검사 + dist 생성
```

## 배포

GitHub Pages는 `gh-pages` 브랜치의 정적 파일을 그대로 서빙합니다.

```bash
./deploy-gh-pages.sh
```

- Pickle GitHub App에는 `workflows` 권한이 없어 `.github/workflows`를 푸시할 수 없습니다.
  Actions로 배포하고 싶을 때는 `ci/deploy.yml`을 `.github/workflows/deploy.yml`로 옮기고
  저장소 Settings → Pages → Source를 **GitHub Actions**로 바꾸면 됩니다.
- Vite `base`는 `/trip-split/`로 고정되어 있습니다(`vite.config.ts`).
