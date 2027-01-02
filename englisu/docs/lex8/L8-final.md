# 사전 8차 · 구동사 100개 한국어 풀이 재검수

2.7.0 개발판 53fbb37d 기준. 기존 뜻 199개를 모두 ID별로 대조했다. 창작 소설체 209문장 중 208개는 등록 패턴과 일치했다. 분리형 35개는 대명사를 그대로 둔다. 영문 강조는 검토 범위다. 실제 앱 추천 순위·채점·뜻 자동 판정은 시험하지 않았다.

## 적용 제안

기존 18개 문구를 다듬고 5개 뜻을 별도 후보로 제안한다. 기존 카드의 뜻, ID와 복습 기록을 보존하고 새 뜻은 자동 선택하지 않는다. JSON에서 senseId가 null이면 신규 제안이다. 적용 전에 별도 ID와 난이도를 정한다.

- tear up은 tear, tears, tearing에서 두 뜻을 열어 둔다. tore와 torn 및 목적어가 끼는 찢기 패턴에는 눈물 뜻을 붙이지 않는다. teared up은 눈물 뜻만 허용한다. 현재 미등록이므로 의미별 제한이 가능해질 때까지 통합 형태표에 단순 추가하지 않는다.
- call up의 기억, work out의 계산, go through의 거래는 기존 뜻과 겹쳐 보일 수 있어 대조문을 추가했다. come apart는 물건, 대열, 심리 상태를 구분한다.
- 검수 전 123문장에 후속 80문장과 대조 6문장을 더했다. 처음부터 새 뜻으로 봐야 하는 예문은 기존 뜻 검수 실적에서 빼고 해당 뜻에 맞는 예문을 다시 채웠다.


## 1 · point out

**지적하다** · main

She **pointed out** the missing signature.  
그녀가 서명이 빠졌다고 지적했다.

**가리켜 알려 주다 → 가리켜 보이다** · alt1

“That's our island,” she said, **pointing it out** through the mist.  
그녀가 안개 너머 섬을 가리켰다. “저기가 우리 섬이야.”

## 2 · figure out

**알아내다** · main

By dawn I'd **figured it out**. The handwriting was mine.  
동이 틀 무렵에야 알아냈다. 내 필체였다.

**해결하다** · alt1

I **figured out** the last riddle just as the candle died.  
촛불이 꺼질 무렵 마지막 수수께끼를 풀었다.

## 3 · back down

**주장을 굽히다** · main

Even faced with the ledger, he refused to **back down**.  
장부를 들이밀어도 그는 주장을 굽히지 않았다.

**물러서다** · alt1

Even with a knife at his throat, the old man wouldn't **back down**.  
목에 칼이 들어와도 노인은 물러서지 않았다.

## 4 · hand in

**제출하다** · main

She folded the confession twice and **handed it in**.  
그녀는 자백서를 두 번 접어 제출했다.

## 5 · hand out

**나눠 주다** · main

He counted the blankets before **handing them out**.  
그는 담요를 세어 보고 나서 나눠 줬다.

## 6 · write down

**적어 두다** · main

“**Write it down** before I forget my own name.”  
“내 이름마저 잊기 전에 적어 둬.”

## 7 · cross out

**줄을 그어 지우다** · main

My name was still legible where he'd **crossed it out**.  
그가 줄을 그어 지운 내 이름은 여전히 읽을 수 있었다.

## 8 · fill in

**빈칸을 채우다** · main

One box was empty. I **filled it in** with a lie.  
한 칸이 비었다. 나는 거짓말로 그 칸을 채웠다.

**대신 일하다** · alt1

I'll **fill in** for the cook tonight.  
오늘 밤엔 내가 요리사 대신 일할게.

## 9 · fill out

**양식을 작성하다** · main

She took the form and **filled it out** in green ink.  
그녀는 양식을 받아 초록 잉크로 작성했다.

**몸집이 커지다 → 몸에 살이 붙다, 몸집이 커지다** · alt1

By spring the scrawny pup had **filled out**.  
봄이 오자 비쩍 말랐던 강아지의 몸에 살이 올랐다.

## 10 · check in

**숙박이나 탑승 수속을 하다** · main

I **checked in** under my mother's maiden name.  
나는 어머니의 결혼 전 성으로 투숙 수속을 했다.

**안부를 확인하다** · alt1

I **checked in** on Gran every night after work.  
퇴근하면 밤마다 할머니가 잘 계신지 살폈다.

