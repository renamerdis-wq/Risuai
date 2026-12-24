# Words1500 2차와 RP300 7차

기준은 앱 1.11.0(`b8e1dfd`)이다. 첫 커밋에는 뜻·문맥과 비교 시험을 담고 두 번째에 난도 조정을 담았다. 앱 배포는 하지 않았다.

## 뜻과 문맥

- wound에 명사 ‘상처’와 wind(감다)의 과거·과거분사를 병기했다. charge, record, propose, drain, swing, space, grief도 뜻을 보완했다. 낱말은 모두 뜻 확인용이며 자동으로 품사를 판별하지 않는다.
- pull over 직후 한정사(@det)나 소유격(@poss)이 오면 제외한다. in the end 직전 tuck·tie 활용형은 새 notPrev 조건으로 제외한다. 가로 공백만 연결로 보며 쉼표와 문장 경계는 넘지 않는다.
- notPrev는 뜻 확인 전용이다. notNext의 대체 패턴 검사는 자동 패턴에서 유지한다. 뜻 확인 전용 패턴은 대체 후보 없이 제외할 수 있다.
- 한계도 있다. 경찰이 운전자에게 차를 세우게 하는 “pulled over the driver”나 동점으로 끝났다는 “They tied in the end”까지 걸릴 수 있다. 9차의 “the light stands up out of the spray”는 아직 남았다.

## 난도와 회귀 시험

9차 검수 제안을 따라 B2 14개를 B1으로, C1 11개를 B2로 내렸다. 공식 등급 대조 전의 자체 추정이다. 1~9차 가상 자료 290묶음에서 자동 일치의 위치·뜻 ID는 동일했고 9차 뜻 확인 3건만 사라졌다. 기존 판정 기준 9차 자동 71/71, 뜻 확인 69/70이다. 새 독립 평가가 필요하다.

| 낱말 세 개 확보 | 1.11.0 | 뜻·문맥만 | 난도 포함 |
|---|---:|---:|---:|
| 전체 A2 | 290 | 290 | 290 |
| 전체 B1 | 290 | 290 | 290 |
| 전체 B2 | 279 | 279 | 276 |
| 9차 B2 | 30 | 30 | 30 |

전체 B2의 낱말 후보는 857개에서 852개로, 9차 B2의 C1 추천은 60개에서 51개로 줄었다. 새 자료로 추천 뜻과 난도, 정상 표현 누락을 검수하고 난도 채택을 결정한다.

## 재현

기준 커밋을 포함한 저장소에서 실행한다. 각 차수의 출력 배열은 위 표의 세 판 순서이며 각 판은 세 개 확보 묶음 수, 추천 수, 한 단계 위 추천 수 순서다.

```sh
node scripts/lexicon-eval.mjs --compare
node_modules/.bin/esbuild eval/words1500-r2.ts --bundle --platform=node --outfile=eval/out/words1500-r2.cjs
node eval/out/words1500-r2.cjs
npm run check
npm test
```
