# Phase 2-A 진행 기록

기준 main: `93b8bbf3993cbaf2321ebd8ef7cc2466370fa6d1` (PR #23 배포 완료). 브랜치: `codex/ale-research-phase2a-data-dec14`.
이번 범위는 문헌 데이터·추출 근거·식별 가능성 평가이다. 기존 runtime, Phase 1 UI/모델, 학습 자료, 테스트·빌드 설정을 수정하지 않는다. main 병합·배포는 승인되지 않았다.

- [x] Task 1 기존 감사·로드맵·연구 계약 및 Concept 식/FC carry-over 확인; 중복 구현 없음
- [x] 네 논문 접근 범위와 공개 보조자료 위치 확인
- [x] Task 2 확보 가능한 원문 3편의 Figure별 조건 검토; Vella 원문·계수 미확보와 접근 근거 기록
- [x] Task 3 출처별 수치 주장 36건·recipe·추출/권한·eligibility 구조와 검증기 (독립 실험 36건이 아님)
- [x] Task 4 Langmuir/제거 모델의 계수 식별 가능성·한계 평가
- [x] Task 5 `data-readiness.md`, 다음 구현 범위·연구실 요청 항목
- [x] 직접 실행: 기존 모델 74개 기준 확보, 최종 87개(신규 13개 포함) 통과; legacy 모델·정적 페이지 3개·새 JSON 구조 검사 통과
- [x] 직접 실행: Jung PDF/도판 해시 확인 및 17개 좌표 환산 재현; 기존 파일 330개 바이트 보존·정적 생성물 일치·diff 검사 통과
- [x] 변경 단위 커밋·[Draft PR #24](https://github.com/byeongho02-dev/functional-materials/pull/24)·한국어 결과 정리

문헌 원문·그림·API 응답은 `/workspace/work/ale-phase2a-evidence/` 및 이전 공개 원문 보관 경로에만 둔다. 비공개 연구실 데이터는 사용하지 않는다.

브라우저 화면은 이번 변경이 없으므로 로컬 전체 브라우저 회귀를 반복 실행하지 않았다. PR CI의 기존 전체 브라우저/학습 검사는 직접 실행 결과와 구별하여 기록한다. Vella 본문 확보, 독립 보정/검증, 연구용 예측 구현은 완료 처리하지 않는다.

PR CI의 실행 head/성공·실패 및 전체 회귀 결과는 [PR checks](https://github.com/byeongho02-dev/functional-materials/pull/24/checks)와 PR 설명에 기록한다. `verification.json`은 직접 실행과 CI 전용 검사를 구별하며 CI 실행 전 통과를 가정하지 않는다.
