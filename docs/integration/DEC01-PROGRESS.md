# 2026-12-01 통합 개선 진행 기록

## 기준과 재개 위치

- 사용자 요청: ALE 내부 플라즈마·Si/Cl₂/Ar 및 SiO₂/C₄F₈/Ar 반응을 우선 구현하고, Group B의 기존 검토 코드를 선별 통합한다.
- main: `e6ac1a7f18cbb35902d2176ba1d3fdf7ebd0387b` (#14 디자인, #16 Group A).
- 후속 기준: PR #15 `d2d77f688e4f920ed6f54750531d51a5a881dabc`. main이 조상임을 확인했다. 외부 장비를 재개발하지 않는다.
- 작업 브랜치: `codex/platform-integration-dec01`. 별도 worktree를 만들었으며 기존 worktree는 변경하지 않았다. 시작 시 양쪽 작업 트리는 깨끗했다.
- 원본: #11 `0dec58d`, #10 `705f524`, #4 `a2d5d62`. #11이 #10을 포함한다는 기존 재사용 지도를 확인했다. 일괄 병합하지 않는다.
- 기준 CI: [46448175394](https://github.com/byeongho02-dev/functional-materials/actions/runs/46448175394), 정적 검사 [46448175534](https://github.com/byeongho02-dev/functional-materials/actions/runs/46448175534) 성공. 기존 73개 브라우저 검사는 기준 증거로 재사용한다.
- 의존성은 기존 lockfile 그대로 설치했다. Three.js 0.182.0·Playwright 1.58.2, 로컬 Chromium 156. 새 외부 패키지는 추가하지 않았다.

## 단계별 상태

| Phase | 상태 | 다음 작업 / 기록 |
| --- | --- | --- |
| 0 기준 통합 | 완료 | 기존 PR15 보존 문서·장비·Group A 기준 및 깨끗한 시작 상태 확인 |
| 1 플라즈마 | 모델 완료·화면 진행 | Clock에 가열/해리/이온화/여기·기체 공급 사건 추가, plasma.js 대표 궤적; 화면 연결 예정 |
| 2 표면반응 | 모델 완료·화면 진행 | Model A/B, FC 공급/소비/잔류, 별도 비개질 sputter, 미지원/null 구현. 원자 그림 연결 예정 |
| 3 Recipe/그래프 | 대기 | 실제 반응에 쓰는 정성 입력만 제공; 같은 사건에서 포화·window·sputtering·깊이 지표 계산 |
| 4 Group B | 대기 | #11에서 수소→MOF→전자기/BCS 순서로 기능 단위 선별 |
| 5 Group A 잔여 | 대기 | SMA 구속 이력·코일 고정점·HCP·생체 설명 차이만 확인 |
| 6 화면 검수 | 대기 | 새 장면 집중 캡처 후 기존 단원·모바일·fallback 회귀 |
| 7 최종 검증 | 대기 | 기존 명령·추가 모델 검사·생성물·CI; 중복 전체 실행을 피함 |
| 8 향후 계획 | 진행 중 | AGENTS 기준 작성; ROADMAP·과학 검증·미완료 위치 보완 예정 |

## 구현 원칙

ProcessClock·기존 site/event ID·진공 및 이송 인터록을 유지한다. 신규 입자 표시 개수로 반응량을 계산하지 않는다.
논문에서 확인한 현상과 정성 모형의 계수를 분리하고, 실측 정량 모델이 없는 입력에는 물리 단위를 붙이지 않는다.
FC 전구체의 공급량 제어와 실제 자기제한 반응을 구별한다. 지원 근거 없는 gas/material 조합은 EPC를 산출하지 않는다.
4강 PDF 원본은 현재 기준 자료에 없으며, 원본과 직접 대조했다고 쓰지 않는다.

## 다음 시작 위치

`src/fab3d/process.js`, `surface.js`, `main.js`와 신규 반응 모듈을 검토한다. 기존 96개 기본 사건과 4단계/12초 기본 recipe 호환성을 유지하며 확장한다.
문헌 조사 결과는 별도 과학 검증 문서에 DOI·적용 조건·미확인 범위와 함께 기록한다.

### 모델 집중 검사

`npm run test:fab:model`: 기존 30건과 신규 12건, **42/42 통과**.
`src/fab3d/recipe.js`, `plasma.js`, 확장 `process.js`, `tests/fab3d/reactions.test.mjs` 및
`docs/fab3d/SCIENCE-DEC01.md`를 추가했다. 기존 장비 Geometry·진공 모델은 수정하지 않았다.
현재 모델만 연결됐으며 UI에서 가스/재료/조건을 바꾸는 화면과 그래프는 다음 단계이다.
다음 구현: SurfaceView의 표면/플라즈마 확대, recipe UI, 같은 사건의 분석 그래프를 main에 연결.

main 병합·공개 배포: 하지 않음. 완료된 단계마다 이 문서를 갱신하고 커밋한다.
