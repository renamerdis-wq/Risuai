# Words1500 · RP300 6차 시험안

앱 1.10.3(`eb3bee7`)에서 분기했다. 앱 소스에 연결했고 배포 파일은 그대로다.

기존 ID 1,000개를 유지하고 B2와 C1에 각각 250개를 더했다. 난도는 자체 추정이다. 총 3,874개 표기를 뜻 확인으로만 추천한다. 이미 형용사로 등록된 overwhelmed, overwhelming 등은 기존 항목을 유지한다.

- turn과 echo에 verbOnlyForms를 적용했다. 관계대명사 that 뒤의 동사 안내와 관사 뒤의 명사 처리를 시험한다.
- ease, tease, flush, flick에 8차에서 빠진 뜻을 보완했다.
- catch one's eye와 wave … off에 대안 뜻을 병기했다. pick + 인칭 목적격 대명사(it 제외) + up에는 태워 주다와 들어 올리다를 함께 제시한다. 명사 목적어나 it에서 교통 문맥을 추론하지 않는다.
- lower의 비교급 안내, trail mix와 place cards 같은 합성어 및 put … on a drip은 이번 범위에 포함하지 않았다.

## 추천 수 비교

동일한 RP300 6차와 앱의 chooseWords를 사용했다. 표는 낱말 세 개를 채운 묶음 수다. 최신 세 자료는 전체에 포함된다.

| 학습자와 자료 | Words1000 | Words1500 |
|---|---:|---:|
| B2 6차 | 24/30 | 29/30 |
| B2 7차 | 29/30 | 30/30 |
| B2 8차 | 28/30 | 30/30 |
| B2 전체 | 218/260 | 249/260 |
| B1 전체 | 259/260 | 260/260 |
| A2 전체 | 260/260 | 260/260 |

B2 전체 추천 낱말 수는 720개에서 767개로 늘었다. 이 자료는 모두 회귀용이다. 새 독립 자료에서 신규 낱말의 뜻과 체감 난도, 다의어 선택지, 정상 자동 출제 손실을 별도로 검수해야 한다.

## 재현

```sh
node scripts/lexicon-eval.mjs --compare
node_modules/.bin/esbuild eval/words1500.ts --bundle --platform=node --outfile=eval/out/words1500.cjs
node eval/out/words1500.cjs
npm run check
npm test
```
