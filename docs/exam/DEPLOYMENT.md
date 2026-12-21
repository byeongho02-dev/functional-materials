# 현재 운영 전환

사용자가 화면 내 가입 반영본의 배포를 승인했다. PR #26의 최신 검사를 확인한 뒤 main에 반영하고 GitHub Pages 시험 버튼을 현재 공개 가입 화면에 연결한다. 이전의 main 병합·홈페이지 연결 승인 대기 문구는 승인 전 기록이다. 공개 시험 입구 v2와 비공개 채점 서버 v26의 공유 범위·DB·문항·응시 기록·관리자 OTP는 변경하지 않는다. Pages 연결 안내에 남아 있던 Google 필수 문구만 현재 가입 방식으로 바로잡는다.

> 후속 운영 기본값은 [SELF-REGISTRATION.md](SELF-REGISTRATION.md)의 직접 가입이다. Google 클라이언트 ID가 없는 상태에서도 화면에서 등록하고 응시하며, main 병합과 홈페이지 연결은 별도 승인 대기다. 아래 Google 필수 전환 내용은 이전 단계의 기록이다.

공개 학습 홈페이지와 6테마·3D·ALE는 유지한다. 홈페이지 `/exam/`은 새 공개 입구 `https://materials-exam-live-bh02.elatedbroth4.chatgpt.site/exam/`으로 연결한다. 브라우저는 이 출처에서만 로그인·답안 저장을 요청하고, 입구 서버가 기존 소유자 전용 채점 서버로 제한된 API 요청을 전달한다. 기존 채점 서버의 공유 정책·D1·적용 SQL·기록은 그대로다.

[STUDENT-ACCESS.md](STUDENT-ACCESS.md)의 Google 필수·본인 관리자+OTP·기본 1회·중복 없는 승인 재응시를 적용한다. 실제 Google 클라이언트 ID의 최초 등록 전에는 응시자 입장을 닫아 두고 연결 대기를 표시한다. 운영자의 실제 ID 없이 Google 인증 완료로 보고하지 않는다.

공개 입구 빌드: `node scripts/build-exam-gateway.mjs <별도 Site 소스 경로> <해당 Site ID>`. 공개된 화면 자산·중계 모듈만 빌드하며 문제은행·SQL·계정·저장소 바인딩을 포함하지 않는다. `EXAM_BACKEND_BEARER`는 공개 입구의 native secret, 같은 값의 `EXAM_GATEWAY_TOKEN`은 기존 채점 서버의 native secret으로만 설정한다. 값은 Git·클라이언트·빌드 인자에 넣지 않는다. 적용 SQL을 정리한다는 이유로 재작성하지 않는다.

## 이전 PR #25 홈페이지 배포 당시 기록

### GitHub Pages 배포 범위

> 아래는 PR #25의 첫 홈페이지 배포 당시 기록이다. 이후 사용자가 요청한 시험 로그인 페이지 공개와 운영 정책 전환은 [STUDENT-ACCESS.md](STUDENT-ACCESS.md)를 따른다. Google의 실제 클라이언트 ID 최초 연결 여부는 별도로 확인한다.

사용자가 현재 검토본의 배포를 요청하여 PR #25를 검수 후 main에 반영한다. 이전 보고서의 main 병합·공개 배포 보류는 당시 상태의 기록이다.

- 공개 학습 홈페이지: `https://byeongho02-dev.github.io/functional-materials/`
- 시험 입구: 홈페이지의 학습 자료 → 시험 보기 또는 `/functional-materials/exam/`.
- 실제 시험: 기존 `materials-six-themes-review-bh02.elatedbroth4.chatgpt.site`의 `/exam/`으로 이동한다. 로그인·채점·답안 저장은 이 서버와 같은 출처에서 처리한다.
- 기존 시험 Site의 소유자 1명 전용 공유 정책을 유지한다. 이번 홈페이지 배포로 다른 방문자의 시험 접근을 허용하지 않는다. Google 클라이언트 ID 최초 연결도 대기 상태다. 따라서 이번 배포는 일반 응시자를 위한 공개 시험 운영 개시와 구별한다.

`exam/bootstrap.js`는 정확한 GitHub Pages 출처·저장소 경로에서만 시험 서버로 연결한다. 응시자/관리자/Google 입구와 Google 설정 매개변수만 전달하고 임의 목적지 매개변수는 전달하지 않는다. Node 검토 서버와 개인 Site에서는 기존 `app.js`를 로드한다. GitHub Pages에서 존재하지 않는 `/api/exam`을 요청하지 않으며, 타사 쿠키나 CORS 허용 확대를 추가하지 않는다. 비밀번호·OTP·본인 전용 관리자 제한은 그대로다.

새 브라우저 검사는 모의 Pages 출처에서 실제 학습 홈 → 시험 버튼 → 고정 시험 서버 URL 이동, 관리자 설정 경로 전달, 임의 redirect 무시, Pages API 요청 0건을 확인한다. 외부 Site 응답을 모의 처리한 이동 검사이며 실제 외부 인증 성공으로 해석하지 않는다. 기존 서버 인증·시험·모바일 검사는 별도로 실행한다.

배포 전 최신 head의 GitHub 검사 3개를 확인하고 예상 head SHA를 고정하여 병합한다. 병합 후 Pages 빌드와 실제 홈페이지·시험 진입 스크립트 응답을 확인한다. 과학 콘텐츠·6개 테마·3D·ALE·문항은행·DB 마이그레이션·기존 공유 범위는 변경하지 않는다.
