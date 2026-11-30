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
| 1 플라즈마 | 구현·집중 검증 완료 | 기존 챔버와 확대창에 6종 구분·bulk/sheath 경로를 같은 Clock으로 연결 |
| 2 표면반응 | 구현·집중 검증 완료 | Model A/B, 재료별 원자 모식도, FC 공급/소비/잔류, 별도 비개질 sputter, 미지원/null |
| 3 Recipe/그래프 | 구현·집중 검증 완료 | 실제 반응에 쓰는 입력·목표 cycle, 6개 그래프, 같은 출발층의 반쪽 반응 비교 |
| 4 Group B | 선별 통합 진행 | #11 모델/앱/설명/검사 선별 및 HTML 3-way 통합. 최신 공통 스타일·원리 영역 유지 |
| 5 Group A 잔여 | 오류 확인·수정 진행 | SMA 구속 이력 및 응용 코일 연결 오류 2건을 재현. #11의 해당 수정만 적용해 집중 검사 통과 |
| 6 화면 검수 | 대기 | 새 장면 집중 캡처 후 기존 단원·모바일·fallback 회귀 |
| 7 최종 검증 | 대기 | 기존 명령·추가 모델 검사·생성물·CI; 중복 전체 실행을 피함 |
| 8 향후 계획 | 진행 중 | AGENTS 기준 작성; ROADMAP·과학 검증·미완료 위치 보완 예정 |

## 구현 원칙

ProcessClock·기존 site/event ID·진공 및 이송 인터록을 유지한다. 신규 입자 표시 개수로 반응량을 계산하지 않는다.
논문에서 확인한 현상과 정성 모형의 계수를 분리하고, 실측 정량 모델이 없는 입력에는 물리 단위를 붙이지 않는다.
FC 전구체의 공급량 제어와 실제 자기제한 반응을 구별한다. 지원 근거 없는 gas/material 조합은 EPC를 산출하지 않는다.
4강 PDF 원본은 현재 기준 자료에 없으며, 원본과 직접 대조했다고 쓰지 않는다.

## 완료한 집중 검증과 재개 위치

- `npm run test:fab:model`: 기존 30건 + 신규 12건 **42/42 통과**.
- 신규 ALE 브라우저 검사 **4/4 통과**: 산화막 구조·FC 층·3개 에너지 조건·6개 그래프, Source/Bias OFF, 미지원 gas/material, 모바일 software 3D와 압력/사건 조작.
- 그래프 반쪽 반응의 가로축 숫자/설명 겹침 및 빠른 비교 버튼의 slider step과 실제 bias 미세 차이를 수정했다. 모델과 표시 일치를 추가 검증하여 해당 집중 검사 **1/1 재통과**.
- `npm run build:fab`, `npm run build:fab:static` 성공. 생성 HTML은 원본에서 재생성했다. 최종 통합 검사는 Group B 완료 후 한 번 실행한다.
- 화면 증거: `preview/ale-reactions/` (최종 CI artifact에도 보존 예정).
- 신규 파일: `recipe.js`, `plasma.js`, `plasma-view.js`, `process-ui.js`, `reactions.test.mjs`, `reactions.spec.cjs`. 기존 Clock·Surface·3D 표시 연결만 확장했다. 장비 Geometry·진공 모델은 변경하지 않았다.
- 문헌/가정/미지원 범위: `docs/fab3d/SCIENCE-DEC01.md`.

다음 작업: Group B의 #11 선별 소스와 #4 대비 BCS 변경을 검수하고, HCP 보강 페이지·SMA 잔여 수정만 마친다. 이후 모든 기존 브라우저 회귀와 최종 CI를 실행한다.
main 병합·공개 배포: 하지 않음. 단계마다 이 문서와 커밋을 갱신한다.
