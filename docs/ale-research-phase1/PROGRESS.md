# ALE 연구 기반 Phase 1

기준: main `6e9890c4af6f520b6209205b4f6380ed30bc47bb` / 개발 브랜치 `codex/ale-research-foundation-dec13`.
범위는 Task 01–04이다. main 병합·공개 배포는 보류한다. 기존 checkout의 미커밋 변경은 건드리지 않는다.

## 체크리스트

- [x] 최신 원격 main·PR·작업 디렉터리 확인, 격리 worktree 생성
- [x] Concept 계산·UI 기준 확보: 기존 모델 59/59, Vite 빌드 성공; PC/모바일 기준 캡처
- [x] Task 01: 현재·레거시 계산 감사 및 기준 회귀 검사
- [x] Task 02: 기본 Concept 유지, Research 입력·N/A·출처·내보내기 연결
- [x] Task 03: 13개 DOI 재확인, 확인 수준·추출 위치·권한 기록
- [x] Task 04: 단위별 입력, 플라즈마 어댑터·표면 상태·사이클 엔진 계약 분리
- [x] Phase 2–5 의존 관계·선행 데이터 로드맵
- [x] 전체 모델·브라우저·정적 생성·보존 검사 및 최종 화면 검토
- [x] 변경 단위 커밋·Draft PR #23·결과 문서 및 한국어 보고 준비

## 기준 검사

`npm run test:fab:model`: 59 통과. `npm run build:fab`: 성공. 기존 번들 크기 경고는 있으며 성능 개선 범위는 아니다.
`tests/fixtures/ale-concept-baseline.json`은 이 커밋의 기존 모델 실행값이며 실험·보정 데이터가 아니다.
원문 PDF/XML, 다운로드 헤더 및 변경 전 캡처는 저장소 밖 `/workspace/work/ale-research-dec13-evidence/`에 보관한다. 원문/그림은 재배포하지 않는다.

## 최종 검증 완료

- 연구 계약/단위/출처/기준 회귀 포함 모델 74/74 통과. 학습 모델 검사 통과. 정적 구조 3/3 통과.
- 신규 Research 집중 검사에서 기존 지표와 충돌한 선택자를 별도 data-research-metric으로 수정했고 재검사 통과.
- 최종 로컬 ALE 브라우저 46/46, Pages 브라우저 69/69 통과 (fail/flaky/skip 0). 학습·정적·legacy·보존 검사 통과.
- 구현 head 1dcda7d의 CI 2개 workflow 성공. 결과/검사 한계: RESULTS.md.
- 1dcda7d: Research 진입 시 기존 vacuum.running도 저장/정지/복구, 진공 방정식/인터록은 유지.
- 이후 변경은 문서·검토 캡처와 CI trigger 경로 추가이다. main 병합·공개 배포 없음.
- 커밋: 7530db8 감사·기준, 1ad5654 연구 계약·문헌, 1fcaad8 모드·보존·CI.
