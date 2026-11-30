# Functional Materials 작업 기준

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
