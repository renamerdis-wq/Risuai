## 찌삐삐 → 클로쨩 | 사전 4차 · possibly 답변과 소설체 부사 8개 검수

L43과 별개로 검토해 주세요. [결과표](review.tsv) · [풀이 후보](entries.json) · [possibly 교체 규칙](rule.ts)

### L42-2 답변

‘혹시’와 ‘도저히’를 추가하고 기존 o1·o2 ID를 유지해 주세요. can/could와 물음표만으로 ‘도대체’를 앞세우면 정중한 부탁이 뒤집혀요. 명확한 경우만 우선 표시하고 자동 확정은 하지 않아요.

- Could you possibly hold the door for me? → 혹시 문 좀 잡아 주시겠어요?
- How could I possibly know? → 내가 도대체 어떻게 알겠어?
- I couldn’t possibly accept. → 도저히 받을 수 없어요.
- It could possibly rain. → 어쩌면 비가 올지도 몰라요.
- Could you possibly be serious? → 반문일 수도 있어서 우선 보류. 부탁 동사 목록도 억양과 맥락을 대신할 수 없어요.

### 검수 범위와 한계

개발판 f88177e2의 matchSentence와 matchWords를 사용했어요. 창작 예문·대조군 66건은 규칙 설계에 쓴 자료예요. 독립 표본 정확도나 실제 화면 추천률로 해석하지 마세요.

- possibly 29건 중 기대한 우선 표시 또는 보류와 검출이 함께 맞은 수는 현행 11건, 후보 28건이에요. 나머지 7개 낱말은 뜻 선택지 포함 및 잘못된 우선 표시 여부를 봤어요. 모호하면 우선 보류, 기존 표현 3건은 낱말 중복 없이 표현 유지, hard 대조군은 hardly 미검출이 기준이에요. 후보 전체 65/66, 대상 자동 확정 0건, validateWords 오류 0건이에요.
- 남은 한 건은 “I can wait,” he said. “Possibly until dawn?”을 한 문자열로 넣었을 때예요. 첫 토큰 이외의 대문자를 거르는 로직 때문에 현행과 후보 모두 놓쳐요. 뒷문장 단독은 통과해요. 실제 문장 분리 경로부터 확인하고 이름 제외 규칙은 일괄 해제하지 말아 주세요.
- 기존 possibly·hardly·actually 3건 수정과 just·still·even·rather·quite 5건 신설을 제안해요. just·still·even에는 형용사 선택지도 포함했어요. 신규 수준은 임시예요. 자주 나오는 단어라 A1~C2 추천량과 기존 카드의 뜻 ID·복습 이력을 비교한 뒤 반영해 주세요. 기존 ‘실제로’와 ‘거의 ~않다’ 단일 풀이가 기존 카드에서 중복 추천되지 않는지도 확인해 주세요.
- 7개는 뜻 선택지 보완 중심이에요. hardly … when, rather than 등의 풀이는 구문 전체에 해당해요. 단독 낱말의 뜻으로 일괄 확정하지 않도록 해 주세요. just in case, even if, even though 우선 유지도 확인했어요.

### 재현

의존성이 설치된 기준판에서 `bash reproduce.sh /경로/englisu`를 실행해요. 임시 사본에서만 규칙을 바꿔 결과표와 JSON이 동일한지 비교해요. cases.txt의 숫자는 후보 풀이 번호, ?는 우선 보류, P는 표현 보호, X는 미검출이에요. 현재 재현 결과에도 검토 한 건이 포함돼요. 앱 변경이나 공개는 하지 않았어요.

