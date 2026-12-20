# 응시자 구글 로그인

응시자는 Google 계정으로만 로그인하고, 관리자는 기존 ID·비밀번호와 OTP 인증을 유지한다. Google 계정에는 사이트 비밀번호를 만들거나 임시 비밀번호를 발급하지 않는다. 처음 인증한 Google 계정은 서버가 정한 시험 그룹의 응시자로 등록된다. 이름·이메일·요청의 role 값을 보고 관리자 권한을 부여하지 않는다.

## 운영자가 한 번 설정하기

1. Google Cloud에서 프로젝트를 선택하고 Google Auth Platform의 브랜딩·대상을 설정한다. 개인 Gmail로 검토할 경우 외부 앱으로 설정하고 필요한 테스트 사용자를 등록한다.
2. 클라이언트 종류를 **웹 애플리케이션**으로 선택한다. 승인된 JavaScript 원본에 아래 주소를 등록한다. `/exam/` 경로는 넣지 않는다.

   `https://materials-six-themes-review-bh02.elatedbroth4.chatgpt.site`

3. 관리자 입구 `/exam/?view=admin&setup=google`에서 비밀번호와 OTP로 인증한다. **응시자 구글 로그인 연결**에 발급된 `.apps.googleusercontent.com` 클라이언트 ID를 붙여넣고 저장한다.
4. 응시자 입구 `/exam/?view=student`에서 실제 Google 계정 인증을 확인한다. 해당 브라우저의 로그인 계정이 전환되므로 관리자 검토를 계속하려면 응시자 테스트를 별도 브라우저 프로필/시크릿 창에서 진행할 수 있다.

클라이언트 ID는 앱을 식별하는 공개 값이다. Google 비밀번호나 클라이언트 보안 비밀키를 입력하지 않는다. 이 구현은 GIS 팝업의 JavaScript callback을 사용하므로 별도의 redirect URI·client secret·Gmail/Drive 권한·유료 API를 요구하지 않는다. Google Cloud의 허용 원본이 실제 접속 주소와 일치해야 한다. 앱의 공개 여부·동의 화면·테스트 사용자 설정은 Google Cloud에서 관리한다.

관리자 화면에 저장한 ID는 담당 그룹의 비공개 D1 설정에 보관하며 다음 요청부터 적용한다. ID가 변경되면 진행 중 로그인 요청과 해당 그룹의 Google 세션을 종료한다. 기존 답안·응시 횟수·결과는 유지한다. 서버 운영자가 `EXAM_GOOGLE_CLIENT_ID`를 설정한 경우 해당 값이 우선하며 웹 관리자 화면은 읽기 전용이다.

## 현재 미리보기의 상태

이번 검토본의 게시 시점에는 실제 소유자 클라이언트 ID가 아직 등록되지 않았다. 관리자가 설정 화면에 등록하면 즉시 활성화된다. `/exam/?view=google`은 Google 입구의 설정 대기 상태를 보여 주며 로그인 성공을 가장하지 않는다. 본인 전용 검토본은 미설정 상태에서 기존 예시 계정 체험을 유지한다. 관리자가 클라이언트 ID를 저장하면 기본 응시자 입구도 자동으로 Google 모드로 전환된다. 공개 Node/Worker 어댑터의 기본값은 Google 모드이며, 설정이 없으면 Google 인증을 거부한다. 기존 계정 검토는 명시적인 `EXAM_STUDENT_AUTH_MODE=accounts` 호환 설정으로만 선택한다.

실제 Google 계정 로그인은 소유자 Google Cloud 설정 후 확인해야 한다. 로컬 테스트는 테스트용 SDK 응답과 jose로 서명한 합성 ID 토큰을 사용한다. 합성 제공자·서명 키·토큰 발급 경로는 테스트 서버에만 있고, 앱·Worker·개인 미리보기에는 배포하지 않는다. Google 연결이 완성됐다고 이 테스트만으로 주장하지 않는다.

## 계정과 기록의 연결

