# L33 · 소설체 문맥에 맞는 뜻 먼저 보기

[1.84.0 검수 보고서와 화면 16장](QA184.html) · [검증 문장 27개](cases.csv)

개발 8c5e758e와 당시 공개 5f378b2 기준. 아래는 다음 개발판 제안이며 외부 감수 전이다. 실제 사용자 대화는 사용하지 않았다. 1~5는 집중 예문, 6~9는 기존 소설체 대화 H32·H35·H24·H18에서 발견했다. 6번은 앞 문장을 생략했다.

## 추천 순서

1. 기존 수준·중복·담은 문장 필터를 유지한다. 후보가 없는 경우와 후보 안에 적절한 뜻이 없는 경우를 구분한다. 이 작업은 수준을 낮추거나 원래 제외된 낱말을 추가 노출하지 않는다.
2. 같은 위치에서 문맥이 확실한 구문을 우선한다. 그다음 같은 절 안의 문장 구조와 품사, 주어·목적어 조합, 기존 사전 순서로 판단한다. 단순히 문장에 같은 단어가 있다는 이유로 승격하지 않는다. 반례 조건은 해당 승격보다 먼저 적용한다.
3. 근거가 확실하면 해당 뜻을 첫 줄에 둔다. 기존 L31처럼 관련 뜻은 최대 두 개 먼저 보여 주고 나머지는 펼쳐 볼 수 있게 한다. 단서가 약하거나 충돌하면 전체를 기존 순서로 펼친다. 한 개만 남아도 자동 선택하지 않는다. 직접 입력과 사전 열기는 유지한다.
4. 같은 표면형이 여러 표제어에 걸치면 원래 낱말 ID와 뜻 ID를 함께 보존한다. 새 풀이에만 새 ID를 부여하고 기존 카드·사용자 뜻·복습 일정을 덮어쓰지 않는다. 7번은 인칭대명사와 보어를 바꿔도 같은 구문으로 처리한다. 가변 구문을 지원하지 못하면 strike의 문맥별 풀이로 먼저 제공하고 중복 카드는 만들지 않는다.

## 사례별 권장안

### 1. strain / strained · 동사 · 애쓰다, 안간힘을 쓰다

주어 뒤 strained to + hear/see 등 동사원형. w.strain의 기존 ‘힘껏 애쓰다’를 재사용하고 w.strained와 같은 위치에서 병합.

- He strained to hear her voice through the door.  
  문 너머로 그녀의 목소리를 들으려고 애썼다.
- 기존 뜻 유지 — She gave him a strained smile. → 억지로 지은
- 오추천 방지 — He strained his ankle on the stairs. → 발목에 무리가 간 뜻으로, 노력으로 유도 금지

### 2. charge · 동사 · ~을 … 혐의로 기소하다

charge + 사람 + with + 범죄명 또는 수동태 be charged with + 범죄명. 업무·책임이나 도구 목적어 제외.

- They charged him with theft before dawn.  
  그들은 동이 트기 전에 그를 절도 혐의로 기소했다.
- 기존 뜻 유지 — The guard charged at him with a spear. → 돌진하다
- 오추천 방지 — They charged her with guarding the gate. → 임무를 맡김. 범죄로 유도 금지

### 3. strike · 형용사 · 눈에 띄는, 두드러진

striking + resemblance/contrast 등 또는 유사성·외모 주어 + be/seem + striking. 진행형 목적어가 있으면 동사 우선.

- The resemblance to his brother was striking.  
  형과 닮은 모습이 눈에 띄었다.
- 기존 뜻 유지 — He was striking the door with his fist. → 치다
- 오추천 방지 — The striking workers marched past. → 파업 중인 노동자. 두드러진 뜻 유도 금지

### 4. open · 명사 · 일자리, 채용 공석

opening for + 직종, job opening 등 채용 근거 필요. 틈·행사·기회와 구분.

- There was an opening for a cook at the inn.  
  여관에 요리사 자리가 하나 비었다.
- 기존 뜻 유지 — There was an opening in the wall behind the throne. → 틈, 구멍
- 오추천 방지 — She waited for an opening to speak. → 말할 기회. 공석 유도 금지

### 5. drain · 형용사 · 기진맥진한, 기운이 다 빠진

사람 + feel/look + (정도 부사) + drained. 배수나 음료 문맥 제외.

- He felt utterly drained after the battle.  
  전투가 끝나자 그는 완전히 기진맥진했다.
- 기존 뜻 유지 — He drained his glass in one gulp. → 다 마시다
- 오추천 방지 — The pool was drained overnight. → 배수. 탈진으로 유도 금지

### 6. wear · 형용사 · 닳은, 해진

worn + creases/leather/steps 등 물건의 마모. have worn·worn by + 착용자는 착용 의미 우선.

- She folded the note along its worn creases.  
  그녀는 여러 번 접어 닳은 자국을 따라 쪽지를 접었다.
- 기존 뜻 유지 — He had worn that coat for years. → 입고 있다
- 오추천 방지 — She looked worn after the journey. → 지친 기색. 물건의 마모로 유도 금지

### 7. strike someone as · 구문 · ~에게 …라는 인상을 주다

strike/strikes/struck 등 + 사람 목적어 + as + 형용사·명사구. 일치 시 단독 strike보다 우선. 사람과 보어는 정답으로 고정하지 않음.

- Did the driver strike you as nervous?  
  운전자가 긴장한 것처럼 보였어?
- 기존 뜻 유지 — The thought struck him at dawn. → 문득 떠오르다
- 오추천 방지 — He struck me as I turned away. → as 뒤에 주어와 동사가 있는 시간절. 구문 추천 금지

### 8. keep · 동사 · ~을 고용해 두다

keep + 관사 + 직종에 가사·고용 단서가 있을 때. 목적격 보어나 장소가 뒤따르면 보수적으로 처리.

- Why does the queen keep a human cook?  
  여왕은 왜 인간 요리사를 고용해 두는 걸까?
- 기존 뜻 유지 — She kept the letter in a drawer. → 보관하다
- 오추천 방지 — The queen kept the cook waiting. → 기다리게 함. 고용으로 유도 금지

### 9. creep · 동사 · 조금씩 번지다, 서서히 퍼지다

균열·그늘·안개 등이 주어이고 across/over/along 등 진행 방향이 있을 때. 사람이나 동물이 주어면 이동 뜻 우선.

- A hairline crack crept across the shield.  
  방패에 실금이 조금씩 번졌다.
- 기존 뜻 유지 — He crept across the room. → 살금살금 움직이다
- 오추천 방지 — A creep followed us home. → 명사. 동사 추천 금지

## 검증과 답글

- 27개는 구현 후 확인할 기대값이다. 우선 9개는 첫 풀이, 유지 9개는 기존 의미 접근 가능 여부, 승격 금지 9개는 새 뜻을 문맥상 우선하지 않는지 확인한다. 의미 기준으로 판정하며 일부 반례의 별도 신규 뜻 추가는 이번 범위에서 제외한다.
- 사전 매칭과 실제 담기 화면 결과를 분리해 보고한다. 수준 필터로 보이지 않는 문장을 통과로 집계하지 않는다. 기존 36묶음도 다시 비교해 무관한 변경을 확인한다.
- 320·390px에서 strained와 strike 구문을 대표로 원문·번역, 첫 선택지, 직접 입력, 접기 후 선택 보존, 담은 뒤 재실행을 확인한다. 기본 사전 모드에서 AI 요청은 0회여야 한다. 보류·실패 사례와 이유, 적용 화면을 답글로 부탁한다.