## 11 · check out

**확인해 보다** · main

“**Check out** the footprints,” she whispered.  
“저 발자국 좀 봐.” 그녀가 속삭였다.

**퇴실하다** · alt1

He **checked out** at six, leaving his shoes by the bed.  
그는 신발을 침대 곁에 둔 채 여섯 시에 퇴실했다.

**대출하다** · alt2

He **checked out** three books on poisons.  
그는 독극물에 관한 책 세 권을 대출했다.

## 12 · call off

**취소하다 → 취소하다, 중단하다** · main

The search was barely an hour old when they **called it off**.  
수색을 시작한 지 한 시간도 안 돼 그들은 수색을 중단했다.

They **called off** the wedding the night before.  
그들은 전날 밤 결혼식을 취소했다.

## 13 · call back

**다시 전화하다** · main

“**Call back** when you're alone,” she whispered.  
“혼자 있을 때 다시 전화해.” 그녀가 속삭였다.

**다시 부르다** · alt1

The judge **called back** the witness as she reached the door.  
증인이 문 앞에 이르자 판사가 다시 불렀다.

## 14 · call up

**전화하다** · main

I **called up** my brother from the station.  
역에서 형에게 전화를 걸었다.

**불러내다 → 불러내다, 소집하다** · alt1

The general **called up** the reserves at dawn.  
장군은 새벽에 예비군을 소집했다.

**새 뜻 → 기억을 떠올리게 하다** · 추가 후보

The smell of chalk **called up** a memory of my father.  
분필 냄새에 아버지의 모습이 떠올랐다.

## 15 · turn up

**나타나다** · main

On the third night a boy **turned up** wearing my coat.  
사흘째 밤에 내 외투를 입은 소년이 나타났다.

**소리 등을 키우다** · alt1

He **turned up** the radio to drown out the shouting.  
그는 고함을 덮으려고 라디오 소리를 키웠다.

## 16 · turn on

**켜다** · main

She **turned on** the light with her elbow.  
그녀는 팔꿈치로 불을 켰다.

**돌변해 공격하다** · alt1

Even his own dogs **turned on** him.  
그가 기르던 개들조차 돌변해 그를 공격했다.

## 17 · turn back

**되돌아가다** · main

At the sound of the bell, we **turned back**.  
종소리가 들리자 우리는 발길을 돌렸다.

**되돌려 보내다** · alt1

The guards **turned back** anyone without a seal.  
경비병들은 인장이 없는 사람은 모두 돌려보냈다.

## 18 · switch off

**끄다** · main

The radio hissed until I **switched it off**.  
라디오는 내가 끌 때까지 지직거렸다.

**집중을 멈추다 → 집중력을 잃다, 귀를 닫다** · alt1

Halfway through the lecture I **switched off**.  
강의 중간부터 나는 딴생각에 빠졌다.

## 19 · switch on

**켜다** · main

I found the lamp but dared not **switch it on**.  
등잔 모양의 전등을 찾았지만 감히 켜지 못했다.

## 20 · clean up

**청소하다** · main

We **cleaned up** the kitchen before the blood could dry.  
피가 마르기 전에 우리는 부엌을 청소했다.

**정리하다** · alt1

I **cleaned up** the mess on his desk while he slept.  
그가 잠든 사이 어지러운 책상을 정리했다.

## 21 · clear up

**날이 개다** · main

By the time the sky **cleared up**, the boat was gone.  
날이 갰을 때 배는 이미 사라지고 없었다.

**오해를 풀다** · alt1

One word from her **cleared up** the misunderstanding.  
그녀의 말 한마디에 오해가 풀렸다.

## 22 · sort out

**해결하다** · main

“We'll **sort out** the rent tomorrow,” he promised.  
“집세 문제는 내일 해결할게.” 그가 약속했다.

**분류하다** · alt1

I spread the letters on the rug and **sorted them out** by date.  
편지를 양탄자 위에 펼쳐 날짜순으로 분류했다.

## 23 · throw away

**버리다** · main

I **threw away** the key but kept the ribbon.  
열쇠는 버렸지만 리본은 간직했다.

**기회를 날리다** · alt1

“Your only chance, and you **threw it away**.”  
“하나뿐인 기회를 네가 날려 버렸어.”

## 24 · try on

**입어 보다 → 입어 보다, 신어 보다, 착용해 보다** · main

