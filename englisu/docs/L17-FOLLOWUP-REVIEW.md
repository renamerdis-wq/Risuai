# L17 후속 수정본 적용과 독립 검수 (앱 1.49.0)

찌삐삐의 후속 시험판(`811e822`, `eval/l17/followup.ts`)을 앱 사전에 **한 번** 적용하고 새 한영 자료로 봤다.

## 적용한 것

| 항목 | 개정 | 뜻 | 패턴 | 기존 패턴 가운데 빠진 것 |
|---|---|---|---|---|
| let out | 4 → 5 | 6 → 7 (세놓다 추가) | 14 → 32 | **1개**: `let out`만으로 "소리를 내다"를 고르던 패턴 |
| put … on | 3 → 4 | 9 | 25 → 36 | 없음 |
| put … down | 3 → 4 | 6 | 11 → 16 | 없음 |

적용 전 찌삐삐의 두 검사를 돌려 보고와 같은 결과를 확인했다(`checkFollowup.ts`: 추가 11 · 뜻 수정 4 · 보류 2, `regress.ts`: 530묶음에서 자동 출제 변경 0 · 낱말과 보충 표현 감소 0 · 뜻 확인 후보 3건 감소). 적용한 뒤에는 이 두 스크립트를 다시 돌리면 한 번 더 덧붙으므로 돌리지 않는다(같은 대조는 단위 시험으로 옮겼다).

## 독립 검수

- 자료 `eval/l17/pairs2.json`: 새 가상 장면 66개(let out · put on · put down 각 18개 + 겉모습만 비슷한 문장 12개). 새 작성자(하위 에이전트)가 썼고 저장소 · 사전 · 패턴을 보여 주지 않았다. 찌삐삐가 다음 검수에서 보라던 것(쉼표가 끼는 소리 명사, 장소 전치사, 수동태의 다른 뜻)이 나오도록 "형용사 사이의 쉼표, 수동태, 온갖 목적어"를 주문했다. 실제 채팅은 쓰지 않았다.
- 재현: `npx vite-node eval/l17/review.ts eval/l17/pairs2.json`
- **검수자는 🐑(사람이 아님)**.

| | 첫 L17 (1.47.0, 첫 독립 자료 72) | **후속 (1.49.0, 새 독립 자료 66)** |
|---|---|---|
| 대상 장면 | 54 | 54 |
| 찾음(더 구체적인 항목 포함) | 18 (33%) | **26 (48%)** |
| 찾은 것 가운데 미리 고른 뜻이 틀림 | 5 (모두 let out) | **2** (let out 0) |
| 겉모습만 비슷한 문장에서 잘못 잡음 | 0 / 18 (새 패턴 기준) | **0 / 12** |
| 번역 단서 | 4건 모두 맞음 | 7건 모두 맞음 |

### 고쳐진 것

- **let out의 기본 뜻 문제는 사라졌다.** 찾은 7건(휘파람 · 학교가 파하다 · 세놓은 집(수동) · 솔기를 늘리다 · 바지를 늘렸다(수동) · 비밀을 누설하다)이 모두 맞는 뜻으로 왔다.
- 수동태를 뜻대로 잡았다: had been let out to a painter(세놓다) · had been let out twice(늘리다) · had been put down after it bit(안락사) · was put down so swiftly(진압).
- 겉모습만 비슷한 문장 12개는 하나도 잡지 않았다. "The dogs were let out of the kennel yard"(수동 + of)와 "put down the lane at a run"도 걸리지 않았다.

### 아직 남은 것

**미리 고른 뜻이 틀린 2건**(둘 다 예전부터 있던 대명사 패턴이다):

- "put **her** down in front of guests"(깎아내리다) → "내려놓다"가 미리 골라진다. 대명사만으로는 가를 수 없다는 것은 찌삐삐도 적어 두었다. 뒤에 `in front of`가 오면 미리 고르지 않게 하는 정도는 해 볼 만하다.
- "put **it** down **to** the wind"(~탓으로 돌리다, 사전에 없는 뜻) → "내려놓다". `put it down to`는 제외하는 편이 낫다.

**못 찾은 28건**:

| 까닭 | 예 |
|---|---|
| 형용사 사이의 쉼표(찌삐삐가 짚은 것) | a short, bitter laugh · a long, shaky breath |
| 목록에 없는 수식어 · 명사 | a strangled cry · an enormous yawn · a curse · a string of oaths · her **grey** wool coat · his muddy boots · your mittens · that ridiculous hat · the little heater · the old radio · a scratchy jazz record · a film · a lavish dinner |
| 목록에 없는 목적어(사람 · 동물 · 물건) | the smuggler · The hens were let out · the two upstairs rooms · the bathwater · the child · the poor old girl · the plane · a deposit |
| 주어가 목록에 없음 | the theatre finally let out |
| 받아 적기 | Put down your name and your village · put a few hurried notes down |
| 수동태의 다른 뜻 | The harvest festival was put on by … · had been put on for the lawyer |

## 판단

- **적용해도 좋다(적용했다).** 새 독립 자료에서 잘못 잡은 것이 없고, 미리 고른 뜻이 틀리는 경우가 5건에서 2건으로 줄었으며, 찾는 비율이 33% → 48%로 올랐다.
- 패턴이 명사 · 수식어 목록에 기대는 한 새 자료마다 절반쯤은 놓친다. 목록을 늘리는 것만으로는 끝이 없다. 다음에는 "한정사 · 소유격 + 수식어 0~2개(쉼표 허용) + 명사 한 개" 같은 꼴 규칙을 소리 명사(let out)와 옷 · 기기(put on)에 한해 시험해 볼 만하다. 뒤에 장소 전치사가 오면 제외하는 지금의 안전장치는 그대로 둔다.
- 이 자료는 이제 개발에 쓴 자료다.

## 하지 않은 것

- 패턴을 고치지 않았다(찌삐삐의 자료). 사람 검수는 없다.
