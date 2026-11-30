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
| 4 Group B | 구현·집중 검증 완료 | #11 선별 통합. 5개 폭에서 수소 8단원·MOF 9단원·전자기·BCS 7단계 신규 화면 검사 통과 |
| 5 Group A 잔여 | 구현·집중 검증 완료 | SMA 이력/응용 코일 2건 수정·HCP 간격/키보드/링크·생체 설명 보완. 24단원 유지 |
| 6 화면 검수 | 진행 중 | 360–1440px, 실제 SVG/WebGL/software 화면 캡처. 그래프 축·slider 값 일치 수정 |
| 7 최종 검증 | 실행 중 | 모델/빌드/정적/기존 sim 검사 통과. Pages 전체 실행 후 집중 수정 검증, ALE 전체·CI 예정 |
| 8 향후 계획 | 문서 작성 완료 | AGENTS·ROADMAP·ALE/Group B 과학 검증 문서. 최종 결과/CI를 이어 기록 |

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

### 선별 통합과 검수 보완

- Group B의 순수 검사 15/15 및 5개 폭의 새 학습 화면 검사 5/5 통과. 기존 모델 검사도 통과했다. `DEC01-SCIENCE-REVIEW.md`에 재사용 지도·출처·이번 확인 범위·원본 PDF 미확인을 기록했다.
- 새로 가져온 platform-audit 검사 3건은 첫 전체 실행에서 상태 추적 지표가 연결되지 않아 실패했다. 최신 엔진에 draw/resource 계측을 선별 연결했다. 기존 진공 엔진도 독립적으로 동작하므로 idle 검사에서는 두 모형을 모두 정지시킨다. 과거 별도 이론 패널 선택자는 현재 ALE 분석 펼침 영역으로 연결하며 내용 검사(RIE·자기 제한)를 유지/보강했다. 수정 후 집중 재검증 예정.
- 일시정지 3D 재그리기 및 BFCache 복원은 #11 구현을 현재 장비·진공·입자 레이어에 맞춰 선별했다. 진공 압력·이송이 바뀌면 계속 갱신한다. 뒤로 가기 검사도 추가했다.
- `ROADMAP.md`는 성능·모바일·Research Tools·장기 확장을 후속 작업으로 구분한다. 이번에 전문 분석 도구·실측 스펙트럼·새 테마를 추가하지 않았다.

### 실제 캡처 후 MOF 여백 수정

확장된 기체 조건의 긴 설명 때문에 오른쪽이 약 1500px까지 늘고 왼쪽 3D 아래에 여백이 생기는 것을 실제 캡처에서 확인했다. 고급 기체 조건만 기존 실험 아래의 넓은 접기 영역으로 이동했다. 3D·기본 압력·결과는 기존 두 열에 유지하며 ID와 이벤트·9단원을 보존한다. 펼친 상태에서도 양쪽 높이 차이를 검사하도록 기존 브라우저 검사를 보강했다. 자세한 캡처는 `preview/remaining-review/mof/*/gas-controls.png`에 보존한다.