The boots were too small, but he **tried them on** anyway.  
장화는 작았지만 그는 그래도 신어 봤다.

She **tried on** the veil in secret.  
그녀는 몰래 면사포를 써 봤다.

## 25 · wear out

**닳게 하다** · main

I **wore out** two pairs of shoes looking for him.  
그를 찾아다니느라 신발 두 켤레를 닳도록 신었다.

**지치게 하다** · alt1

The climb **wore out** even our guide.  
오르막에 길잡이마저 녹초가 됐다.

## 26 · pay back

**돈을 갚다** · main

“I'll **pay back** every penny,” the boy swore.  
“한 푼도 남김없이 갚을게요.” 소년이 맹세했다.

**앙갚음하다** · alt1

He meant to **pay back** the men who had betrayed him.  
그는 자신을 배신한 자들에게 앙갚음할 작정이었다.

## 27 · pay off

**성과를 내다** · main

Years of waiting finally **paid off**. The light blinked twice.  
오랜 기다림이 마침내 결실을 봤다. 불빛이 두 번 깜박였다.

**빚을 다 갚다** · alt1

We **paid off** the mortgage the day the roof collapsed.  
지붕이 무너진 날 우리는 집 담보 대출금을 다 갚았다.

## 28 · bring up

**화제로 꺼내다** · main

We'd agreed to forget the well. Then she **brought it up** at dinner.  
우물 얘기는 잊기로 했는데 저녁 자리에서 그녀가 그 얘기를 꺼냈다.

**키우다** · alt1

My uncle **brought up** six children on a ferryman's wages.  
삼촌은 뱃사공 품삯으로 아이 여섯을 키웠다.

## 29 · bring in

**들여오다** · main

The tide **brought in** a single red shoe.  
밀물이 빨간 신발 한 짝을 실어 왔다.

**도입하다** · alt1

The new warden **brought in** a curfew.  
새 소장은 통금 제도를 도입했다.

**수입을 올리다** · alt2

The orchard **brought in** just enough to keep us fed.  
과수원에서 버는 돈으로 겨우 입에 풀칠을 했다.

## 30 · show up

**나타나다** · main

Nobody **showed up** for the funeral but the postman.  
장례식에 나타난 건 우편배달부뿐이었다.

**눈에 띄다** · alt1

Against the snow, every drop of blood **showed up**.  
눈 위에선 핏방울 하나하나가 눈에 띄었다.

## 31 · shut down

**작동을 멈추다** · main

One by one the engines **shut down**.  
엔진들이 하나씩 멎었다.

**폐쇄하다** · alt1

They **shut down** the mine the year I was born.  
내가 태어난 해에 그들은 광산을 폐쇄했다.

## 32 · slow down

**속도를 늦추다** · main

The train **slowed down** at the ruined chapel.  
열차는 허물어진 예배당 앞에서 속도를 늦췄다.

## 33 · speed up

**속도를 높이다 → 속도가 빨라지다, 속도를 높이다** · main

Behind me the footsteps **sped up**.  
등 뒤에서 발걸음이 빨라졌다.

## 34 · warm up

**몸을 풀다** · main

She **warmed up** in the wings, counting under her breath.  
그녀는 무대 옆에서 나직이 수를 세며 몸을 풀었다.

**따뜻하게 하다** · alt1

I **warmed up** the soup she'd left for me.  
그녀가 남겨 둔 수프를 데웠다.

## 35 · cool down

**식다** · main

I let the barrel **cool down** before I touched it.  
나는 총열이 식기를 기다렸다가 손을 댔다.

**진정하다** · alt1

I waited outside until he **cooled down**.  
그가 진정할 때까지 밖에서 기다렸다.

## 36 · cheer up

**기운을 내다** · main

He **cheered up** a little when the dog came home.  
개가 돌아오자 그도 조금 기운을 냈다.

**기운을 북돋다** · alt1

Even the rain couldn't drown out the song that **cheered up** the whole camp.  
빗소리도 야영지 사람들 모두의 기운을 북돋운 노래를 묻어 버리진 못했다.

## 37 · wake up

**잠에서 깨다** · main

I **woke up** with a key under my tongue.  
잠에서 깨니 혀 밑에 열쇠가 있었다.

**깨우다** · alt1

The snap of a twig **woke up** the baby.  
나뭇가지 부러지는 소리에 아기가 깼다.

## 38 · get up

**일어나다** · main

