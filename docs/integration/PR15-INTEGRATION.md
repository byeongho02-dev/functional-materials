# PR #15 · 최신 main 통합 검토 — 2026-12-01

이 기록은 PR #15의 기존 외부 장비 구현을 최신 main에 맞춘 검토입니다. **PR #15 작업 브랜치에 main을 반영했으며 main 자체에는 병합하지 않습니다.** PR #10·#11도 병합하지 않습니다. 최종 main 병합과 GitHub Pages 배포는 사용자 확인 후 결정합니다.

## 비교한 버전과 통합 방식

| 대상 | 확인한 버전 | 처리 |
| --- | --- | --- |
| 최신 main | `e6ac1a7f18cbb35902d2176ba1d3fdf7ebd0387b` | PR #14 디자인과 #16 Group A가 배포된 기준 |
| PR #15 원본 | `66cf7c6ac4c1426c2d6eaf11b7da6566f09f6255` | 기존 TMP 하부 배치·외부 장비 구현을 그대로 사용 |
| 공통 조상 | `c042176e212ad21102b35f5c56b4b34a93e06553` | PR #14 반영 시점 |
| PR #10 | `705f524629612e34e2a629ccc131181dcbf27c31` | 변경 범위만 확인 |
| PR #11 | `0dec58d939b7d751b92350106595ad9a23a4cade` | #10을 포함한 후속 검토 대상으로 분리 |

PR #15는 원본 기준 19개 파일을 변경합니다. 최신 main의 Group A 변경과 공통으로 수정한 파일은 `.github/workflows/validate-fab-preview.yml` 하나입니다. Git의 일반 merge로 충돌 없이 통합됐으며, CI의 학습 검사 경로·Group A 증거와 PR #15의 장비 결과 보존 단계를 함께 유지합니다. 기존 PR 커밋을 다시 작성하거나 장비 모델을 새로 구현하지 않습니다.

## 보존 확인

[보존 스냅샷](PR15-PRESERVATION.json)에 Git 객체 해시와 정적 산출물 SHA-256을 기록했습니다.

- 홈페이지, 1~3강 HTML, HCP, 모든 학습 소스·공통 자산, npm 의존성/학습 검사 명령, 페이지 테스트, Group A 화면 증거 등 **17개 경로/디렉터리**가 최신 main과 같은 객체입니다. 디렉터리 객체 비교는 그 안의 추적 파일 전체를 포함합니다.
- `src/fab3d/`, 개발 HTML, 정적 HTML, `tests/fab3d/`, 장비 문서 등 **5개 경로/디렉터리**는 PR #15 원본과 같습니다. 통합 과정의 장비 기능 재개발은 없습니다.
- `process.js`의 사건 정의·surface-site·단계·ProcessClock 부분은 최신 main과 같은 텍스트/해시입니다. PR #15에서 바뀐 것은 생성물의 하부 배기 표시 경로와 표시용 흔들림 상한입니다. 이를 새 표면 반응·수송 solver로 표현하지 않습니다.
- 정적 HTML을 다시 생성한 결과도 PR #15 원본과 동일합니다: **700,396바이트**, SHA-256 `6fa2055ccb9328c32dba28a92bb5ebb28671dfc0ab17b8a80282f0ebb041f99f`.
- 기존 ALE 색상·화면 체계와 장비·챔버 단일 화면을 유지합니다. 새 모바일 전용 UI, Research Tools, 대규모 성능 최적화를 추가하지 않습니다.

## 장비 검토 항목

| 항목 | 기존 PR #15 구현과 이번 확인 방법 |
| --- | --- |
| TMP 하부 배치 | Main 하부 오프셋 bore → TV → GV-M → TMP. 중심 ESC와 RF bias 경로의 이격, 실제 기하 개구부와 카메라 시야를 모델/브라우저로 확인 |
| 배관·밸브 | TMP 토출 → Foreline/FV → manifold → Dry. TV 개도와 GV-M 격리 구분, 러핑 우회, backing·감속·벤트 인터록 및 밸브 형상 회전을 확인 |
| RF | 기존 Source/Bias 스위치와 발생기 램프·설명을 같은 상태로 표시. 준비 조건 회복 시 안내만 갱신하고 RF가 자동 재시작되지 않는지 확인 |
| 가스·MFC | 공급부 → MFC → 기존 분배부의 기하·선택 설명 확인. MFC는 기존 개념 배치이며 새로운 유량 제어·가스 소비 계산을 추가하지 않음 |
| 진공·LL | Main·Foreline·LL 상태, Main Dry/TMP와 LL 전용 Rotary의 독립성, 자동 펌프다운·벤트·도어·이송 인터록과 웨이퍼 ID 확인 |
| 표시·반응 연계 | Orbit/Front/Side/Top/Wafer, 절개·투명·분해, WebGL/소프트웨어 대체와 같은 사건 ID의 하부 배기 표식 확인 |

장비별 정량 clearance·가스 부하·전도도·RF 정합·압력 피드백은 기존 PR #15에서도 계산하지 않는 범위입니다. TV는 교육용 과도 배기 속도 계수이며, 0%를 인증된 기밀 격리로 해석하지 않습니다. 실장비 자료의 확인 범위와 자체 치수 가정은 [기존 장비 검토](../fab3d/EQUIPMENT-REVIEW.md)와 [진공 모델 설명](../fab3d/VACUUM.md)을 유지합니다.

## PR #10·#11의 후속 재사용 지도

