# Materials Learning 공통 스타일

2026-11-30 기준, 기존 `learning-electromagnetic/`의 시각적 스타일을 학습 목록과 다른 학습 화면에 적용합니다. 기준 페이지 자체는 수정하지 않습니다.

## 적용 범위

- 홈페이지의 `#learning` 목록과 `#theme-*` 소개 화면
- 기능성재료 1~3강 전체 24개 단원
- 수소저장합금 8개 단원, MOF 기본·심화 9개 단원
- HCP 결정구조 보조 학습

`assets/materials-lab.css`는 명시적으로 선택한 학습 화면에서만 동작합니다. 네이비 배경, 청록 강조색, M· 워드마크, 1240 px 콘텐츠 폭, 큰 도입 제목, 단원 탭과 설명의 위계를 공유합니다. 학습 목록의 소개 문장을 관찰 목표 중심으로 다듬었습니다.

1~3강은 단원 선택을 제목 아래로 옮기고, 실험 아래에 관찰 결과와 원리를 나란히 배치합니다. 수소저장도 원리 설명을 실험 아래에 둡니다. 모바일에서는 3D 장면, 조작, 설명이 세로로 이어집니다. 원리·식·출처의 기존 펼치기 동작을 유지합니다.

과학 모델·수치·단계·수식·출처·과학적 색상 범례는 보존합니다. 공통 UI는 패널 높이만 변할 때 같은 그래프를 다시 생성하지 않도록 기존 데이터·너비 캐시를 사용합니다. 실제 그래프 데이터나 너비가 바뀌면 계속 갱신합니다. 외부 폰트·이미지·CDN·의존성을 추가하지 않았습니다.

ALE 페이지와 챔버·진공 시스템은 이번 변경 범위 밖입니다. `ale.html`, `ale-v092-fab.html`, `src/fab3d/`는 변경하지 않습니다.

## 검증과 미리보기

```sh
npm ci
FAB_CHROMIUM_PATH=/usr/bin/chromium npm run test:pages
```

`FAB_CHROMIUM_PATH`는 시스템 Chromium을 선택할 때만 지정합니다. GitHub Actions에서는 고정된 Playwright 버전의 Chromium을 사용합니다.

공통 스타일 검사는 1440, 768, 390, 360 px에서 목록과 모든 적용 페이지의 배경·강조색·가독성, 단원 선택, 실제 조작, 가로 넘침과 JavaScript 예외를 확인합니다. 기존 통합 검사는 1280 px도 포함하며 전체 단원과 그래프, 회전·선택·확대, 키보드, 동작 줄이기와 WebGL 대체 화면을 검증합니다. 홈페이지·HCP의 인라인 JavaScript 구문도 정적으로 검사합니다.

PC·모바일의 실제 브라우저 캡처는 [학습 목록 PC](../preview/learning-style/hub-1440.png), [학습 목록 모바일](../preview/learning-style/hub-390.png), [1강 PC](../preview/learning-style/lecture1-1440.png), [1강 모바일](../preview/learning-style/lecture1-390.png)에서 확인할 수 있습니다. 전체 화면 증거와 결과 JSON은 Actions의 `learning-integration-evidence`와 강의별 증거 아티팩트에 보관합니다.

브라우저 검사는 Chromium 기반입니다. 실제 iOS·Android 기기의 터치 감각을 직접 검증한 결과는 아닙니다.