Nobody **got up** to let the judge in.  
판사에게 문을 열어 주려고 일어나는 사람은 없었다.

## 39 · move in

**이사 오다** · main

We **moved in** before the paint was dry.  
페인트가 마르기도 전에 우린 이사 왔다.

**다가가다** · alt1

The wolves **moved in** for the kill.  
늑대들이 숨통을 끊으러 다가왔다.

## 40 · break in

**침입하다** · main

Someone **broke in** while we were at church.  
우리가 교회에 간 사이 누군가 침입했다.

**말을 가로막다 → 말을 끊고 끼어들다** · alt1

“But he was blind,” the child **broke in**.  
“하지만 그 사람은 앞을 못 봤잖아요.” 아이가 말참견을 했다.

**길들이다** · alt2

It took weeks to **break in** those boots.  
그 장화를 길들이는 데 몇 주나 걸렸다.

## 41 · blow out

**불어 끄다** · main

The candles guttered. She **blew them out** before he could make a wish.  
촛불이 흔들렸다. 그가 소원을 빌기도 전에 그녀가 불어 껐다.

**불어서 꺼지다 → 바람에 꺼지다** · alt1

The lamp **blew out** in the gale.  
거센 바람에 등불이 꺼졌다.

## 42 · blow up

**폭발하다** · main

The boiler **blew up** at midnight.  
한밤중에 보일러가 폭발했다.

**폭파하다** · alt1

They **blew up** the bridge behind us.  
그들은 우리가 건넌 다리를 폭파했다.

**부풀리다** · alt2

He tied the balloon to his wrist after **blowing it up**.  
그는 풍선을 불어 부풀린 뒤 손목에 묶었다.

## 43 · break out

**갑자기 발생하다** · main

A fight **broke out** over the last orange.  
마지막 오렌지 하나를 두고 싸움이 벌어졌다.

**탈출하다** · alt1

Two prisoners **broke out** during the storm.  
폭풍이 몰아치는 사이 죄수 둘이 탈출했다.

## 44 · break up

**헤어지다** · main

We **broke up** the night the river froze.  
강이 얼어붙던 밤에 우리는 헤어졌다.

**흩어지다** · alt1

At dawn the crowd **broke up**.  
날이 밝자 군중이 흩어졌다.

**해산시키다** · alt2

Mounted police **broke up** the crowd.  
기마경찰이 군중을 해산시켰다.

## 45 · break through

**뚫고 나아가다** · main

A shaft of sunlight **broke through** the shutters.  
한 줄기 햇살이 덧문 틈을 뚫고 들어왔다.

**돌파하다** · alt1

By dusk we had **broken through** their defenses.  
해 질 무렵 우리는 적의 방어선을 돌파했다.

## 46 · bring along

**데리고 오다** · main

“The twins? **Bring them along**,” he said, setting two more places.  
“쌍둥이? 데려와.” 그가 식기 두 벌을 더 놓으며 말했다.

**가지고 오다** · alt1

She **brought along** a spare pair of glasses.  
그녀는 여분의 안경을 가져왔다.

## 47 · bring out

**꺼내 놓다** · main

She kept the good china locked away and **brought it out** only at Christmas.  
그녀는 귀한 도자기 그릇을 장에 넣어 잠가 두고 성탄절에만 꺼냈다.

**드러나게 하다** · alt1

The blue scarf **brought out** the grey in his eyes.  
파란 목도리 덕에 그의 눈에 감도는 잿빛이 도드라졌다.

**출시하다** · alt2

The firm **brought out** a cheaper model that winter.  
그해 겨울 회사는 더 저렴한 모델을 출시했다.

## 48 · burn down

**불타 없어지다** · main

The inn **burned down** the night we left.  
우리가 떠난 밤에 여관이 불타 없어졌다.

**태워 버리다** · alt1

They bought the mill in May and **burned it down** in June.  
그들은 오월에 방앗간을 사서 유월에 불태워 버렸다.

## 49 · burn out

**기력이 소진되다** · main

She **burned out** after years on the night shift.  
수년간 야간 근무를 한 끝에 그녀는 기진맥진해졌다.

**다 타 버리다** · alt1

The last candle **burned out** just before dawn.  
동트기 직전 마지막 초가 다 타 버렸다.

## 50 · catch up

**따라잡다** · main

I **caught up** with her at the bend.  
굽잇길에서야 그녀를 따라잡았다.

