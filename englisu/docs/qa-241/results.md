# 잉글리수 2.4.0 학습용 번역 검수

8cb1d42a · 직접 작성한 응답으로 공통 검사 studyKoOf와 퀴즈 validateStudy 실행. 모델 정확도나 화면 시험 결과로 해석할 수 없음. 굵은 글씨는 검사 함수가 반환한 범위.

|원문|모의 응답|퀴즈 검사 결과|
|---|---|---|
|Where could you possibly be taking me?|[[도대체]] 절 어디로 데려가시는 거예요?|**도대체** 절 어디로 데려가시는 거예요?|
|Where could you possibly be taking me?|절 어디로 데려가시는 거예요?|절 어디로 데려가시는 거예요?|
|Could you possibly help me?|[[혹시]] 도와주실 수 있나요?|**혹시** 도와주실 수 있나요?|
|Could you possibly help me?|[[도대체]] 도와주실 수 있나요?|**도대체** 도와주실 수 있나요?|
|He was on his way there.|그가 [[가]]는 길이었다.|그가 **가**는 길이었다.|
|I saw a saw.|나는 [[톱]]을 봤다.|나는 **톱**을 봤다.|
|She wound the scarf around her neck.|그녀는 목에 목도리를 [[둘렀다]].|그녀는 목에 목도리를 **둘렀다**.|
|She wound the scarf around her neck.|그녀의 목에 [[상처]]가 났다.|그녀의 목에 **상처**가 났다.|
|He was holding out his hand.|그가 손을 [[내밀고 있었다]].|그가 손을 **내밀고 있었다**.|
|He picked up the book.|그는 책[[을]] 집었다.|그는 책**을** 집었다.|
|He picked up the book.|그는 책을 집었다[[.]]|그는 책을 집었다.|
|Mira gave him the key.|그가 미라에게 열쇠를 [[줬다]].|그가 미라에게 열쇠를 **줬다**.|
|After the last train vanished into the fog, she reluctantly gave up looking for the letter he had left behind.|그녀는 [[포기했다]].|그녀는 **포기했다**.|
|He gave up.|그는 [[포기]][[했다]].|그는 포기했다.|
|He gave up.|죄송하지만 번역할 수 없습니다.|죄송하지만 번역할 수 없습니다.|
|He gave up.|He gave up.|거절|

## 지시문 포함 요청 글자 수

첫 예문을 반복하고 문장 ID만 바꿔 비교. 기존 번역 전송 끔. 메시지 본문 길이 합계로 응답·토큰·요금은 포함하지 않음. 왼쪽은 학습용 번역 끔, 오른쪽은 켬.

- 추천 1문장 일반 3040 → 3386
- 추천 1문장 간소 2037 → 2383
- 추천 9문장 일반 3504 → 3850
- 추천 9문장 간소 2501 → 2847
- 뜻 확인 837 → 1059
- 퀴즈 단독 요청 707
