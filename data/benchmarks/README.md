# ALE 문헌 benchmark 후보 — Phase 2-A

`catalog.json`이 네 논문별 `*.benchmark.json`을 연결한다. **오프라인 문헌 근거 등록부**이며 현재 simulator/UI에서 읽지 않는다. 연구용 EPC 계산, parameter fitting, calibration/validation dataset 활성화는 하지 않는다. 기존 `data/references.json`의 Phase 1 문맥 기록 및 runtime의 dataset 0개 상태는 그대로 유지한다.

## 등록 범위

| 출처 | 본문 직접 보고 | 그래프 추출 | 산술 유도 | 실제 원자료 |
| --- | ---: | ---: | ---: | ---: |
| Jung 2023 | 3 | 17 | 1 | 0 |
| Koo 2025 | 11 | 0 | 0 | 0 |
| Kang 2025 | 4 | 0 | 0 | 0 |
| Vella 2025 | 0 | 0 | 0 | 0 |
| 합계 | 18 | 17 | 1 | 0 |

36건은 **출처별 수치 주장/추출 기록**이다. 독립적인 실험 36회나 보정용 샘플 36개를 뜻하지 않는다. 동일 지점의 본문/그림 표현, Figure 6의 depth/EPC, 상충하는 Koo 요약/본문, 산술 유도값은 서로 독립적이지 않다.

`Actual raw experimental data` 형식은 구분용으로 정의했지만 실제 등록 건수는 0이다. 비공개 연구실 CSV·진단 파일은 여기에 넣지 않는다.

## 레코드 계약

| 필드 | 의미 |
| --- | --- |
| `referenceId`, `material`, `gasChemistry` | 기존 문헌 ID, 실제 재료/스택과 가스 표기 |
| `location` | Figure/Table/Page/필요 시 본문·초록 구간 |
| `recipeId` | 해당 Figure와 공정 변형을 구별하는 ID |
| `independentVariable` | quantity/value 또는 aggregate values/unit; RF 주파수와 duty 별도 |
| `quantity`, `unit` | EPC, sputtering/cycle, depth, RFEA peak 등의 실제 종속변수/단위 |
| `measuredValue` | 본문에서 직접 보고한 측정값; raw file을 뜻하지 않음 |
| `extractedValue` | 그림의 marker/축에서 읽은 값; `measuredValue=null` |
| `derivedValue` | 부모 기록의 산술 결과; `measuredValue=null` |
| `measurementUncertainty` | 출처에서 정의된 측정 불확실성. 없으면 null, 0으로 대체 금지 |
| `extractionMethod`, `dataProvenance` | 방법/자료 종류/DOI/원문/부모·중복·분할 group/추출 좌표 |
| `calibrationEligibility`, `validationEligibility` | 적용 대상과 현재 허용 여부·차단 이유. 현재 모두 false |
| `dataReusePermission` | 논문별 허가 확인 수준과 사용 범위 |
| `datasetAssignment` | 현재 null. 보정/검증으로 배정하지 않음 |

수치 slot은 출처 종류별로 하나만 채운다. 논문별 recipe의 `conditions`에는 확인한 값·단위·stage·channel·위치를 저장한다. Figure 간 조건을 자동 상속하지 않는다. 알려지지 않은 flux/fluence/초기 피복률은 null이다.

현재 eligibility는 **정량 물리 계수 식별/독립 예측 검증**을 대상으로 한다. false가 해당 논문의 EPC 사실이나 문헌 경향 비교까지 사용할 수 없다는 뜻은 아니다. 논문을 읽었거나 숫자가 있다고 물리 모델 보정이 완료된 것은 아니다.

## 추출 및 권한

- Jung: CC BY 4.0. 원 PDF의 embedded raster에서 marker 중심과 표시된 축 기준점을 읽었다. `extraction/jung2023-markers.json`에 PDF/image SHA-256, page/xref, 좌표와 축을 저장한다. 원 그림은 commit하지 않는다. 반응 계수·회귀 곡선·보간점은 생성하지 않았다.
- Koo: 본문 숫자와 자체 요약만 저장한다. 논문 데이터 재사용 라이선스를 확인하지 못했으므로 figure digitization/원문·그림 재배포를 하지 않았다.
- Kang: CC BY-NC-ND 4.0. 직접 보고한 수치 사실과 자체 요약만 등록한다. 그림 추출/재작성·모델용 데이터 재사용 범위는 추가 검토가 필요하다.
- Vella: 본문 접근 불가. 공식 Figshare에는 `.mov` 보조자료 3개 metadata가 있으며 다운로드/내용 분석은 하지 않았다. 그 보조자료의 CC BY-NC 4.0을 본문 허가로 확대하지 않는다. ROM 식/계수는 미확보다.

자세한 접근 근거는 `source-review.json`, 과학적 적용/한계/다음 구현은 `../../docs/ale-research-phase2/data-readiness.md`에 기록한다.

## 검증 및 재현

```sh
node data/benchmarks/validate.cjs
npm run test:fab:model
python scripts/benchmarks/reproduce-jung-digitization.py /path/to/reviewed-public-jung.pdf
```

재현 스크립트는 네트워크를 사용하지 않는다. PyMuPDF가 설치된 별도 분석 환경에서 공개 원 PDF를 직접 지정한다. 파일 SHA가 다르면 중단하며 결과만 stdout에 출력한다. 이 Python 도구는 홈페이지 runtime 의존성이 아니다.

Figure 6 오른쪽 EPC 축은 **Å/cycle**이다. 바이어스 7 V는 7 eV가 아니다. `0.11×40=4.4 nm`는 산술 유도 기록 한 건이며 실측 depth로 취급하지 않는다. 원래 실험/관측 group을 보존해 본문·그림·유도값을 서로 다른 calibration/validation 표본으로 나누지 않는다.