**밀린 이야기를 나누다** · alt1

We **caught up** over tea until the lamps went out.  
우리는 등불이 꺼질 때까지 차를 마시며 밀린 이야기를 나눴다.

## 51 · chase away

**쫓아내다** · main

The crows returned each time I **chased them away**.  
까마귀들은 내가 쫓아낼 때마다 돌아왔다.

## 52 · come apart

**분리되다 → 붙어 있던 것이 떨어지다, 풀리다** · main

The book **came apart** in my hands.  
책이 내 손안에서 낱장으로 뜯어졌다.

**흩어지다 → 흩어지다, 대열이 흐트러지다** · alt1

Under the first volley their formation **came apart**.  
첫 일제 사격에 대열이 흐트러졌다.

**새 뜻 → 감정적으로 무너지다** · 추가 후보

At the funeral he **came apart**.  
장례식에서 그는 무너져 내렸다.

## 53 · come over

**집에 놀러 오다** · main

**Come over** after supper.  
저녁 먹고 우리 집에 놀러 와.

**감정이 밀려오다** · alt1

A strange calm **came over** me as the ice cracked.  
얼음이 갈라지자 묘한 평온이 밀려왔다.

## 54 · come up

**화제로 나오다** · main

His name **came up** once, between courses.  
식사 도중 음식이 바뀌는 사이에 그의 이름이 한 번 나왔다.

**일이 생기다** · alt1

“Something's **come up**,” she said, reaching for her coat.  
“일이 좀 생겼어.” 그녀가 외투에 손을 뻗으며 말했다.

**다가오다** · alt2

My trial was **coming up**, and I still had no lawyer.  
재판이 다가오는데 아직 변호사도 없었다.

## 55 · count on

**믿고 의지하다** · main

“You can **count on** me,” she said, avoiding my eyes.  
“날 믿어도 돼.” 그녀가 내 눈을 피하며 말했다.

**기대하다** · alt1

I hadn't **counted on** a second chance.  
두 번째 기회까지 기대하진 않았다.

## 56 · cut back

**줄이다** · main

That winter we **cut back** on everything except coal.  
그해 겨울 우리는 석탄만 빼고 다 줄였다.

**가지치기하다** · alt1

She **cut back** the roses after the last frost.  
마지막 서리가 내린 뒤 그녀는 장미 가지를 쳤다.

## 57 · dry off

**물기를 말리다 → 물기를 닦거나 말리다** · main

He **dried off** with the only towel in the house.  
그는 집에 단 한 장뿐인 수건으로 물기를 닦았다.

## 58 · dress up

**차려입다** · main

We **dressed up** for dinner even when we had no guests.  
손님이 없는 날에도 저녁 식사 때면 옷을 차려입었다.

**분장하다** · alt1

She **dressed up** as a widow for the ball.  
그녀는 무도회에 가려고 과부로 분장했다.

## 59 · drop off

**내려 주다** · main

I **dropped them off** a mile short of the border.  
나는 국경을 일 마일 앞두고 그들을 내려 줬다.

**갖다 주다** · alt1

I **dropped off** the parcel at her door and ran.  
그녀의 집 문 앞에 소포를 갖다 놓고 달렸다.

**잠들다** · alt2

The child **dropped off** halfway through the story.  
아이는 이야기를 듣다 말고 잠들었다.

**감소하다** · alt3

Sales **dropped off** as soon as the rumors spread.  
소문이 퍼지자마자 매출이 줄었다.

## 60 · eat out

**외식하다** · main

We **ate out** the night the ceiling fell in.  
천장이 무너진 날 밤 우리는 외식을 했다.

## 61 · fall apart

**산산이 부서지다** · main

The clay bird **fell apart** in my hands.  
진흙으로 빚은 새가 내 손안에서 산산이 부서졌다.

**무너지다** · alt1

At the sound of her voice, I **fell apart**.  
그녀의 목소리가 들리자 나는 무너져 내렸다.

## 62 · fall behind

**뒤처지다** · main

The youngest **fell behind** on the steep path.  
가파른 길에서 막내가 뒤처졌다.

**밀리다** · alt1

By October we'd **fallen behind** on the rent.  
시월이 되자 집세가 밀렸다.

## 63 · fall out

**빠지다** · main

A brass key **fell out** of his sleeve.  
그의 소매에서 놋쇠 열쇠가 툭 빠졌다.

**사이가 틀어지다** · alt1

