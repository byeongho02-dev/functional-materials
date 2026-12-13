# ALE 연구 기반 Phase 1

기준: main `6e9890c4af6f520b6209205b4f6380ed30bc47bb` / 개발 브랜치 `codex/ale-research-foundation-dec13`.
범위는 Task 01–04이다. main 병합·공개 배포는 보류한다. 기존 checkout의 미커밋 변경은 건드리지 않는다.

## 체크리스트

- [x] 최신 원격 main·PR·작업 디렉터리 확인, 격리 worktree 생성
- [x] Concept 계산·UI 기준 확보: 기존 모델 59/59, Vite 빌드 성공; PC/모바일 기준 캡처
- [ ] Task 01: 현재·레거시 계산 감사 및 기준 회귀 검사
- [ ] Task 02: 기본 Concept 유지, Research 입력·N/A·출처·내보내기 연결
- [ ] Task 03: 13개 DOI 재확인, 확인 수준·추출 위치·권한 기록
- [ ] Task 04: 단위별 입력, 플라즈마 어댑터·표면 상태·사이클 엔진 계약 분리
- [ ] Phase 2–5 의존 관계·선행 데이터 로드맵
- [ ] 전체 모델·브라우저·정적 생성·보존 검사 및 최종 화면 검토
- [ ] 변경 단위 커밋·Draft PR·한국어 결과 보고

## 기준 검사

`npm run test:fab:model`: 59 통과. `npm run build:fab`: 성공. 기존 번들 크기 경고는 있으며 성능 개선 범위는 아니다.
`tests/fixtures/ale-concept-baseline.json`은 이 커밋의 기존 모델 실행값이며 실험·보정 데이터가 아니다.
원문 PDF/XML, 다운로드 헤더 및 변경 전 캡처는 저장소 밖 `/workspace/work/ale-research-dec13-evidence/`에 보관한다. 원문/그림은 재배포하지 않는다.
