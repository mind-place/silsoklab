# 실속계산랩 · SilSok Lab — 익명 마이크로 웹툴 프로토타입

외부 프레임워크·서버·빌드 도구 없이 동작하는 순수 정적 HTML/CSS/JS 사이트입니다.
그대로 GitHub Pages 또는 Cloudflare Pages에 올려 배포할 수 있습니다.

## 파일 구조

```
webtools-proto/
├── index.html                  # 홈 (브랜드 소개 + 계산기 2종 카드 + 원칙)
├── freelancer-compare.html     # ① 프리랜서 3.3%·2.2% vs 기타소득 8.8% vs 직장인 4대보험 실수령 비교
├── margin-calculator.html      # ④ 플랫폼·스마트스토어·배달앱 실마진 & 판매가 역산기
├── about.html                  # 사이트 소개 (애드센스 심사용)
├── privacy.html                # 개인정보처리방침 (애드센스 심사용)
├── 404.html                    # 404 페이지
├── robots.txt
├── assets/
│   ├── css/style.css           # 공통 스타일 (모바일 우선 반응형)
│   └── js/
│       ├── common.js           # 숫자 포맷 도우미 + 광고 자리 미리보기 토글
│       ├── freelancer-compare.js
│       └── margin-calculator.js
├── preview_1.png               # 모바일 뷰 검증 스크린샷 (계산기 ①)
└── preview_4.png               # 모바일 뷰 검증 스크린샷 (계산기 ④)
```

## 로컬에서 확인하기

```bash
cd work/webtools-proto
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080/index.html
```

파일을 직접 열어(`file://`)도 계산·모드 전환·토글이 모두 동작합니다. 외부 요청(GPX·CDN·폰트)이 전혀 없습니다.

## 배포

### GitHub Pages
1. 이 폴더를 저장소 루트(또는 `docs/` 폴더)로 업로드합니다.
2. 저장소 `Settings → Pages → Build and deployment`에서 `Deploy from a branch`를 선택하고 브랜치/폴더를 지정합니다.
3. 빌드 명령과 출력 경로 설정은 필요 없습니다.

### Cloudflare Pages
1. `Workers & Pages → Create → Pages`에서 저장소를 연결하거나 Direct Upload로 이 폴더를 올립니다.
2. Build command는 비우고, Build output directory는 이 폴더 경로로 지정합니다.

## 애드센스 승인 후 할 일 (프로토타입 상태)

- **광고 코드 삽입**: 두 계산기 페이지의
  `<!-- 애드센스 승인 후: ... -->` 주석 아래 `.ad-slot` 블록(`data-ad-position="top"` / `"bottom"`)을
  실제 `<ins class="adsbygoogle">` 태그로 교체합니다.
  현재는 은은한 점선 미리보기 자리이며, 푸터의 **"광고 자리 미리보기"** 스위치로 숨김/표시를 전환할 수 있습니다(로컬 저장).
- **문의 이메일 교체**: `about.html`, `privacy.html`의 가칭 주소 `contact@silsoklab.example`을
  실제 도메인 메일 주소로 바꿉니다.
- **도메인 연결 후**: 각 HTML `<head>`에 `<link rel="canonical">`과 `og:url`을 추가하고,
  `robots.txt`의 `Sitemap:` 주석을 풀어 `sitemap.xml`을 등록합니다.
  애드센스 `ads.txt`도 도메인 루트에 추가합니다.
- **검색 색인**: Google Search Console·네이버 서치어드바이저에 사이트를 등록합니다.

## 계산 기준 (2026년 12월 확인)

| 항목 | 기준 |
| --- | --- |
| 프리랜서 사업소득 원천징수 | 2026년 지급분 3.3% → 2027.1.1. 지급분부터 2.2% (의료보건·보험모집인·방문판매원·음료품 계약배달은 3.3% 유지) |
| 기타소득 | 필요경비 60% 공제 후 8.8% 원천징수, 연 기타소득금액 300만 원 이하 분리과세 |
| 국민연금 | 2026년 9.5% (직장 근로자 4.75%), 기준소득월액 41만~659만 원 (2026.7.~2027.6.), 2027년 10% 예정 |
| 건강보험 | 7.19% (직장 근로자 3.595%), 장기요양 = 건보료의 13.14% (보험료율 0.9448%) |
| 고용보험 | 근로자 0.9% |
| 종합소득세 | 6~45% 8단계 초과누진, 지방소득세 10% 별도 |
| 퇴직금 | 월급의 8.33% 상당 (참고) |
| 플랫폼 수수료 프리셋 | 스마트스토어 약 5.8%, 쿠팡 약 10.8%, 배달앱 7.8%(배민·쿠팡이츠 상위 구간), 요기요 9.7%, 자체몰 0% |
| 간이과세 | 부가가치율 15% 가정(판매가의 1.5%), 직전 연도 공급대가 1억 400만 원 미만 |

모든 계산 결과는 참고용 추정치이며 실제 세액·정산액은 공식 자료로 확인해야 합니다.