We **fell out** over a dog neither of us owned.  
우리 둘 중 누구의 개도 아닌데, 그 개 때문에 사이가 틀어졌다.

## 64 · get away

**벗어나다 → 벗어나다, 달아나다** · main

The thief **got away** with nothing but a photograph.  
도둑은 사진 한 장만 들고 달아났다.

**휴가를 떠나다** · alt1

We **got away** for a week in June.  
유월에 우리는 일주일간 휴가를 떠났다.

## 65 · get by

**그럭저럭 해내다** · main

With three words of French I **got by** in Paris.  
아는 프랑스어가 세 단어뿐이었지만 파리에서 그럭저럭 지냈다.

**근근이 살아가다** · alt1

We **got by** on bread and borrowed money.  
빵과 빌린 돈으로 근근이 살았다.

## 66 · get over

**극복하다** · main

He never **got over** his sister's death.  
그는 누이의 죽음으로 입은 상처를 끝내 극복하지 못했다.

**회복하다** · alt1

She **got over** the flu in time for the wedding.  
그녀는 결혼식 전에 독감에서 회복했다.

## 67 · give away

**거저 주다** · main

She **gave away** every coat she owned.  
그녀는 가진 외투를 전부 거저 나눠 줬다.

**비밀을 드러내다 → 비밀이나 속내를 드러내다** · alt1

His face betrayed nothing, but his hands **gave it away**.  
표정은 태연했지만 손이 속내를 드러냈다.

## 68 · give in

**굴복하다** · main

The last fortress finally **gave in**.  
마지막 요새도 마침내 굴복했다.

**마지못해 양보하다** · alt1

At the third knock I **gave in** and opened the door.  
세 번째 노크에 나는 마지못해 문을 열어 줬다.

## 69 · go ahead

**진행하다 → 진행하다, 진행되다** · main

The hearing **went ahead** without him.  
심리는 그가 없는 채로 진행됐다.

**먼저 가다** · alt1

“**Go ahead**. I'll follow the tracks.”  
“먼저 가. 난 발자국을 따라갈게.”

## 70 · go off

**경보가 울리다** · main

The alarm **went off** at precisely four.  
정각 네 시에 경보가 울렸다.

**폭발하다** · alt1

The bomb **went off** beneath the clock tower.  
시계탑 아래에서 폭탄이 터졌다.

**상하다** · alt2

The milk had **gone off** in the heat.  
더위에 우유가 상했다.

## 71 · go on

**계속하다** · main

He **went on** reading as the room filled with smoke.  
방 안에 연기가 차올라도 그는 계속 책을 읽었다.

**일어나다** · alt1

“What **went on** in that cellar?”  
“그 지하실에서 무슨 일이 있었지?”

## 72 · go through

**겪다** · main

No child should **go through** what she did.  
그 아이가 겪은 일을 어떤 아이도 겪어선 안 된다.

**꼼꼼히 살펴보다** · alt1

I **went through** his pockets twice.  
나는 그의 주머니를 두 번이나 샅샅이 뒤졌다.

**통과하다** · alt2

The bill **went through** Parliament by a single vote.  
법안은 한 표 차로 의회를 통과했다.

**새 뜻 → 거래가 성사되다** · 추가 후보

The sale **went through** just before the bank closed.  
은행이 문을 닫기 직전에 매매가 성사됐다.

## 73 · grow apart

**사이가 점차 멀어지다** · main

Somewhere between the weddings and the funerals, we **grew apart**.  
결혼식과 장례식을 치르는 사이 우리는 조금씩 멀어졌다.

## 74 · hang out

**어울려 시간을 보내다** · main

We **hung out** behind the bakery after school.  
방과 후엔 빵집 뒤편에서 어울려 놀았다.

**널어 말리다** · alt1

She **hung out** the sheets before the fog lifted.  
안개가 걷히기 전에 그녀는 시트를 널었다.

## 75 · hold up

**들어 올리다** · main

She lifted the coin and **held it up** to the light.  
그녀는 동전을 집어 불빛에 비춰 보려고 들어 올렸다.

**지연시키다** · alt1

A fallen tree **held up** the convoy until noon.  
쓰러진 나무 한 그루 때문에 수송대가 정오까지 발이 묶였다.

**버티다** · alt2

The bridge **held up** through the storm.  
다리는 폭풍에도 버텨 냈다.

## 76 · join in

**함께 참여하다** · main

