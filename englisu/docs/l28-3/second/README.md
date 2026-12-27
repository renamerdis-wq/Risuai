# L28-3 Ⅱ · 말하지 않은 마음

1.70.0 cdb70a75용 초안. words-l28.json은 2차만 담은 파일이다. 1차와 파일명이 같아 별도 보관한다. 전부 auto:false이며 AI 작성 뜻과 예문 및 C1 13개·C2 19개의 등급은 검토 전 추정이다. 제안한 낱말 72개를 모두 연결하면 기존 C2 7개에 21개와 19개가 더해져 47개다. 앱에는 아직 연결하지 않았다.

## 임시 비교

기존 표현과 L28-2 후보 77개를 동일하게 켜고 기본 추천 → 1차 40개 → 2차 32개 순서로 빈 칸만 최대 3개까지 보충했다. C1 설정은 C2 낱말도 포함한다. C2에서 따로 고르는 C1 보충은 표에서 제외했다. 숫자는 내용이 맞는 비율이 아니라 한 개 이상 낱말이 나온 묶음 수다.

|자료|수준|기본|1차까지|2차까지|
|---|---|---:|---:|---:|
|기존 가상 대화 530|C1|422|435|435|
|기존 가상 대화 530|C2|40|68|73|
|별도 고전 1,000|C1|228|236|241|
|별도 고전 1,000|C2|1|5|9|
|새 창작 장면 12|C1|0|0|9|
|새 창작 장면 12|C2|0|0|7|

기존 가상 대화에서 C1 낱말 총수는 916→921개. C2 5건 증가는 mortified 2건, sullen 2건, contemptuous 1건이다. 고전 C2 4건 증가는 forlorn·wistfully 각 2건이다. sullen orange와 forlorn hope 검토 후 뜻을 보완했다. 12장면은 의도적으로 새 항목을 넣은 9개와 대조용 3개다. 별도 고전은 선별에 쓰지 않았으나 풀이 수정에 썼다. 동시대 대화 빈도나 최종 정확도를 보여 주는 자료는 아니다.

## 파일 및 재현

- index.html은 오프라인 열람본. examples.json 32개와 contrasts.json 6개는 직접 작성한 한영 예문이다. 표제어·형태 중복, 예문 인식, 한 문장 중복, 상한을 검수했다. 사람 감수와 실제 앱 화면 시험은 별도다.
- sources.json의 Project Gutenberg 책 10권을 /tmp/emobooks/번호.txt로 저장한다. sample.py는 큰따옴표가 있는 5~90단어 문단을 순서대로 3개씩 묶고 책마다 고정 시드로 100묶음을 뽑는다. 대사가 섞인 문단이며 화자별 대화 복원은 하지 않았다.
- /tmp/q170/englisu에 별도 검수용 사본을 두고 L28-2 표현 3개 파일을 first28.json, second28.json, third.json, L28-3 1차 사전을 words-l28.json으로 둔다. python3 build.py 후 2차 사전과 예문은 emotion.json, emotion-examples.json으로 복사한다. scenes.json과 contrasts.json도 복사하고 python3 sample.py 실행. verify.ts를 eval/로 복사하고 앱 루트에서 node node_modules/vite-node/vite-node.mjs eval/verify.ts 실행. emo-results.json을 여기로 복사하고 python3 stats.py 실행. n 1~17은 기존 자료, 18은 고전, 19는 창작이다. 빈 기록에서 검수했으며 실제 연결 시 저장·숨김·이미 아는 카드 제외를 유지한다.