Google이 발급한 고유 `sub`를 계정 식별자로 사용한다. 이메일·표시 이름이 바뀌어도 같은 계정의 답안과 결과를 유지한다. 이메일이 같다는 이유로 기존 비밀번호 계정이나 다른 Google 계정을 합치지 않는다. 기존 예시 계정 UUID와 기록은 보존한다.

로그인에는 검증한 이름·이메일과 최소 계정 식별정보만 사용한다. Google ID 토큰·access token·refresh token은 DB에 저장하지 않는다. 응시 시작 시 이름·이메일을 기록에 별도로 보관해 나중의 프로필 변경이 과거 응시자를 바꾸지 않게 한다. Google의 표시 이름은 법적 이름·학번 확인을 대신하지 않는다. 현재 응시 제한은 Google 계정 단위이며 여러 계정을 가진 동일인을 자동으로 구별하지 못한다.

## 보안 구현

- **Google Identity Services**: 공식 `https://accounts.google.com/gsi/client`에서 로그인 버튼을 로드한다. 관리자 입구와 학습·3D 페이지에는 이 스크립트를 불러오지 않는다.
- **jose 6.3.1, MIT**: 고정된 Google 공개 키 HTTPS endpoint로 RS256 서명·발급자·클라이언트 대상·유효기간·발급 시각·고유 식별자·검증 이메일·nonce를 확인한다. 단순 JWT decoding 결과로 인증하지 않는다.
- **로그인 요청 결합**: 서버가 발급한 nonce를 HttpOnly/SameSite 쿠키에 결합하고 5분 후 만료한다. nonce는 해시로 보관하고 한 번만 원자적으로 소비한다. 다른 브라우저·만료·동시 재사용을 거부한다.
- **요청·세션 보호**: 동일 Origin·전용 헤더, 기존 HttpOnly/SameSite/Secure 세션, 서버 역할·담당 그룹 검사를 유지한다. 실패 검증은 브라우저별 6회/10분 제한, 요청 발급은 주소별 300회/10분의 기본 제한을 적용한다. 원문 IP는 제한 테이블에 저장하지 않는다. 이는 완전한 봇·DDoS 방어 제품은 아니다.
- **화면 보안 정책**: Google의 필요한 script/frame/connect/style 경로만 CSP에 추가하고 popup용 COOP를 적용한다. 다른 도메인을 포괄 허용하지 않는다.
- **관리자 설정 보호**: Google 클라이언트 ID 저장도 기존 관리자 역할·담당 그룹·유효한 OTP 인증을 요구한다. Google 응시자에게는 관리자 기능이나 사이트 비밀번호 재발급을 허용하지 않는다.

Google 로그인 자체와 jose 라이브러리는 유료 보안 구독을 요구하지 않는다. 시험 서버·DB의 무료 한도와 개인정보 보관·관리자 복구·정답 공개 시점은 실제 운영 전에 별도로 정한다. Google 인증·사이트 로그아웃·물리적인 응시자 본인 확인·부정행위 감지는 서로 다른 기능이다. 기존 화면 이탈 경고와 서버의 응시 제한은 유지한다.

## 파일과 검증

`google-identity.mjs`, `google-settings.mjs`, `google-admin.mjs`가 인증·설정 저장을 담당한다. `security-headers.mjs`는 Node와 개인 Worker가 같은 CSP/COOP를 사용하도록 한다. UI는 `exam/google-signin.js`, 기존 `app.js`·HTML·CSS에 연결했다. Node migration0003과 개인 Site migration0005를 추가하며 이미 적용된 SQL은 바꾸지 않는다.

검증 명령은 `npm run test:exam`, `npm run test:exam:google`, 기존 `npm run test:exam:browser`, 모바일 설정 검사다. 결과는 GOOGLE-VALIDATION.json에 기록한다. 기존 학습·ALE·모델 파일과 main 기준의 정확한 보존 예외는 계속 검사한다. Google 추가에 따른 package/lock의 전후 해시를 CHANGES.json에 기록했다.

공식 근거:

- [Google 웹 클라이언트 설정](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)
- [Google ID 토큰 서버 검증](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)
- [Google JavaScript API·nonce](https://developers.google.com/identity/gsi/web/reference/js-reference)
- [jose·MIT 라이선스](https://github.com/panva/jose)
