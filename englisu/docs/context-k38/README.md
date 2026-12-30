# 동형어와 K38 후속 교정 검수
개발판 e8107923의 core/lexicon.ts, wordContext.ts, config.ts, text.ts, types.ts 사용. 앱 변경이나 공개 배포 없음. QA-final.zip의 실험 규칙 40개를 기준으로 17개를 앞에 추가. rules.json은 [표기, 왼쪽 패턴, 오른쪽 패턴, 풀이] 순서. contextLead에서 pre.trim(), post를 i 플래그로 비교해 첫 일치 키(see1 → w.see:o1)를 우선 추천. 일치 없으면 기존 처리. 사용자 직접 선택 유지. 의미의 적합성 전체가 아닌 대상 표기의 노출 및 표시 수준을 검사함.
 
- prior 88문장 중 They found a school.과 문두 Rose 인명은 집계 제외. fresh 52문장에는 이전 검수에서 추가 노출이 남은 13문장이 포함됨. 18건 추가와 4건 표시 오류 해결. Under the awning we saw them leave. A1에서 기본 설정은 leave 우선. ownFirst를 켜면 saw 선택. 전역 순위 변경은 별도 결정.
- 이번 창작 예문 blind 30문장은 1차 검수 후 3문장 보완, final 16문장은 의문문 1건 보완. 규칙 고정 후 last 8문장은 lay 집중 재검. 54문장 모두 독립 평가로 해석하지 말 것. 영어 192문장 × 6단계에서 기본 순서와 역순의 표시 차이 0. 1152조합 중 1151 일치. 한 문장과 25항목을 사용한 chooseWords 실험. 빈 표현 색인, 번역 매핑·이력·추가 보충 없음. 전체 사전과 실기기 미검증.
- 한국어는 guard.cjs가 nine.cjs를 호출. 기존 48건 중 방·팔·바람 오강조 3건 차단. 이전 추가 36건에서 과잉 보류 3건 복구. 이번 창작 30건에서 방에는 누락을 보완하고 18건 새로 검증. 마지막 18건은 9곳 정확·9곳 정상 생략. 합계 132건 중 60곳 정확, 66곳 정상 생략, 6곳 보류, 오강조 0. 기존 한국어 구간과 UTF-16 위치로 평가. 직접 작성한 표본에 한함.
- 재실행은 Node와 TypeScript 설치 후 TS에 typescript 모듈 절대 경로, CORE에 위 5개 ts가 있는 경로 지정. node audit.cjs 후 node run.cjs. results.csv의 initial은 이전 실험, pass1은 첫 수정, rules는 최종. 점은 미노출. cases.json에는 기대 풀이도 포함. korean.json의 nine은 원안, initial-guard는 기존 실험, pass1은 첫 수정, guard는 최종. miss는 기대 구간을 칠하지 않음. skip은 정상 생략.