By the second verse even the guard had **joined in**.  
2절에 이르자 경비병까지 따라 불렀다.

## 77 · keep on

**계속하다** · main

He **kept on** digging long after the others left.  
다들 떠난 뒤에도 그는 한참이나 계속 땅을 팠다.

**계속 고용하다** · alt1

They **kept on** the cook after the old lord died.  
늙은 영주가 죽은 뒤에도 그들은 요리사를 계속 고용했다.

## 78 · knock down

**쳐서 넘어뜨리다** · main

A wave **knocked down** the tallest sailor.  
파도가 가장 키 큰 선원을 쳐서 넘어뜨렸다.

**철거하다** · alt1

The wall had stood for centuries. They **knocked it down** in a day.  
수백 년을 버틴 벽을 그들은 하루 만에 허물었다.

## 79 · leave out

**빼놓다** · main

I knew the ending and **left it out** on purpose.  
나는 결말을 알면서도 일부러 빼놓았다.

**제외하다** · alt1

They **left out** the youngest when they picked teams.  
편을 짤 때 그들은 막내를 뺐다.

## 80 · let down

**실망시키다** · main

“Don't **let down** the team,” he said.  
“팀을 실망시키지 마.” 그가 말했다.

**아래로 내리다 → 아래로 내리다, 묶은 머리를 풀다** · alt1

She **let down** her hair and unpinned the last white rose.  
그녀는 묶은 머리를 풀고 마지막 흰 장미를 뽑았다.

## 81 · log in

**로그인하다** · main

I **logged in** with a dead man's password.  
죽은 남자의 비밀번호로 로그인했다.

## 82 · log out

**로그아웃하다** · main

I **logged out** just as the handle turned.  
손잡이가 돌아가는 순간 로그아웃했다.

## 83 · stay up

**늦게까지 자지 않다** · main

We **stayed up** all night waiting for snow.  
우리는 눈을 기다리며 밤새 잠들지 않았다.

## 84 · look up

**찾아보다** · main

I copied the word onto my cuff and **looked it up** at home.  
그 단어를 소맷부리에 베껴 적고 집에서 찾아봤다.

**올려다보다** · alt1

He **looked up** from the letter and smiled.  
그는 편지에서 눈을 들어 미소를 지었다.

**나아지다** · alt2

Things were **looking up** at last.  
드디어 형편이 나아지고 있었다.

## 85 · make out

**겨우 알아보다** · main

Through the rain I could barely **make out** a face.  
빗속에서 나는 누군가의 얼굴을 겨우 알아볼 수 있었다.

**간신히 알아듣다** · alt1

I couldn't **make out** a word above the wind.  
바람 소리에 한마디도 알아들을 수 없었다.

**진하게 키스하다** · alt2

The newlyweds were **making out** in the lift.  
신혼부부는 승강기 안에서 진하게 키스하고 있었다.

## 86 · pass out

**기절하다** · main

She **passed out** at the sight of the needle.  
그녀는 주삿바늘을 보고 기절했다.

**나눠 주다** · alt1

The nurse **passed out** blankets as the ward grew cold.  
병실이 추워지자 간호사가 담요를 나눠 줬다.

## 87 · pull out

**꺼내다** · main

He found the letter under the lining and **pulled it out** with two fingers.  
그는 안감 밑에서 편지를 찾아 두 손가락으로 꺼냈다.

**철수하다** · alt1

The last troops **pulled out** before sunrise.  
마지막 부대가 일출 전에 철수했다.

**출발하다** · alt2

The train **pulled out** as I reached the platform.  
승강장에 도착하는 순간 열차가 출발했다.

## 88 · put back

**제자리에 놓다** · main

I read the diary and **put it back** before dawn.  
나는 동이 트기 전에 일기를 읽고 제자리에 놓았다.

**미루다** · alt1

They **put back** the wedding by a month.  
그들은 결혼식을 한 달 미뤘다.

## 89 · put out

**불을 끄다** · main

The rug caught fire. He **put it out** with his coat.  
양탄자에 불이 붙었다. 그는 외투로 불을 껐다.

**내놓다** · alt1

She **put out** a bowl of milk for the stray.  
그녀는 길고양이를 위해 우유 한 그릇을 내놓았다.

**곤란하게 하다 → 곤란하게 하다, 폐를 끼치다** · alt2

“I hate to **put out** your family,” I said, clutching my suitcase.  
“댁에 폐를 끼치고 싶진 않아요.” 나는 여행 가방을 꼭 쥐고 말했다.

