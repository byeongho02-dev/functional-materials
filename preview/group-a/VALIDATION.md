# Group A 실행 검증

기준: `c042176e212ad21102b35f5c56b4b34a93e06553`. 브랜치: `feature/materials-learning-group-a`.

- 기존 모델 검사: MOF 92,353 · 수소 48,402 · 1~3강 252,546개 확인 항목 통과.
- 추가 Node 테스트 8개 통과: 이상 BCC/FCC/HCP의 거리·이웃·중복, 공유 원자 수, ABAB 층, 숨김·절개·원자 ID, 24단원 자료 매핑.
- 정적 테스트 3개 통과. JavaScript 구문·상대 리소스 경로·중복 ID 검증 통과.
- 전체 기존+새 페이지 브라우저 테스트 **47개 통과**(약 7.7분).
- 마지막 문구·비교표 상태 보존 보완 후 Group A 브라우저 **3개 재검사 통과**(약 30초).
- 기준 버전과 24단원×4단계의 기존 기하·그래프 수치 **192회 비교 일치**. 새로운 결정 선택 분기와 문장·범례 이름은 이 비교에서 제외.
- ALE·전자파 차폐·수소·MOF 소스와 기존 공통 스타일 변경 없음. 정적 ALE 생성 파일도 원래 SHA-256 `90804740587c58d1dd595972cdaac07ffef52aeb25bdb96e10f8f5f71c1a08a9` 유지.

`npm run test:learning:model`, `FAB_CHROMIUM_PATH=/usr/bin/chromium npm run test:pages`로 실행했습니다. 로컬 Chromium 156.0.8078.79, Playwright 1.58.2를 사용하며 CI는 고정 Playwright Chromium을 사용합니다. 선택적 Linkedom은 미설치로 생략됐고 실제 DOM/CSS/WebGL 검사는 수행했습니다.

PNG는 실제 브라우저 캡처입니다. PC 1440×1000과 모바일 390×844의 페이지, BCC/FCC/HCP 확대 영역, WebGL 없는 HCP의 소프트웨어 투영 화면을 포함합니다. 모바일은 기존 공통 반응형 스택이며 별도 UI가 아닙니다. 기준 전자파 차폐 화면도 비교를 위해 캡처했습니다.

47개 전체 실행 보고와 추가 3개 보고는 별도로 보존합니다. GitHub Actions는 전체 실행 JSON과 `preview/group-a/`를 `learning-integration-evidence`에, 24단원×기존 5개 화면 크기의 상세 캡처를 강의별 아티팩트에 보관합니다. 커밋별 CI·병합·배포 결과는 PR에서 확인합니다.

과학적 보완·전체 변경 파일·재사용 규칙·자료 접근 범위 및 남은 검증은 [Group A 검수 문서](../../docs/group-a-review.md)에 기록했습니다. 원본 PDF 재대조, 비전공자 학습 효과 연구, 실제 휴대기기·보조공학 검증은 수행하지 않았습니다.
