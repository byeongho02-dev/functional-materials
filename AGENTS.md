# Functional Materials 작업 기준

## 현재 ALE 3D 정밀 검토 (2026-12-04)

- 사용자 지시문에 따라 PR #18 `9182642`에서 별도 `codex/ale-3d-precision-dec04` 브랜치로 진행한다. 아래 Materials Learning 작업의 ALE 제외 규칙은 완료된 이전 작업의 범위이다.
- 현재 작업은 ALE의 확인된 3D 간섭·연결·표시 오류만 수정한다. Materials Learning 6테마·공통 자산과 기존 반응 계산·진공 인터록은 보존한다.
- 재개 위치는 `docs/fab3d/precision-review/RESULTS.md`와 전후 동일 카메라 캡처이다. 사용자 검토 전 main 병합·공개 배포를 하지 않는다.

- 최신 Git 상태와 `docs/integration/DEC01-PROGRESS.md`를 먼저 확인한다. 사용자 변경을 초기화하거나 검토 브랜치를 삭제하지 않는다.
- 사용자 승인 전 main 병합·강제 push·공개 배포를 하지 않는다. 후속 검토 브랜치에서는 구현·검증·단계별 커밋을 계속한다.
- ALE 외부 장비 기준은 PR #15와 `docs/integration/PR15-INTEGRATION.md`이다. TMP·배관·독립 LL Rotary·카메라·인터록을 다시 만들지 않는다.
- Materials Learning은 PR #14·#16의 디자인과 6개 테마, 1~3강 각 8단원, 수소저장 8단원, MOF 9단원을 유지한다. 삭제했던 퀴즈·반복 프롬프트를 되살리지 않는다.
- PR #11은 #10을 포함한다. 오래된 HTML/CSS/공통 학습 파일을 일괄 복사하거나 두 PR을 연속 병합하지 않는다. 모델·표시·설명·검사를 함께 선별한다.
- 반응과 표시는 하나의 ProcessClock 및 cycle/site/event ID를 따른다. FPS·카메라·그래픽 입자 예산은 반응 결과를 바꾸지 않는다.
- 문헌의 사실, 교육용 가정, 미지원 조합을 분리한다. 검증하지 않은 EPC·밀도·전압·이온 에너지·스펙트럼을 실측값처럼 표시하지 않는다. Bias 전압/전력/입사 에너지를 동일시하지 않는다.
- 신규 과학 설명에는 확인한 1차 자료·DOI·적용 조건·확인 범위를 기록한다. 미공개 실험 데이터는 저장소에 넣지 않는다.
- 새 UI는 기존 패널·접기 영역을 우선 사용한다. 대규모 성능 최적화, 모바일 전용 UI, Research Tools는 ROADMAP 범위이다.
- 변경마다 필요한 집중 검사를 하고 마지막에 통합 검사를 한다. 실패는 원인을 기록하고 수정하며, 테스트 삭제·조건 완화로 숨기지 않는다.
- 주요 명령: `npm run test:fab:model`, `npm run build:fab`, `npm run test:fab:browser`, `npm run test:learning:model`, `npm run build:fab:static`, `npm run test:pages`, `node tests/sim-model.test.js`, `git diff --check`.
- 정적 ALE HTML은 직접 편집하지 않고 원본에서 생성한다. 검증 후 생성물 일치를 확인한다. 진행·미완료·다음 위치를 남긴다.

## 이번 Materials Learning 실제 사례 고도화

- 작업 기준/재개: `docs/materials-quality-dec01/PROGRESS.md`. 이전 통합 기록은 역사적 기준으로 보존한다.
- 이번 요청은 ALE를 완전히 제외한다. `ALE-PRESERVATION.json`의 경로를 바꾸지 않는다. 공통 학습 CSS/JS가 ALE에 로드되지 않는지 확인한다.
- 실제 사례는 재사용 허가가 분명한 사진·의학/공학 일러스트를 우선한다. 제품 소개와 추상 원리 모형을 구별하고 실제 부위/부품과 모형 객체의 대응을 설명한다.
- 개별 이미지/모델과 코드의 라이선스를 별도로 확인한다. 저작자·원본·허가 URL·수정·확인일·적용 단원·과학적 한계를 ASSET_CREDITS와 페이지에 함께 기록한다.
- 기존 6테마/단원·디자인·조작을 유지하고, 학습상 필요한 보기만 선택한다. 새 라이브러리·CIF/GLB는 기존 엔진으로 부족한지/크기·정확성·허가를 확인한 뒤 채택한다.
- 자체 교육적 검수와 실제 학습자 평가를 구별한다. 기능이 없는 것을 고친 것으로 주장하지 않으며 전공/비전공 심도를 접기 영역으로 나눈다.
