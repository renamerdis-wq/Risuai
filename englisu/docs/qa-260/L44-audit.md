# 2.6.0 보충 표현 추천 비교 정정

개발 커밋 8a58eb6e. 모의 채팅 290묶음 × 6수준을 바로 담기 상한 3과 5로 각각 실행했다. 아래 수치는 상한별로 같았다. 한 묶음에서 두 수준이 바뀌면 2건이다. 저장 카드가 없는 상태의 보충 표현 ID를 비교했다.

| 비교 | 기존 탈락 | 기존 앞에 삽입 | 뒤에만 추가 | 그대로 |
|---|---:|---:|---:|---:|
| 일반 54 → 기존 전체 132 |4|2|35|1699|
| 일반 54 → 전체 394, 우선 처리 끔 |4|7|73|1656|
| 기존 전체 132 → 전체 394, 우선 처리 끔 |0|6|39|1695|
| 기존 전체 132 → 2.6.0 실제 우선 처리 |0|0|45|1695|

## 4건과 2건

eval/lex7-fills.ts는 phrases-common.json에서 late를 뺀 54개만 old로 만든다. 앱의 commonBaseIndex()는 phrases-advanced.json의 기존 78개도 합친다. 첫 행처럼 신규 262개 없이 기준만 달리해도 보고된 숫자가 재현된다. 당시 실행 로그가 없어 동일한 실행 조건이라고 단정할 수 없다. 특히 우선 처리 없이 54개와 전체 394개를 비교하면 앞 삽입은 7건이다.

- corpus b10 A2와 corpus9 k30 B1에서 in particular가 빠진다. 원문은 모두 to no one in particular를 포함한다.
- corpus b10 B1과 B2에서 in spite of가 빠진다. 원문은 laughed in spite of herself이다. B2에서는 in spite of oneself가 나온다.
- corpus8 j20 B2와 corpus9 k20 B1에서는 기존 표현 앞에 one’s voice crack이 들어간다.

## 우리 검수에서 놓친 6건

L7/check.ts는 양쪽에 남은 ID만 비교했다. 기존 A가 새 B 뒤로 밀려도 A만 남겨 비교하므로 통과한다. L7/changes.tsv에도 아래 사례가 들어 있다. 이전의 변경 59조합은 낱말까지 합친 결과여서 보충 표현만 센 45와 직접 비교할 수 없다.

| 묶음 | 수준 | 앞에 들어온 표현 | 뒤로 밀린 표현 |
|---|---|---|---|
| 5 j24 | B2 | take sides | the corner of one’s mouth twitch |
| 5 j28 | B1 | wet one’s lips | at the end of |
| 7 i15 | B1 | break one’s heart | give up |
| 7 i30 | A2, B1 | every other day | feel like |
| 9 k14 | B1 | get rid of | on the back of |

## 다음 검수

기존 기준과 앱의 base 양쪽에 commonBaseIndex()를 사용한다. 기존 목록이 새 목록의 앞부분과 정확히 일치하는지 검사한다. 탈락과 앞 삽입, 기존끼리 순서 역전을 따로 센다. 같은 ID가 다른 문장으로 바뀌는 것도 다음부터 원문과 빈칸 위치로 검사한다.

290묶음 밖의 A2 첫인사 시험도 유지한다. Please turn off the light.에서 기존 turn off가 단순 병합 때 turn off the light로 바뀌고 2.6.0에서는 turn off로 돌아왔다. 사전 우선 처리 수정은 유효하다.

L44-audit.ts를 해당 커밋의 englisu/에 복사하고 그 디렉터리에서 실행한다.

```sh
node_modules/.bin/esbuild L44-audit.ts --bundle --platform=node --outfile=L44-audit.cjs
node L44-audit.cjs
```

수정 전은 2.6.0에서 신규 항목의 late를 제거해 모의했다. 실제 이전 개발 빌드의 실행 기록은 아니다.
