# 진단·점검 문항은행 형식

파일: `vocab.json`, `grammar.json`, `expression.json`, `reading.json` — 각각 문항 객체의 JSON 배열.

```json
{
  "id": "v-a2-01",
  "domain": "vocab",
  "level": "A2",
  "q": "She **borrowed** a book from the library.",
  "prompt": "굵게 표시한 단어의 뜻은?",
  "options": [
    { "id": "a", "text": "빌렸다" },
    { "id": "b", "text": "샀다" },
    { "id": "c", "text": "읽었다" },
    { "id": "d", "text": "잃어버렸다" }
  ],
  "answer": "a",
  "explain": "borrow는 '빌리다'. 과거형 borrowed.",
  "review": "reviewed"
}
```

규칙
- id: `<v|g|e|r>-<level 소문자>-<두 자리 번호>` (예: `g-b1-07`). 파일 안에서 유일.
- domain: vocab | grammar | expression | reading. level: A1 | A2 | B1 | B2 | C1 | C2.
- options 는 정확히 4개, id 는 a·b·c·d, text 는 서로 달라야 한다. answer 는 정답 option id 하나.
  정답 위치는 a~d 에 고르게 분산한다(앱이 다시 섞지만 원본도 치우치지 않게).
- 정답은 반드시 하나만 성립해야 한다. 오답 보기는 그럴듯하되 명백히 틀려야 한다.
- q 는 영어(독해는 짧은 대화·글), prompt 는 한국어 질문, explain 은 한국어 한두 문장.
- `**굵게**` 표기는 q 안에서만 쓴다. 문법 빈칸은 `___`.
- 모든 문장은 직접 지은 가상 예문. 기존 시험·교재·상용 앱 문항, 실제 RP·작품 대사를 옮기지 않는다.
  인명은 흔한 이름(Tom, Mina 등)만 쓴다. 선정적·폭력적 소재 금지.
- review 는 "reviewed" 로 둔다.
