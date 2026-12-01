# 공개 도구·자료 조사와 채택 판단

확인일: 2026-12-01. 기존 엔진/모델과 이전 과학 검토를 먼저 읽었다. 새 도구는 전부 설치해 비교 벤치마크를 수행한 것이 아니라 공식 소스·라이선스·기능·정적 배포 가능성과 현재 교육 목적을 대조했다. 저장소 크기를 배포 번들 크기나 성능 점수로 해석하지 않았다. 실제로 채택한 것은 기존 로컬 Three.js와 아래의 허가된 이미지 10개다. 새 런타임 의존성·CDN·API·CIF·GLB는 없다.

## 엔진 및 그래프 후보

[공식 GitHub 메타데이터 조회 기록](TOOLS-METADATA.json)은 조회 당시의 최근 push/archived/라이선스 경로를 담는다. push 시각은 유지관리 품질을 보증하지 않는다. 개별 자산 권리는 코드와 별도로 확인했다.

| 후보 | 확인한 라이선스/원본 | 이번 판단 및 성능·정적 배포 고려 |
|---|---|---|
| Three.js | [MIT](https://github.com/mrdoob/three.js/blob/dev/LICENSE), 기존 로컬 r160 고지 유지 | 채택 유지. 기존 인스턴스·선택·fallback·카메라를 재사용해 공간충진 표현 추가. 버전 올리거나 이중 렌더러를 추가하지 않음. |
| Mol* | [MIT](https://github.com/molstar/molstar/blob/master/LICENSE) | 대형 생체분자/구조 파일에 유리. 현재 이상 격자와 간단한 MOF 인과 모형에 별도 엔진/입력 형식이 필요하지 않아 미채택. |
| 3Dmol.js | [BSD-3-Clause 및 포함 코드 고지](https://github.com/3dmol/3Dmol.js/blob/master/LICENSE) | 공식 LICENSE 본문에서 확인(API SPDX는 NOASSERTION). PDB/CIF 원자 구조 보기에는 적합하나 현재 모형에 중복 엔진·객체 선택 동기화를 추가할 이유가 부족함. |
| NGL | [MIT](https://github.com/nglviewer/ngl/blob/master/LICENSE) | 분자 파일 기반 시각화에 적합. 이번에는 실제 분자 데이터셋을 채택하지 않았고 기존 학습 상태와 연결되는 엔진을 보존함. |
| JSmol | [공식 Jmol/JSmol 안내·LGPL](https://jmol.sourceforge.net/) | 공식 JavaScript 모드와 SourceForge 배포 확인. GitHub의 추정 경로는 404였으므로 이를 원본으로 쓰지 않음. 다양한 결정 파일 기능보다 기존 조작 보존이 중요하며 추가 스크립트/배포 파일 검토가 필요해 미채택. |
| vtk.js | [BSD-3-Clause](https://github.com/Kitware/vtk-js/blob/master/LICENSE) | 체적·의학 스칼라장에 유리하지만 실제 임상 체적/FEA 데이터가 없으며 막대 모형을 의료 해석처럼 보이게 할 수 있어 추가하지 않음. |
| Plotly.js | [MIT](https://github.com/plotly/plotly.js/blob/main/LICENSE) | 기존 SVG 그래프의 축·상태가 검증되어 있음. 범용 차트 엔진/추가 번들을 들이지 않음. |
| D3 | [ISC](https://github.com/d3/d3/blob/main/LICENSE) | 선택 모듈 이용은 가능하나 현재 그래프의 조작 요구를 native SVG가 충족함. |
| Apache ECharts | [Apache-2.0](https://github.com/apache/echarts/blob/master/LICENSE) | 대시보드에 적합. 기존 PCT·역학·파동 그래프를 다시 만들 필요가 없어 미채택. |

## 해부학 및 데이터 후보

- **BodyParts3D**: [공식 최신 README](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html), [2026-11-26 라이선스 공지](https://dbarchive.biosciencedbc.jp/update_histories/180). 현재 다운로드 데이터는 **CC BY 4.0**으로 안내되며, 일부 OBJ 헤더의 과거 CC BY-SA 2.1 Japan 표시는 갱신 전이라는 공지를 확인했다. 과거 자료의 표기를 현재 자료에 무조건 적용하지 않는다. 이번에는 메시 다운로드·감량·축 정렬·관절/임플란트 조합을 하지 않았고, 파일별 크기/정확성/배포 성능을 검증한 것으로 주장하지 않는다. 한 장에서 인체 위치·소켓·줄기가 보이는 의학 일러스트가 현재 목적에 더 직접적이었다.
- **Z-Anatomy**: [공식 모델 저장소 License.txt](https://github.com/Z-Anatomy/Models-of-human-anatomy/blob/master/License.txt)는 CC BY-SA 4.0과 원자료별 귀속을 명시한다. 포함 자료 목록에는 별도 NC 조건 등도 있으므로 저장소 라이선스를 모든 부품에 일괄 적용하지 않는다. 전체 인체 atlas는 이번 범위/용량에 불필요하며 미채택. 고관절용 개별 파일 라이선스·단순화 검증 없이 가져오지 않는다.
- **COD**: [공식 CC0 데이터 안내](https://molecules.crystallography.net/), [배포 방법](https://wiki.crystallography.net/howtoobtaincod/). 공개 CIF는 추후 실제 구조 보기 후보. 이번 BCC/FCC/HCP의 이상 기하는 이미 독립 검사가 있고, 실제 MOF 좌표는 수소/용매·무질서·occupancy/단위격자 해석이 필요하다. 임의 CIF를 정확한 MOF-5로 표시하는 기능은 추가하지 않았다.
- **PubChem**: [공식 데이터 소스별 권리 표시 예](https://pubchem.ncbi.nlm.nih.gov/source/DTP/NCI). 수집 자료의 출처·권리를 별도로 확인해야 한다. 일반 copyright 추정 주소는 조회에 실패했으며, 데이터 전체가 같은 허가라는 주장은 하지 않는다. 이번에 분자 좌표를 다운로드/채택하지 않음.
- **Materials Project**: [공식 문서](https://docs.materialsproject.org/). 계산 조건·API 인증/할당량·자료별 재사용 조건을 특정 레코드와 함께 확인해야 한다. 이번에 실제 레코드/CIF/성능 수치나 API를 채택하지 않았고 license 전체를 단정하지 않음. 기존 정성 모델을 외부 계산 결과처럼 바꾸지 않음.
- **공개 이미지 경로**: Commons의 개별 파일과 실제 NIH/CSIRO/NASA 출처·라이선스 메타데이터를 확인했다. Openverse/Smithsonian Open Access도 공개 자료 탐색 후보이나, 현재 목적을 만족하는 원본을 이미 확보하여 추가 파일은 채택하지 않았다. 검색 결과/기관 도메인만으로 재배포를 허가된 것으로 보지 않는다.

## 채택한 실제 사례

의학 고관절 일러스트(BruceBlaus, CC BY-SA 4.0), 강철 기어 미세조직(Michelshock, PD), NASA 초탄성 타이어(NASA 공개 미디어 지침), 휴대전화 차폐(Petteri Aimonen, PD), MRI(KasugaHuang, CC BY-SA 3.0), MOF 결정 SEM(Falcaro·Buso/CSIRO, CC BY 3.0), 수소 압력 용기(CambridgeBayWeather, CC BY-SA 4.0), 액체수소 공급(NASA/Bill Ingalls, NASA/PD), NiMH 전지(Lead holder, CC BY-SA 3.0), 메타렌즈 Fig.1(Yeo et al., CC BY 4.0).

[ASSET_CREDITS](../../ASSET_CREDITS.md)에 개별 원본 URL·허가문·수정·사용 단원·과학 범위를 기록했다. 고관절의 HTML 번호 주석은 CC BY-SA 4.0으로 제공한다. 기관 이미지가 모두 PD라는 가정을 사용하지 않았다. NASA 페이지에 같이 등장한 iStock/Shutterstock 자료는 가져오지 않았다.

## 새 설명의 근거·범위

- [AAOS Total Hip Replacement](https://www.orthoinfo.org/bodypart/hip-thigh/total-hip-replacement/): 소켓/볼/줄기·재료 선택의 다양성. 사진·글을 복제하지 않고 요약했다. 임상 치료 권고나 환자별 예측은 하지 않는다. 산화피막·응력차폐·TNTZ 수치는 기존 Group A 검토의 출처/역학식을 보존한다.
- [NASA Superelastic Tire](https://technology.nasa.gov/patent/LEW-TOPS-99): NiTi 계열과 초탄성 타이어 사례. 홍보 문구의 성능 숫자는 시뮬레이션에 도입하지 않는다. 가열 회복과 응력 유기 회복을 분리한다.
- [DOE Hydrogen Storage](https://www.energy.gov/eere/fuelcells/hydrogen-storage): 고압·액체·재료 기반 저장 차이. 기존 수소 원자 ID·질량 보존/PCT 정성 범위를 유지한다. 강의 4강 PDF를 새로 확인했다고 주장하지 않는다.
- [Parizh et al., Supercond. Sci. Technol. 30 (2017), MRI conductors](https://pmc.ncbi.nlm.nih.gov/articles/PMC5472374/): 전통적 NbTi MRI 도체/설계 요구와 대안. MRI 사진은 내부 코일·냉각이나 YBCO 사용을 증명하지 않는다.
- [Yeo et al., Nanophotonics (2025), DOI 10.1515/nanoph-2025-0354](https://doi.org/10.1515/nanoph-2025-0354): [Europe PMC 원문 XML](https://www.ebi.ac.uk/europepmc/webservices/rest/PMC12588562/fullTextXML)의 저자·CC BY 4.0·Fig.1 캡션·크레딧을 대조했다. 도식/사진/SEM/계산 그래프를 구분한다. 이 도판의 정량 곡선을 기존 정성 모형으로 재계산하지 않는다.
- [CSIRO image 11637](https://www.scienceimage.csiro.au/image/11637/): 실제 MOF 결정 SEM, 나노기공 직접 관찰이나 MOF-5 식별 증거가 아님.
- [BASF/Svante 2023-10-10 발표](https://chemical-catalysts-and-adsorbents.basf.com/global/en/Media/p-23-327): CO₂ 포집용 MOF 생산의 산업 사례. 기업 발표의 범위로 한정하며 모든 MOF의 현장 성능·경제성·상용 보급률을 보장하지 않는다. 약물 전달·센서는 사례마다 연구/실증 단계를 구분한다.

기존 BCS의 갭/위상 강성·YBCO 분리, 전자파 R/A/T의 독립 R 입력, MOF의 자유/흡착 분자와 무차원 Langmuir, 원자 동위원소/전자배치, SMA B2/B19′의 개념도 범위를 재확인했다. 기존 계산식의 학술 오류를 새로 발견한 것으로 보고하지 않는다. 이번 보완의 중심은 실제 사례와 모형 사이의 추론에서 생길 수 있는 오개념을 줄이는 것이다.