## 90 · run away

**도망치다** · main

At nine I **ran away** from home with a spoon and a map.  
아홉 살에 나는 숟가락 하나와 지도를 들고 집에서 도망쳤다.

## 91 · run over

**차로 치다 → 차로 치거나 깔고 지나가다** · main

A truck **ran over** his bicycle at the crossing.  
건널목에서 트럭이 그의 자전거를 깔고 지나갔다.

**훑어보다** · alt1

She **ran over** the plan once more in her head.  
그녀는 머릿속으로 계획을 한 번 더 훑어봤다.

**예정 시간을 넘기다** · alt2

The meeting **ran over** by an hour.  
회의가 예정 시간보다 한 시간 더 길어졌다.

## 92 · sell out

**매진되다** · main

The tickets **sold out** before we reached the window.  
매표창구에 닿기도 전에 표가 매진됐다.

**다 팔다** · alt1

We **sold out** of bread before the first ferry docked.  
첫 배가 닿기도 전에 빵을 다 팔았다.

**신념을 저버리다** · alt2

“You **sold out** for a corner office,” she said.  
“전망 좋은 임원실 하나에 소신을 팔았구나.” 그녀가 말했다.

## 93 · set off

**출발하다** · main

We **set off** before the bells rang.  
우리는 종이 울리기 전에 출발했다.

**작동시키다** · alt1

A single match **set off** the sprinklers.  
성냥 한 개비가 스프링클러를 작동시켰다.

**촉발하다** · alt2

A single laugh **set off** a riot.  
웃음 한 번이 폭동을 촉발했다.

## 94 · set up

**설치하다** · main

He carried the tripod upstairs and **set it up** by the window.  
그는 삼각대를 위층으로 옮겨 창가에 설치했다.

**설립하다** · alt1

The sisters **set up** a school in the old jail.  
자매는 옛 감옥에 학교를 세웠다.

**준비하다** · alt2

I **set up** a meeting with the widow for Friday.  
금요일에 미망인과 만날 자리를 마련했다.

## 95 · sign up

**신청하다** · main

I **signed up** for the night shift to avoid her.  
그녀를 피하려고 야간 근무를 신청했다.

## 96 · save up

**저축하다** · main

For six years she **saved up** for a one-way ticket.  
그녀는 편도 표 한 장을 사려고 육 년 동안 돈을 모았다.

## 97 · take over

**인계받다** · main

His aunt ran the inn until he **took it over** at nineteen.  
열아홉 살에 그가 여관을 물려받기 전까지는 고모가 운영했다.

**장악하다** · alt1

By morning the rebels had **taken over** the port.  
아침이 되자 반군이 항구를 장악한 상태였다.

## 98 · tear up

**찢어 버리다** · main

I read the will twice before **tearing it up**.  
나는 유언장을 두 번 읽고 나서 찢어 버렸다.

He **tore up** the note without reading it.  
그는 쪽지를 읽지도 않고 찢어 버렸다.

The note lay **torn up** on the floor.  
쪽지가 갈기갈기 찢긴 채 바닥에 놓여 있었다.

**새 뜻 → 눈물이 고이다** · 추가 후보

I **tear up** whenever I hear that song.  
그 노래를 들을 때마다 눈물이 고인다.

She teared up at the sound of his voice. (현행 형태 미등록)  
그의 목소리를 듣자 그녀는 눈물이 핑 돌았다.

## 99 · work out

**운동하다** · main

He **worked out** in the cellar while the town slept.  
온 마을이 잠든 사이 그는 지하실에서 운동했다.

**해결하다** · alt1

We **worked out** a solution before the sun rose.  
해가 뜨기 전에 우리는 해결책을 찾아냈다.

**잘 풀리다** · alt2

Everything **worked out** in the end.  
결국 다 잘 풀렸다.

**새 뜻 → 계산해 내다** · 추가 후보

The figures made no sense until we **worked them out** on paper.  
그 수치들은 종이에 계산해 보고 나서야 이해가 됐다.

## 100 · wrap up

**마무리하다** · main

Let's **wrap up** before the tide turns.  
물때가 바뀌기 전에 마무리하자.

**포장하다** · alt1

She slipped the ring into a box and **wrapped it up** in yesterday's paper.  
그녀는 반지를 상자에 넣고 어제 신문으로 포장했다.