PR #11의 첫 반영 커밋 `f7c83e4`의 전체 파일 트리는 PR #10 최종 커밋과 같습니다. 그 뒤 #11에서 수정·검증이 추가됐으므로 두 PR을 연달아 일괄 병합하지 않습니다. 두 PR의 기준은 Group A·장비 개선 전인 `0af9f10`입니다.

| 후보 범위 | 관련 파일 | Group B에서 검토할 내용과 통합 주의점 |
| --- | --- | --- |
| 수소저장 | `learning-hydrogen/{model,app,index}.js/html`, `content.js`, `README.md`, `tests/pages/remaining.spec.cjs` | #10의 압축/액체 용기·동일 H₂ 추적·해리 자리 차단·PCT 경로에 #11의 표면 흡착/내부 흡수 구분과 범례·라벨 수정을 함께 대조. 최신 HTML의 공통 스타일·워드마크·설명 배치를 유지하며 모델/표시/검사를 묶어서 선별 |
| MOF | `learning-mof/{model,app}.js`, `styles.css`, `README.md` 및 관련 모델·브라우저 검사 | #10의 동일 분자 ID·연속 흡착/탈착·입구/분자 같은 배율 비교에 #11의 상호관입 설명 동기화·도착 후 센서 신호를 반영하는 후보. 현재 9개 단원과 공통 스타일을 보존 |
| EMI·메타표면 | `learning-electromagnetic/{app,explore}.js`, `index.html`, `styles.css` | 내부 감쇠·전자 반응·국소 위상·9개 파 합 비교를 내용별로 검토. 현재 디자인 기준 페이지의 레이아웃을 이전 HTML/CSS로 되돌리지 않음 |
| 초전도 | `cooper-pair.js`, `cooper-pair.css`, 전자기 HTML/app, `tests/cooper-pair.test.cjs` | 독립 7단계 BCS 설명과 #11의 YBCO/BCS·임계 조건 구분은 의존 모듈·표시·검사를 함께 검토할 후보. 추가 학습 범위는 Group B 요구 확정 후 결정하며 Research Tools로 확장하지 않음 |
| 공통 테스트·실행 설정 | `tests/remaining-models.test.cjs`, `tests/pages/remaining.spec.cjs`, `tests/platform-audit.test.cjs`, `tests/pages/platform-audit.spec.cjs`, `package.json`, CI | 새 검사만 현재 실행 명령에 추가하는 방식으로 재검토. 기존 Group A 검사와 장비 30개 모델/26개 브라우저 검사를 이전 명령으로 덮어쓰지 않음 |
| #11의 Group A 추가 수정 | `learning-hcp.html`, `learning-scenes/{model3,lecture3}.js`, `learning-shared/{content,scene-core}.js` | 현재 #16과 설명이 겹칠 수 있음. SMA 구속 이력·응용 코일 고정점·HCP 보강은 별도의 차이 검토 대상으로 기록하고 이번 장비 통합에서는 가져오지 않음 |
| #11의 ALE 설명·수명주기 | `src/fab3d/{main,style}.js/css`, 개발/정적 HTML, `tests/fab3d/preview.spec.cjs` | 현재 #15의 장비 상태·RF·카메라와 겹침. 이번 작업 및 Group B 후보의 일괄 반영에서 제외하고 별도 ALE 검토로 분리 |

`docs/remaining-lessons-review.md`와 `docs/platform-review-20261129.md`는 두 PR 브랜치에 있는 과거 검수 기록입니다. 이번 통합에서 해당 구현·문서를 main 파일처럼 취급하거나 복사하지 않습니다. 선택할 때는 학술 가정·원본 자료 접근 범위와 최신 코드의 실제 입력/출력을 다시 확인해야 합니다.

권장 후속 순서는 수소저장 → MOF → 전자기/초전도입니다. 각 영역의 모델·장면·설명·검사를 한 묶음으로 대조하고, 현재 `materials-lab.css`와 Group A 공통 안내 구성의 재사용 여부를 결정합니다. 이 문서는 후보 범위를 정리한 것이며 Group B 개발이나 추가 승인을 대신하지 않습니다.

## 검증 명령과 결과 위치

```sh
node tests/sim-model.test.js
npm run test:fab:model
npm run build:fab
npm run build:fab:static
FAB_CHROMIUM_PATH=/usr/bin/chromium npm run test:fab:browser
FAB_CHROMIUM_PATH=/usr/bin/chromium npm run test:pages
git diff --exit-code -- ale-v092-fab.html
git diff --check
```

로컬은 기존 설치된 Chromium 156과 Playwright 1.58.2를 사용합니다. GitHub CI는 저장소에 고정된 Playwright Chromium을 사용합니다. 기존 코드·입력으로 전체 모델과 브라우저 검사를 수행하고, 장비·진공·이송·RF·TV 및 학습 24개 단원·다른 자료 회귀를 함께 확인합니다. 예상 검사는 장비 브라우저 26개와 페이지 브라우저 47개이며, **실제 최종 통과 수·실행 SHA·CI 링크는 PR #15의 최신 검증 결과를 기준으로 합니다.**

정적 산출물의 Vite/독립 HTML 실행, 로컬 자산 경로, 페이지 예외, 생성 파일 재현 여부를 검사합니다. 사용자 승인 전 실제 GitHub Pages 배포를 수행하지 않으므로 공개 배포 성공을 미리 주장하지 않습니다. 실제 배포와 공개 주소 확인은 승인 후의 마지막 단계입니다.
