# 1.10.1 엔진용 겸용 낱말 확장 시험안

2차 보완판을 이미 적용했다면 이 추가 커밋만 가져온다. place·sound 외 196개에 verbOnlyForms를 추가했다. 난도와 뜻, 엔진은 바꾸지 않았다. hand·head·face는 현재 1,000개 표제어에 없다.

1~7차 가상 자료의 모든 replies를 matchWords에 넣어 place·sound만 표시한 판과 비교했다. 낱말 수와 위치, 표기는 같았다. a step back, a glance down, the guard away에서 명사 뒤 안내만 사라졌다. 앱에서 고른 세 후보만 센 수치는 아니다.

turn과 echo는 보류했다. that turns out, that echoes down에서 관계대명사 that을 지시사로 처리해 동사 안내까지 빠졌다. 다른 겸용 낱말에서도 같은 한계가 있을 수 있다. 새 자료에서 실제 구동사 안내 누락을 검수한다.

## 🐑 적용 결과 (앱 1.10.3)

`0caa6d9` 하나만 골라 넣었다(브랜치 전체는 합치지 않았다). 단위 시험 432개 통과.

- 1~8차 가상 자료 전체에서 전후 비교: **낱말 수는 모두 같고**, 주의 정보는 3건만 빠졌다. 세 건 모두 명사 뒤였다: `take a step back` · `risked a glance down` · `draw the guard away`. 7차와 8차에서는 변화가 없다. 동사의 주의 정보가 빠진 것은 없다.
- **`that` 문제는 엔진에서 고쳤다.** 명사로 보는 앞 낱말 목록에서 `that` 을 뺐다. 관계대명사일 때가 많아서다(`the plan that turns out…`). 이제 turn · echo 에도 `verbOnlyForms` 를 넣어도 된다. 대신 `that place over there` 처럼 지시사 that 뒤의 명사에는 안내가 붙을 수 있다(불필요한 안내이지 틀린 안내는 아니다).
- 남은 한계: `bent lower over his paper`(비교급), 형용사가 낀 `the old place over`.
