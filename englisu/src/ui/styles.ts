export const CSS = `
:root{
  --bg:#FBF8F3;--card:#FFFFFF;--ink:#2B2433;--ink2:#6E6678;--ink3:#A39BAE;--line:#EDE7F1;
  /* UI 바이블 1.0의 색: 글자로 쓰는 색은 제 바탕 위에서 4.5:1 이상 */
  --pri:#6945DA;--pri-d:#5535C0;--pri-ink:#fff;--pri-soft:#F0EBFF;
  --acorn:#845116;--acorn-soft:#FBF0DF;--ok:#176B4B;--ok-soft:#E4F6EC;--bad:#A42D3B;--bad-soft:#FDECEA;--warn:#874710;--warn-soft:#FFF3DD;
  --shadow:0 1px 2px rgba(43,36,51,.05),0 6px 20px rgba(43,36,51,.06);
  --r:18px;--tab:62px;
}
[data-theme=dark]{
  --bg:#16131B;--card:#211D29;--ink:#F2EDF8;--ink2:#ACA3B9;--ink3:#7B7388;--line:#322C3D;
  --pri:#AB98FF;--pri-d:#9781F2;--pri-ink:#17121F;--pri-soft:#2C2447;
  --acorn:#E0A963;--acorn-soft:#33281A;--ok:#5CC796;--ok-soft:#18301F;--bad:#F0807B;--bad-soft:#3A1E1D;--warn:#F0B35A;--warn-soft:#352914;
  --shadow:0 1px 2px rgba(0,0,0,.3),0 6px 20px rgba(0,0,0,.25);
}
/* 화면 색 세 가지: 달빛(기본, 위의 값) · 숲 · 딸기. 색과 버튼 장식만 바꾼다. 여섯 벌 모두 글자 대비 4.5:1 이상(docs/VERIFICATION.md 49) */
[data-palette=forest]{--bg:#FAF7EE;--line:#E9E3D2;--pri:#245948;--pri-d:#1B4638;--pri-ink:#fff;--pri-soft:#E4EFE7}
[data-palette=forest][data-theme=dark]{--bg:#141A17;--card:#1D2521;--line:#2C3832;--pri:#8FD1B4;--pri-d:#74B899;--pri-ink:#10211A;--pri-soft:#1F3329}
[data-palette=berry]{--bg:#FFFCF6;--line:#F3E6E3;--pri:#A32C4D;--pri-d:#86223E;--pri-ink:#fff;--pri-soft:#FFE9EC;--btn:#FFE0E4;--btn-ink:#A32C4D;--btn-d:#F0B9C4}
[data-palette=berry][data-theme=dark]{--bg:#1B1416;--card:#271D20;--line:#3A2B2F;--pri:#FF9DB4;--pri-d:#E58199;--pri-ink:#2A0F18;--pri-soft:#3D2029;--btn:#4A2230;--btn-ink:#FFD3DD;--btn-d:#341722}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;background:var(--bg) !important;color:var(--ink);
  font-family:Pretendard,"Apple SD Gothic Neo","Noto Sans KR",system-ui,-apple-system,"Segoe UI",sans-serif;
  font-size:16px;line-height:1.55;-webkit-text-size-adjust:100%;overscroll-behavior:none}
button,input,textarea,select{font:inherit;color:inherit}
button{cursor:pointer;border:0;background:none;padding:0}
#app{height:100%;display:flex;flex-direction:column;max-width:560px;margin:0 auto;position:relative}
#app.wide{max-width:980px}
.top{display:flex;align-items:center;gap:6px;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 8px;min-height:54px}
.top h1{font-size:18px;font-weight:800;margin:0;flex:1;letter-spacing:-.02em;display:flex;align-items:center;gap:6px;min-width:0}
.top h1 .logo{color:var(--pri);display:inline-flex}
.top h1 small{font-weight:600;color:var(--ink3);font-size:12px}
.ico{display:inline-flex;align-items:center;justify-content:center}
.iconbtn{width:44px;height:44px;border-radius:14px;display:inline-flex;align-items:center;justify-content:center;color:var(--ink2);flex:none}
.iconbtn:active{background:var(--line)}
.pill{height:38px;padding:0 14px;border-radius:999px;background:var(--card);box-shadow:var(--shadow);font-size:13.5px;font-weight:700;color:var(--ink2);display:inline-flex;align-items:center;gap:6px;flex:none}
main{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px 16px 28px;scroll-behavior:smooth}
main.pad-bar{padding-bottom:110px}
.tabs{display:flex;background:var(--card);border-top:1px solid var(--line);padding:6px 8px calc(env(safe-area-inset-bottom,0px) + 6px)}
.tabs button{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11px;font-weight:700;color:var(--ink3);padding:6px 0;border-radius:14px;min-height:50px}
.tabs button.on{color:var(--pri)}
.tabs button.on .ico{background:var(--pri-soft);border-radius:12px;padding:2px 14px}
.tabs .ico{padding:2px 14px;transition:background .2s}
.card{background:var(--card);border-radius:var(--r);padding:16px;box-shadow:var(--shadow);margin:12px 0}
.card.flat{box-shadow:none;border:1px solid var(--line)}
.card.soft{background:var(--pri-soft);box-shadow:none}
.card.acorn{background:var(--acorn-soft);box-shadow:none}
.card h2,.sec{font-size:15px;font-weight:800;margin:0 0 8px;letter-spacing:-.01em}
.sec{margin:22px 2px 8px;color:var(--ink2);font-size:13px}
.muted{color:var(--ink2);font-size:13.5px}
.tiny{font-size:12px;color:var(--ink3)}
.row{display:flex;align-items:center;gap:10px}
.row.wrap{flex-wrap:wrap}
.grow{flex:1;min-width:0}
.stack>*+*{margin-top:10px}
.btn{min-height:48px;padding:0 18px;border-radius:15px;font-weight:800;font-size:15.5px;background:var(--card);border:1.5px solid var(--line);display:inline-flex;align-items:center;justify-content:center;gap:8px;text-align:center;transition:transform .08s,background .15s}
.btn:active{transform:scale(.97)}
.btn.pri{background:var(--pri);color:var(--pri-ink);border-color:transparent;box-shadow:0 4px 0 var(--pri-d)}
.btn.pri:active{transform:translateY(3px);box-shadow:0 1px 0 var(--pri-d)}
.btn.big{min-height:58px;font-size:17px;border-radius:18px;width:100%}
.btn.block{width:100%}
.btn.ghost{border-color:transparent;background:transparent;color:var(--pri);font-weight:700}
.btn.sm{min-height:38px;font-size:13.5px;padding:0 13px;border-radius:12px}
.btn.danger{color:var(--bad)}
.btn[disabled]{opacity:.45;pointer-events:none;box-shadow:none}
.chip{display:inline-flex;align-items:center;height:24px;padding:0 9px;border-radius:999px;font-size:11.5px;font-weight:800;background:var(--line);color:var(--ink2);white-space:nowrap}
.chip.pri{background:var(--pri-soft);color:var(--pri)}
.chip.ok{background:var(--ok-soft);color:var(--ok)}
.chip.warn{background:var(--warn-soft);color:var(--warn)}
.chip.acorn{background:var(--acorn-soft);color:var(--acorn)}
.seg{display:flex;gap:6px;overflow-x:auto;padding:2px;scrollbar-width:none}
.seg::-webkit-scrollbar{display:none}
.seg button{min-height:38px;padding:0 14px;border-radius:999px;font-size:13.5px;font-weight:800;background:var(--card);border:1.5px solid var(--line);color:var(--ink2);white-space:nowrap;flex:none}
.seg button.on{background:var(--pri);border-color:var(--pri);color:var(--pri-ink)}
.seg button[disabled]{opacity:.5}
.en{font-family:ui-serif,Georgia,"Iowan Old Style","Times New Roman",serif;font-size:19px;line-height:1.6;letter-spacing:.005em;word-break:break-word}
.ko{font-size:15px;color:var(--ink2);word-break:keep-all}
.ko.lead{font-size:16px;color:var(--ink);font-weight:700}
.bar{height:10px;border-radius:999px;background:var(--line);overflow:hidden}
.bar>i{display:block;height:100%;border-radius:999px;background:var(--pri);transition:width .35s cubic-bezier(.2,.8,.2,1)}
.bar.acorn>i{background:var(--acorn)}
.week{display:flex;justify-content:space-between;gap:4px;margin-top:12px}
.week div{flex:1;text-align:center;font-size:11px;color:var(--ink3);font-weight:700}
.week b{display:flex;align-items:center;justify-content:center;width:32px;height:32px;margin:4px auto 0;border-radius:50%;background:var(--line);font-size:14px}
.week .hit b{background:var(--acorn-soft)}
.week .now{color:var(--pri)}
.week .now b{outline:2px solid var(--pri);outline-offset:1px}
.hero{display:flex;gap:12px;align-items:center}
.hero .num{font-size:30px;font-weight:900;letter-spacing:-.03em;line-height:1}
.mascot{width:72px;height:72px;flex:none;display:flex;align-items:center;justify-content:center;position:relative}
.mascot .face{font-size:46px;line-height:1;display:block;filter:drop-shadow(0 4px 6px rgba(0,0,0,.12))}
.mascot .prop{position:absolute;right:-2px;bottom:2px;font-size:22px}
.mascot .sprite,.friend .sprite{width:100%;height:100%;background-repeat:no-repeat;position:relative;will-change:transform}
.mascot.idle .face{animation:bob 2.6s ease-in-out infinite}
.mascot.correct .face,.mascot.complete .face,.mascot.reward .face{animation:hop .7s cubic-bezier(.3,1.6,.5,1) 2}
.mascot.wrong .face{animation:tilt 1s ease-in-out 1}
.mascot.thinking .face,.mascot.reading .face{animation:tilt 2.4s ease-in-out infinite}
.mascot.hungry .prop{animation:bob 1.4s ease-in-out infinite}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes hop{0%,100%{transform:translateY(0) scale(1)}40%{transform:translateY(-14px) scale(1.06)}}
@keyframes tilt{0%,100%{transform:rotate(0)}30%{transform:rotate(-9deg)}70%{transform:rotate(7deg)}}
@keyframes pop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.08)}100%{transform:scale(1);opacity:1}}
@keyframes up{from{transform:translateY(14px);opacity:0}to{transform:none;opacity:1}}
@keyframes shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
.fade{animation:up .28s cubic-bezier(.2,.8,.2,1) both}
.list{background:var(--card);border-radius:var(--r);box-shadow:var(--shadow);overflow:hidden;margin:10px 0}
.item{display:flex;gap:12px;align-items:center;padding:14px 16px;width:100%;text-align:left;min-height:56px}
.item+.item{border-top:1px solid var(--line)}
.item:active{background:var(--pri-soft)}
.item .t{font-weight:700;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.item .s{font-size:12.5px;color:var(--ink2);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.empty{text-align:center;padding:36px 16px;color:var(--ink2)}
.empty .mascot{margin:0 auto 8px}
.field{width:100%;min-height:48px;border-radius:14px;border:1.5px solid var(--line);background:var(--card);padding:11px 14px;outline:none}
.field:focus{border-color:var(--pri)}
textarea.field{min-height:110px;resize:vertical;line-height:1.5}
label.lab{display:block;font-size:12.5px;font-weight:800;color:var(--ink2);margin:14px 2px 6px}
.check{width:26px;height:26px;border-radius:9px;border:2px solid var(--ink3);flex:none;display:inline-flex;align-items:center;justify-content:center;color:transparent;transition:all .15s}
.on>.check,.check.on{background:var(--pri);border-color:var(--pri);color:var(--pri-ink)}
.check svg{width:16px;height:16px;stroke-width:3}
.pair{background:var(--card);border-radius:16px;padding:14px;margin:8px 0;display:flex;gap:12px;align-items:flex-start;border:2px solid transparent;box-shadow:var(--shadow);width:100%;text-align:left}
.pair.on{border-color:var(--pri);background:var(--pri-soft)}
.pair .en{font-size:16.5px;margin-top:4px}
.pair.hide-en .en{display:none}
.group{border-left:3px solid var(--line);padding-left:10px;margin:14px 0}
.group.check-need{border-color:var(--warn)}

.ans-head{display:flex;align-items:center;gap:8px;margin:20px 2px 4px}
.tok{display:inline;padding:3px 1px;border-radius:6px;cursor:pointer;transition:background .12s}
.tok.w{padding:3px 2px}
.tok.sel{background:var(--pri);color:var(--pri-ink)}
.tok.has{box-shadow:inset 0 -3px 0 var(--pri-soft);}
mark{background:var(--pri-soft);color:inherit;border-radius:6px;padding:1px 3px;box-shadow:inset 0 -2px 0 var(--pri)}
.blank,input.slot{display:inline-block;min-width:74px;border-bottom:3px solid var(--pri);border-radius:8px 8px 0 0;background:var(--pri-soft);text-align:center;padding:0 8px;font-weight:700;color:var(--pri);vertical-align:baseline}
.blank.ok{background:var(--ok-soft);border-color:var(--ok);color:var(--ok)}
.blank.bad{background:var(--bad-soft);border-color:var(--bad);color:var(--bad)}
input:is(.blank,.slot){font-family:inherit;font-size:inherit;outline:none;border-top:0;border-left:0;border-right:0;width:8ch;max-width:100%;line-height:1.3;padding:2px 8px}
.quiz-top{display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top,0px) + 8px) 8px 6px}
.q-left{padding:0 16px 4px;text-align:right;font-size:12.5px;font-weight:700;color:var(--ink2)}
.quiz-top .bar{flex:1}
.opts{display:grid;gap:10px;margin-top:18px}
.opt{min-height:56px;border-radius:16px;border:2px solid var(--line);background:var(--card);font-weight:700;font-size:17px;padding:10px 16px;text-align:left;display:flex;gap:12px;align-items:center;font-family:ui-serif,Georgia,serif}
.opt .n{width:28px;height:28px;border-radius:50%;background:var(--line);display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-family:system-ui,sans-serif;flex:none;color:var(--ink2)}
.opt.on{border-color:var(--pri);background:var(--pri-soft)}
.opt.ok{border-color:var(--ok);background:var(--ok-soft)}
.opt.bad{border-color:var(--bad);background:var(--bad-soft);animation:shake .3s}
.opt.dim{opacity:.4}
.actionbar{position:sticky;bottom:0;margin:18px -16px -28px;padding:12px 16px calc(env(safe-area-inset-bottom,0px) + 14px);background:linear-gradient(to top,var(--bg) 78%,transparent);display:flex;gap:10px;z-index:5}
.actionbar .btn.pri{flex:1}
.fb{border-radius:16px;padding:14px 16px;margin-top:16px;animation:up .25s both;font-weight:600}
.fb.ok{background:var(--ok-soft);color:var(--ok)}
.fb.bad{background:var(--bad-soft);color:var(--bad)}
.fb.info{background:var(--warn-soft);color:var(--warn)}
.fb.try{background:var(--warn-soft);color:var(--ink)}
.fb-ic{font-weight:900}
.fb-sub{margin-top:4px;font-weight:600;opacity:.92}
.fb-next{margin-top:6px;font-size:13.5px;font-weight:700;opacity:.85}
.fb-cheer{margin-top:10px;padding:9px 12px;border-radius:12px;background:var(--pri-soft,rgba(124,92,214,.12));color:var(--text);font-size:15px;font-weight:800;line-height:1.35}
.fb .en{color:var(--ink);margin-top:6px;font-size:17px}
.fb .ko{margin-top:2px}
.hint{font-size:14px;color:var(--pri);font-weight:800;margin-top:12px;min-height:22px}
/* (L43) 단어별 칸: 문장 안의 빈칸 자리에 단어 수만큼 칸을 둔다. 힌트는 칸 아래에 그 단어의 것만 보인다(한 줄 힌트는 화면 읽기용으로만 남긴다) */
/* (2.4.3) 칸은 문장 속 빈칸 자리에 낱말처럼 흐른다(제 줄로 떼지 않는다): 좁으면 칸 단위로 자연스럽게 줄이 바뀐다. 힌트는 칸 바로 아래에 띄워 두고 그만큼 아래 줄을 민다 */
.slots{display:inline}
.slot-cell{display:inline-block;position:relative;vertical-align:middle;margin:3px 3px;max-width:100%;white-space:nowrap}
.slots.hinted .slot-cell{margin-bottom:22px}
.q-line .expr.has-slots{background:none;box-shadow:none;padding:0;border-radius:0}
.slot-in{display:inline;white-space:nowrap}
.slot-tail{padding:0 0 0 2px;font-weight:400;color:var(--ink);background:none;white-space:pre}
/* (2.4.2) 적는 동안 [제출] 아래에 숨 쉴 자리를 둔다(키보드가 올라와 화면이 낮을 때 단추가 바닥에 붙지 않게) */
.typing .actionbar.inline{scroll-margin-bottom:12px;margin-bottom:12px}
.q-line .expr.has-slots>.tw{background:var(--pri-soft);box-shadow:inset 0 -2px 0 var(--pri);border-radius:6px;padding:3px 2px}
.q-line .slots input.slot{min-width:0;min-height:44px;margin:0;vertical-align:middle;background:var(--pri-soft);border:1px solid rgba(120,90,220,.28);border-bottom:3px solid var(--pri);border-radius:10px;padding:4px 6px}
.q-line .slots input.slot:focus{background:var(--card);border-color:var(--pri);box-shadow:0 0 0 3px rgba(120,90,220,.18)}
.q-line .slots input.slot.bad{border-color:var(--bad);background:var(--bad-soft)}
.slots.multi input.slot{min-width:56px}
.slot-hint{position:absolute;left:0;right:0;top:100%;text-align:center;white-space:nowrap;font-size:13px;font-weight:800;color:var(--pri);letter-spacing:.08em;line-height:1.3;margin-top:2px;font-family:ui-monospace,Menlo,Consolas,monospace}
.hint.hint-line{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;min-height:0}
.q-count .q-part{font-weight:800;color:var(--pri)}
.q-part .narrow{display:none}
@media (max-width:350px){.q-part .wide{display:none}.q-part .narrow{display:inline}}
.q-count .count-pill{display:inline-block;background:var(--pri);color:#fff;border-radius:999px;padding:2px 10px;font-size:13px;font-weight:800}
.acorns{font-size:38px;letter-spacing:6px;margin:10px 0}
.acorns span{display:inline-block;animation:pop .45s both}
.overlay{position:fixed;inset:0;background:rgba(20,14,28,.45);z-index:50;display:flex;align-items:flex-end;justify-content:center;animation:fadein .18s both}
@keyframes fadein{from{opacity:0}to{opacity:1}}
.sheet{background:var(--bg);width:100%;max-width:560px;border-radius:24px 24px 0 0;padding:10px 18px calc(env(safe-area-inset-bottom,0px) + 18px);max-height:88%;overflow-y:auto;animation:up .25s cubic-bezier(.2,.8,.2,1) both}
.sheet .grip{width:40px;height:5px;border-radius:9px;background:var(--line);margin:4px auto 12px}
.sheet h3{margin:4px 0 8px;font-size:18px;font-weight:800}
.toast{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 62px);pointer-events:none;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:11px 18px;border-radius:999px;font-size:14px;font-weight:700;z-index:80;max-width:88%;text-align:center;animation:up .2s both;box-shadow:var(--shadow)}
.banner{border-radius:14px;padding:12px 14px;font-size:13.5px;font-weight:600;margin:10px 0}
.banner.warn{background:var(--warn-soft);color:var(--warn)}
.banner.info{background:var(--pri-soft);color:var(--pri)}
.banner.bad{background:var(--bad-soft);color:var(--bad)}
.kv{display:flex;justify-content:space-between;gap:12px;padding:9px 0;font-size:14px}
.kv+.kv{border-top:1px dashed var(--line)}
.kv b{font-weight:800;text-align:right}
.pre{white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;max-height:260px;overflow:auto;user-select:text}
.mascot.snacking>.sprite{visibility:hidden}
.snack{position:absolute;inset:0;pointer-events:none}
.snack i{position:absolute;inset:0;background-repeat:no-repeat;background-size:900% 100%}
/* 앞발 아래의 옅은 접촉 그림자(진한 선이 되지 않게 흐리고 옅게) */
.snack i[data-sheet="paws"]{filter:drop-shadow(.5px 2px 2.5px rgba(74,44,22,.2))}
.pantry-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}
.food{background:var(--card);border-radius:14px;padding:10px 4px 8px;box-shadow:var(--shadow);min-height:104px;display:flex;flex-direction:column;align-items:center;gap:2px;border:2px solid transparent;position:relative}
.food img{width:44px;height:44px;object-fit:contain}
.food b{font-size:13px;font-weight:800}
.food span{font-size:11.5px;color:var(--ink2);font-weight:700}
.food em{font-style:normal;font-size:11px;font-weight:800;color:var(--pri)}
.food.none{opacity:.55}
.food.none em{color:var(--ink2)}
.pouch-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:var(--card);border-radius:14px;padding:10px 12px;box-shadow:var(--shadow);margin-top:10px;font-size:13.5px;font-weight:700}
.pouch-row img{width:28px;height:28px;object-fit:contain}
.pouch-row .grow{flex:1;min-width:120px}
.walk-scene{position:relative;width:min(240px,70%);aspect-ratio:1;margin:6px auto 4px}
.walk-scene .mascot{position:absolute;inset:0;width:100%!important;height:100%!important}
.walk-actor{position:absolute;inset:3% 0 -3%;background-repeat:no-repeat;background-position:0 0}
.walk-tray{position:absolute;width:48%;left:-14%;bottom:-3%}
.walk-scene.sleep .walk-tray{left:auto;right:-10%;width:40%}
.walk-tray>img:first-child{display:block;width:100%}
.walk-food{position:absolute;width:45%;left:50%;bottom:51%;transform:translateX(-50%)}
.walk-solo{position:absolute;inset:0;width:100%;height:100%}
.walk-food.solo{width:24%;left:46%;bottom:28%;transform:none}
@media (prefers-reduced-motion:no-preference){
.walk-actor:not(.sniff){animation:walkframes 2s steps(9) infinite}
.walk-actor.sniff{animation:walksniff 3s steps(1) infinite}
.walk-tray.offer{animation:walkoffer 3s ease-in-out infinite}
@keyframes walkframes{to{background-position:112.5% 0}}
@keyframes walksniff{0%,62%,76%,100%{background-position:0 0}58%,72%{background-position:50% 0}88%{background-position:100% 0}}
@keyframes walkoffer{50%{transform:translateY(-4%)}}
}
.food.mine em{color:var(--ink2)}
.price-line{margin-top:8px;font-weight:900;font-size:15px}
.stage-gift{position:absolute;left:14%;bottom:14%;width:17%;min-width:44px;min-height:44px;padding:0;z-index:4;pointer-events:auto}
.stage-gift img{display:block;width:100%}
.stage-gift i{position:absolute;top:3%;right:4%;width:21px;height:21px;line-height:21px;border-radius:50%;background:#e64866;color:#fff;font-style:normal;font-weight:900;font-size:13px;text-align:center}
.arrive-art{position:relative;width:min(220px,62%);aspect-ratio:1;margin:8px auto}
.arrive-art .mascot{position:absolute;inset:0;width:100%!important;height:100%!important}
.arrive-box{position:absolute;width:42%;left:-6%;bottom:0}
@media (prefers-reduced-motion:no-preference){.stage-gift img,.arrive-box{animation:giftfloat 2.4s ease-in-out infinite}@keyframes giftfloat{45%{transform:translateY(-5px) rotate(-4deg)}60%{transform:rotate(3deg)}}}
.gift-box{display:flex;align-items:center;justify-content:center;gap:8px}
.gift-box img{width:40px;height:40px;object-fit:contain}
.letters .item.on{outline:2px solid var(--pri)}
.mem-list{display:flex;flex-direction:column;gap:8px;margin-top:10px}
.mem{display:flex;gap:10px;align-items:flex-start;background:var(--card);border-radius:14px;padding:10px 12px;box-shadow:var(--shadow)}
.mem img{width:44px;height:44px;object-fit:contain;flex:none}
.mem b{font-size:14px}
.mem p{margin:2px 0 0;font-size:13.5px;line-height:1.5;overflow-wrap:anywhere}
.gift-big{width:112px;height:112px;object-fit:contain;margin:8px auto;display:block}
.reply-text{margin:8px 0 14px;padding:10px 12px;background:var(--card);border-radius:12px;font-size:14px;line-height:1.6;text-align:left}
.mem[data-id^="bond-"] p,#reply[data-gift^="bond-"] .reply-text{white-space:pre-line;word-break:keep-all;overflow-wrap:anywhere;line-height:1.7}
#reply[data-gift^="bond-"] .reply-text{border:1px solid #b78c593d;border-top:3px solid #d5ab77;padding:14px 16px;background:linear-gradient(#efb85612,#efb85605),var(--card);color:var(--ink);font-size:15px}
#reply[data-gift^="bond-"] .reply-text::after{content:"잉수가";display:block;margin-top:10px;color:var(--pri);text-align:right;font-weight:700;font-size:14px}
@media(max-height:720px){#reply[data-gift^="bond-"] .gift-big{width:64px;height:64px;margin:4px auto}#reply[data-gift^="bond-"] .reply-text{line-height:1.55;padding:10px 12px}}
.vtiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center}
.vtiles.four{grid-template-columns:repeat(2,1fr)}
.vtile{background:var(--card);border-radius:14px;padding:12px 4px;box-shadow:var(--shadow);min-height:64px;border:2px solid transparent}
.vtile b{display:block;font-size:22px;font-weight:900}
.vtile span{font-size:11.5px;color:var(--ink2);font-weight:700}
.vtile.on{border-color:var(--pri)}
.vstats{margin-top:12px;background:var(--card);border-radius:14px;padding:4px 14px;box-shadow:var(--shadow)}
.vstats summary{min-height:44px;display:flex;align-items:center;gap:4px;font-size:13.5px;font-weight:800;color:var(--ink2);cursor:pointer;list-style:none}
.vstats summary::-webkit-details-marker{display:none}
.vstats summary::after{content:'▾';margin-left:auto}
.vstats[open] summary::after{content:'▴'}
.vrow .grow{min-width:0}
.vsrc{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85;font-size:12px}
.linkbtn{color:var(--pri);font-weight:800;font-size:13px;min-height:32px;padding:4px 2px;text-decoration:underline;text-underline-offset:3px}
.stat3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center}
.stat3 div{background:var(--card);border-radius:14px;padding:12px 4px;box-shadow:var(--shadow)}
.stat3 b{display:block;font-size:22px;font-weight:900}
.stat3 span{font-size:11.5px;color:var(--ink2);font-weight:700}
.spin{width:22px;height:22px;border-radius:50%;border:3px solid var(--pri-soft);border-top-color:var(--pri);animation:rot .8s linear infinite;display:inline-block}
@keyframes rot{to{transform:rotate(360deg)}}
.center{text-align:center}
.sel-user{user-select:text;-webkit-user-select:text}
details.fold>summary{list-style:none;cursor:pointer;font-weight:800;color:var(--pri);font-size:13.5px;padding:8px 0}
details.fold>summary::-webkit-details-marker{display:none}
@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms !important;transition-duration:.01ms !important}}
@media (min-width:720px){main{padding-left:22px;padding-right:22px}}
`;
export const CSS2 = `
.typing .actionbar{position:static;margin:14px 0 0;padding:0;background:none}
main{display:flex;flex-direction:column}
main>*{flex:none}
main>.actionbar{margin-top:auto;padding-top:22px}
.center .mascot{margin-left:auto;margin-right:auto}
.sheet .mascot{margin:0 auto}
.actionbar{pointer-events:none}
.tagline{margin-top:8px}
/* 문제 풀이(v0.4) */
/* 학습 표현 전체는 보라색 덩어리로, 실제로 입력할 빈칸은 그 안에서 따로 보이게 */
.q-line .expr{background:var(--pri-soft);border-radius:9px;padding:3px 5px;box-shadow:inset 0 -2px 0 var(--pri);-webkit-box-decoration-break:clone;box-decoration-break:clone}
.q-line .expr input:is(.blank,.slot){background:var(--card);margin:0 2px}
.q-line .expr.done .blank{background:none;border:0;padding:0;margin:0;min-width:0;color:inherit;font-weight:800}
.q-line .expr.done{font-weight:700}
.ko-toggle{display:block;margin-top:10px;padding-top:8px;border-top:1px dashed var(--line);width:100%;text-align:left;color:var(--pri);font-weight:800;font-size:13px;min-height:36px}
.q-line+.tiny+.ko-toggle{margin-top:2px}
#q-ko{margin-top:4px}
.explain{margin-top:10px;display:grid;gap:8px}
.explain .tiny,.fb .ex>.tiny:first-child{display:block;font-weight:800;opacity:.75;margin-bottom:1px}
.explain .ex-term{font-size:18px;font-weight:800;color:var(--ink)}
.explain .ex-mean{font-size:16px;font-weight:800;color:var(--ink)}
.explain .ex-body .ko{color:var(--ink2);font-weight:500}
.blank.shown{background:var(--line);border-color:var(--ink3);color:var(--ink)}
input:is(.blank,.slot).bad{border-color:var(--bad);background:var(--bad-soft);color:var(--ink)}
input:is(.blank,.slot){display:inline-block;max-width:100%;vertical-align:baseline}
.q-line{overflow-wrap:anywhere}
.fb .ex{margin-top:10px;padding-top:8px;border-top:1px dashed currentColor}
.fb .ex .en{color:var(--ink)}
/* 한글 줄바꿈: 낱말 중간에서 끊지 않고, 짧은 안내문은 줄 길이를 고르게 */
html,body{word-break:keep-all;overflow-wrap:break-word}
h1,h2,h3,.bal,.empty p,.sheet h3,.fb,.banner,.toast{text-wrap:balance}
p,.muted,.tiny,.ko,.item .t{text-wrap:pretty}
.en,.opt,input:is(.blank,.slot),.pre{word-break:normal;overflow-wrap:anywhere}
.item .s{word-break:break-all}
.acorn-count{display:inline-flex;align-items:center;gap:4px;height:38px;padding:0 12px;border-radius:999px;background:var(--acorn-soft);color:var(--acorn);font-weight:900;font-size:14.5px;flex:none}
/* 잉수의 서재: 배너(.study)가 배경 비율의 무대(.stage)를 잘라 보여준다 */
/* 서재 그림은 자르지 않고 통째로 보여준다. 화면이 넓으면 높이가 지나치게 커지지 않도록 폭을 줄여 가운데 둔다. */
.study{position:relative;overflow:hidden;border-radius:22px;aspect-ratio:var(--study-aspect,1.5);width:min(100%,calc(38vh * var(--study-aspect,1.5)));box-shadow:0 6px 16px rgba(81,46,19,.12);margin:4px auto 12px;background:#8a5a2b}
.study .stage{position:absolute;inset:0;isolation:isolate}
.study .stage .bg{position:absolute;inset:0;background-size:100% 100%;background-repeat:no-repeat;transform:translateZ(0)}
.study .stage .mascot{position:absolute;height:auto;aspect-ratio:1;filter:drop-shadow(0 3px 3px rgba(79,34,12,.25))}
.study .stage .floor{position:absolute;background:rgba(69,24,55,.42);border-radius:50%;filter:blur(5px)}
.study.plain{aspect-ratio:auto;background:none;box-shadow:none;display:flex;justify-content:center;padding:6px 0}
.study .stage .friend{position:absolute;aspect-ratio:1;filter:drop-shadow(0 3px 2px rgba(69,24,55,.4))}
.mascot .crown{position:absolute;line-height:0;transform-origin:50% 90%;pointer-events:none}
.mascot .crown svg{width:100%;height:auto;display:block}
/*
 * 이펙트: 장식은 터치를 가로채지 않는다. 디자인과 입자 수는 시안 그대로다.
 * 시안과 다른 점은 하나: 반짝반짝의 보케(.orb)에서 mix-blend-mode:screen 을 뺐다.
 * 안드로이드에서 이 블렌드가 걸린 입자가 움직일 때 서재와 캐릭터가 통째로 깜빡였기 때문이다.
 * 이펙트 레이어는 따로 격리해(isolation) 배경·캐릭터와 섞이지 않게 한다.
 */
.fx{position:absolute;inset:0;pointer-events:none;overflow:hidden;isolation:isolate}
.fx em{position:absolute;aspect-ratio:1;animation:fx-pulse var(--s,3s) infinite ease-in-out}
.fx .orb{background:radial-gradient(circle at 46% 40%,rgba(255,253,234,.6),rgba(255,201,102,.53) 47%,rgba(255,233,173,.73) 58%,transparent 70%);filter:blur(1.6px)}
.fx .glint{background:radial-gradient(circle,#fff,#fffadf 27%,#ffe39a 65%,transparent);clip-path:polygon(50% 0,58% 36%,65% 43%,100% 50%,65% 57%,58% 64%,50% 100%,42% 64%,35% 57%,0 50%,35% 43%,42% 36%)}
.fx .love{animation-name:fx-rise;filter:drop-shadow(0 0 4px #ff8ec9)}
.fx .love svg{width:100%;height:auto;display:block}
.fx .petal{background:#ffcae0;border-radius:90% 10% 70% 30%;animation:fx-fall 6s linear infinite}
.fx .light{aspect-ratio:auto;border-radius:100%;background:#fffede;box-shadow:0 0 3px 1px #fffbc1,0 0 9px 4px rgba(255,244,137,.72),0 0 17px 6px rgba(207,255,123,.47);animation:fx-drift var(--t,4s) ease-in-out infinite alternate}
@keyframes fx-fall{from{transform:translate(8px,-330px) rotate(40deg)}to{transform:translate(-26px,390px) rotate(410deg)}}
@keyframes fx-rise{0%,100%{opacity:0}40%,65%{opacity:var(--alpha)}0%{transform:translate(-3px,30px) scale(.45)}50%{transform:translate(7px,-8px)}100%{transform:translate(-3px,-65px) scale(1.1) rotate(10deg)}}
@keyframes fx-pulse{0%,100%{opacity:.04;transform:scale(.38)}42%,56%{opacity:var(--alpha,1);transform:scale(1.14)}}
@keyframes fx-drift{0%{opacity:.18;transform:translate(-8px,7px)}34%{opacity:1;transform:translate(12px,-7px)}60%{opacity:.45;transform:translate(5px,-25px)}86%{opacity:.95;transform:translate(-13px,-23px)}100%{opacity:.15;transform:translate(-9px,-38px)}}
@media (prefers-reduced-motion:reduce){.fx:not(.still){display:none}.fx.still em{animation:none !important}}
.fx em.snow{position:absolute;aspect-ratio:1;border-radius:50%;background:rgba(255,255,255,.9);box-shadow:0 0 3px rgba(255,255,255,.7);animation:snowfall var(--t,10s) linear infinite;will-change:transform}
@keyframes snowfall{0%{transform:translate3d(0,-40px,0);opacity:0}12%{opacity:.9}88%{opacity:.9}100%{transform:translate3d(var(--dx,8px),130px,0);opacity:0}}
.shop-item>.thumb.snowy{color:#fff;background:linear-gradient(160deg,#6fa3d8,#9cc6ee);border-radius:50%;font-size:26px}
/* 서재의 '꾸미기' 버튼 */
/* (이전 꾸미기 버튼: 0.7.0 에서 상단 상점 버튼으로 옮김) */
.study .deco{position:absolute;right:10px;bottom:10px;min-height:40px;padding:0 14px;border-radius:999px;background:rgba(255,253,250,.92);color:#5b3aa8;font-weight:800;font-size:13.5px;display:inline-flex;align-items:center;gap:5px;box-shadow:0 2px 8px rgba(60,30,10,.25);z-index:3}
.study .deco:active{transform:scale(.96)}
/* 상점 */
.shop-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}
/* 카드는 세 줄 고정: 그림 61px · 이름 · 가격/보유 20px. 가격과 보유 표시가 섞여도 줄이 맞는다. */
.shop-item{background:var(--card);border:2px solid transparent;border-radius:16px;padding:9px 2px;font-size:13px;font-weight:700;position:relative;display:grid;grid-template-rows:61px auto 20px;justify-items:center;align-items:center;gap:4px;min-width:0;word-break:keep-all;box-shadow:var(--shadow)}
.shop-item.on{background:var(--pri-soft);border-color:var(--pri)}
.shop-item.on::after{content:'✓';position:absolute;right:7px;top:4px;color:var(--pri);font-weight:900}
.shop-item .name{overflow-wrap:anywhere;line-height:1.25;text-align:center}
/* 상품 그림(.thumb)과 가격 아이콘(.cost .acorn-ic)은 규칙을 따로 둔다. */
.shop-item>.thumb{display:grid;place-items:center;width:56px;height:56px;font-size:27px;background-repeat:no-repeat;line-height:1}
.shop-item>.thumb.pal{background-position:0 0}
.shop-item>.thumb.room{width:88%;height:61px;background-size:cover;background-position:center;border-radius:9px}
.shop-item>.thumb.prop{width:88%;height:61px;background-size:contain;background-position:center}
.shop-item>.thumb.heart{color:#f381a2}
.shop-item>.thumb.night{background:radial-gradient(circle at 40% 38%,#fff 1%,#fff382 3%,transparent 17%),radial-gradient(circle at 68% 63%,white 1%,#ffeb77 3%,transparent 15%),radial-gradient(circle at 27% 74%,white 1%,#ffd776 2%,transparent 11%),linear-gradient(135deg,#172441,#547360);border-radius:50%}
.shop-item>.thumb svg{width:44px;height:auto}
.cost{display:inline-flex;align-items:center;justify-content:center;gap:3px;height:20px;line-height:20px;font-size:13px;font-weight:800;color:var(--acorn);font-variant-numeric:tabular-nums}
.cost .acorn-ic{width:15px;height:16px;flex:0 0 15px}
.cost.own{color:var(--ink3)}
.cost.free{color:var(--ok);font-size:12px;white-space:nowrap}
.cost.use{color:var(--pri)}
.kv .cost{font-size:14px}
/* 도토리 그림: 쓰이는 자리마다 크기만 다르다 */
.acorn-ic{display:inline-block;object-fit:contain;vertical-align:middle;user-select:none;-webkit-user-drag:none}
.acorn-ic.emoji{width:auto;height:auto}
.acorn-count .acorn-ic{width:19px;height:22px}
.acorn-ic.lg{width:20px;height:24px;vertical-align:-5px}
.acorns .acorn-ic{width:38px;height:46px}
.week b .acorn-ic{width:20px;height:23px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
/* 상단 상점 버튼 */
.shop-btn{display:inline-flex;align-items:center;gap:4px;height:38px;padding:0 13px 0 6px;border-radius:999px;background:var(--pri);color:var(--pri-ink);font-weight:800;font-size:13.5px;box-shadow:0 3px 0 var(--pri-d);flex:none}
.shop-btn:active{transform:translateY(2px);box-shadow:0 1px 0 var(--pri-d)}
.shop-btn .shop-ic{width:30px;height:30px;object-fit:contain}
/* 상점 탭 다섯 개가 360px 에서도 한 줄에 들어가게 */
.seg.shop-tabs{gap:6px;overflow-x:auto;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch;padding-right:18px}
.seg.shop-tabs.more-r{mask-image:linear-gradient(90deg,#000 calc(100% - 26px),transparent);-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 26px),transparent)}
.seg.shop-tabs.more-l{mask-image:linear-gradient(270deg,#000 calc(100% - 26px),transparent);-webkit-mask-image:linear-gradient(270deg,#000 calc(100% - 26px),transparent)}
.seg.shop-tabs.more-l.more-r{mask-image:linear-gradient(90deg,transparent,#000 26px,#000 calc(100% - 26px),transparent);-webkit-mask-image:linear-gradient(90deg,transparent,#000 26px,#000 calc(100% - 26px),transparent)}
.seg.shop-tabs button{padding:0 12px;font-size:13px;flex:0 0 auto;scroll-snap-align:start}
.shop-tools{margin-top:8px;gap:6px}
.shop-tools .chip{height:32px;font-size:12.5px}
.shop-item.lock>.thumb{opacity:.72}
.cost.how{font-size:11px;white-space:nowrap;letter-spacing:-.02em}
@media (max-width:350px){.seg.shop-tabs button{padding:0 10px;font-size:12.5px}}
/* 돌봄(v0.6): 얼룩·먼지·욕조·말풍선. 움직이는 것은 거품뿐이고 블렌드 모드와 점멸은 없다 */
.study .stage .dust{position:absolute;width:26%;height:5%;transform:translateX(-50%);pointer-events:none}
.study .stage .dust b{position:absolute;bottom:0;border-radius:50%;background:radial-gradient(circle,rgba(120,108,98,.75),rgba(120,108,98,.25) 60%,transparent 74%);width:12%;aspect-ratio:1.5}
.study .stage .dust b:nth-child(1){left:0}.study .stage .dust b:nth-child(2){left:44%;width:9%}.study .stage .dust b:nth-child(3){right:0;width:14%}
.mascot .sprite.still{will-change:auto}
.study .stage .friend.posing .sprite{width:100%;height:100%;background-repeat:no-repeat}
.study{user-select:none;-webkit-user-select:none}
.study .stage .tub-hit{position:absolute;width:40%;height:46%;min-height:44px;transform:translateX(-50%);touch-action:none;cursor:grab;pointer-events:auto}
.study .stage .suds-row{position:absolute;width:30%;height:9%;transform:translateX(-50%);pointer-events:none}
.study .stage .suds-row .suds{position:absolute;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff,rgba(255,255,255,.82) 55%,rgba(214,232,255,.7));box-shadow:0 0 0 1px rgba(180,205,235,.5);animation:suds 2.4s ease-in-out infinite alternate}
.study .stage .suds-row .suds:nth-child(even){animation-delay:-1.2s}
/* 고슴도치 친구가 건넨 도토리: 방석 오른쪽 가장자리. 처음에만 친구 쪽에서 굴러온다(동작 줄이기에서는 바로 놓인다) */
.study .stage .gift{position:absolute;width:44px;height:44px;transform:translateX(-50%);display:grid;place-items:center;pointer-events:auto;background:none}
.study .stage .gift .acorn-ic{width:22px;height:26px;filter:drop-shadow(0 2px 2px rgba(60,30,20,.35))}
@media (prefers-reduced-motion:no-preference){.study .stage .gift.roll{animation:giftroll 1.1s cubic-bezier(.3,.8,.4,1) var(--delay,0ms) both}.study .stage .gift.roll .acorn-ic{animation:giftspin 1.1s linear var(--delay,0ms) both}}
@keyframes giftroll{from{transform:translateX(calc(-50% + var(--from,20) * 3px));opacity:0}25%{opacity:1}to{transform:translateX(-50%)}}
@keyframes giftspin{from{transform:rotate(300deg)}to{transform:rotate(0)}}
@keyframes suds{to{transform:translateY(-12%)}}
.care-say{position:absolute;top:5%;transform:translateX(-50%);max-width:72%;padding:7px 12px;border-radius:14px;background:rgba(255,250,243,.96);color:#3a2b4a;font-weight:800;font-size:13.5px;line-height:1.35;text-align:center;box-shadow:0 3px 10px rgba(0,0,0,.18);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;pointer-events:none}
.care-panel{margin:-4px 0 12px;padding:12px}
.care-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}
.care-grid .btn{min-height:48px}
.study-wrap{position:relative}
.study-wrap:not(.room){cursor:pointer}
.bond-chip{max-width:98%;overflow:hidden;text-overflow:ellipsis;position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:3;white-space:nowrap;background:#fffaf2;color:#964053;border-radius:22px;padding:5px 11px;font-size:12px;font-weight:800;box-shadow:0 2px 4px rgba(66,33,10,.2);pointer-events:none}
.bond-chip span{color:#e95176;letter-spacing:1px;margin-right:4px}
.bond-chip.low{top:auto;bottom:-14px;padding:7px 14px;font-size:13px}
.care-hint{display:flex;align-items:center;gap:6px;width:100%;min-height:44px;margin-top:4px;padding:0 10px;background:none;border:0;color:inherit;font:inherit;font-size:13px;font-weight:700;text-align:left;cursor:pointer}
.care-hint img{width:23px;height:25px;object-fit:contain;flex:none}
.care-hint em{font-style:normal;margin-left:auto;color:#87522d;font-size:12px;white-space:nowrap}
.care-room .study-wrap.room{margin-bottom:26px}
/* 세로가 짧은 화면: 카드 사이부터 줄여 '오늘의 목표'까지 보이게 한다 */
@media (max-height:620px){.care-hint{min-height:40px;margin-top:0;font-size:12.5px}main>.card.streak{margin-top:4px;padding-top:10px;padding-bottom:10px}}
.care-stats{display:grid;grid-template-columns:1fr 1fr;gap:14px 18px;padding:16px}
.care-row{display:block;width:100%;min-height:44px;padding:0;background:none;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer}
.care-line{display:flex;align-items:baseline;justify-content:space-between;gap:6px;margin-bottom:7px}
.care-name{font-size:14.5px;font-weight:800}
.care-word{font-size:12px;color:var(--ink2);font-weight:600;white-space:nowrap}
.care-bar{display:flex;gap:3px}
.care-bar i{flex:1;height:9px;border-radius:5px;background:var(--line);overflow:hidden;display:block}
.care-bar b{display:block;height:100%;border-radius:5px;background:var(--pri)}
.care-row[data-meter=full] .care-bar b{background:#f98b35}
.care-row[data-meter=clean] .care-bar b{background:#52b8df}
.care-row[data-meter=fun] .care-bar b{background:#f27494}
.care-row[data-meter=energy] .care-bar b{background:#a587ed}
.care-delta{color:var(--ok)}
.care-q{margin:18px 2px 10px;font-size:17px}
.care-acts{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.care-act{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;aspect-ratio:.86;min-height:88px;padding:8px 2px 10px;border:0;border-radius:20px;color:#412f30;font:inherit;font-size:13px;font-weight:800;cursor:pointer;box-shadow:inset 0 -3px rgba(90,50,20,.1)}
.care-act img{width:62%;aspect-ratio:1;object-fit:contain}
.care-act span{white-space:nowrap}
.care-act.full{background:#ffe2b8}.care-act.clean{background:#d3f1fc}.care-act.fun{background:#ffdae3}.care-act.energy{background:#e6dcff}
.care-act:active{transform:translateY(1px)}
@media (max-width:340px){.care-stats{gap:12px 12px;padding:14px 12px}.care-act{font-size:12px}}
/* 덕질 수첩 */
.ach{display:flex;align-items:center;gap:10px;padding:13px 14px;border-bottom:1px solid var(--line)}
.ach:last-child{border-bottom:0}
/* 업적 배지. 상점 버튼의 작은 알림(.shop-btn .badge)과 이름이 겹치지 않게 따로 둔다 */
.ach-badge{width:44px;height:44px;flex:none;object-fit:contain}
.ach-badge.locked{opacity:.7}
.ach-badge.big{width:56px;height:56px}
.card-stage{position:sticky;top:0;z-index:3;margin:0 auto 8px;max-width:250px;border-radius:18px;overflow:hidden;box-shadow:0 6px 22px rgba(60,40,90,.14);background:#fff}
.card-stage.tall{max-width:210px}
.card-stage canvas{display:block;width:100%;height:auto}
.card-opt{margin-top:14px}
.card-opt-label{margin-bottom:6px;font-weight:700}
.card-opt .seg{flex-wrap:wrap}
.card-stat{display:flex;align-items:center;gap:10px;padding:8px 0;min-height:44px}
.card-check{width:28px;height:28px;border-radius:9px;border:1.5px solid var(--line);background:var(--card);color:var(--pri-ink);font-weight:900;flex:none;cursor:pointer}
.card-stat.on .card-check{background:var(--pri);border-color:var(--pri)}
.card-check[disabled]{opacity:.45}
.card-select{width:100%;min-height:44px;border-radius:12px;border:1.5px solid var(--line);background:var(--card);color:inherit;font:inherit;padding:0 12px}
.card-toggle{gap:8px;margin-top:8px;align-items:center;min-height:36px}
.memento .ach-badge{width:32px;height:32px}
.ach .t{font-weight:800;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ach .s{font-size:13px;color:var(--ink2);margin-top:2px}
.ach:not(.got) .t{color:var(--ink2)}
.ach.got{background:var(--acorn-soft)}
.ach-list{margin-top:12px;overflow:hidden}
.week b{position:relative}
.week b .acorn-ic.pale{opacity:.32;filter:grayscale(.5)}
.week .crown-mini{position:absolute;left:50%;top:-9px;transform:translateX(-50%);font-size:11px;line-height:1}
.spot{display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding-top:10px;margin-top:10px;border-top:1px dashed var(--line);min-height:44px}
.spot .bar{flex:1}
/* 계절 초대장과 상점 배지 */
.card.invite{background:linear-gradient(135deg,var(--acorn-soft),var(--pri-soft));box-shadow:none;border:1.5px dashed var(--line);margin-bottom:12px}
.shop-btn{position:relative}
.cta-guide{margin:0 2px 8px;font-size:12.5px;font-weight:700;color:var(--ink2);text-align:center;line-height:1.4;pointer-events:auto}
.shop-btn .badge{position:absolute;right:-4px;top:-6px;font-style:normal;font-size:10.5px;font-weight:900;line-height:1;padding:3px 6px;border-radius:999px;background:#e5484d;color:#fff;box-shadow:0 1px 3px rgba(0,0,0,.2)}
.memento .kv{align-items:center}
/* 책상 위 소품 */
.study .stage .prop,.study .stage .lamp{position:absolute;background-size:contain;background-repeat:no-repeat;background-position:center bottom;filter:drop-shadow(0 3px 2px rgba(78,30,18,.27))}
/* 조명의 후광: 움직이지 않는 그라디언트 한 장. 블렌드 모드와 깜빡임은 쓰지 않는다 */
.study .stage .halo{position:absolute;background:radial-gradient(ellipse,rgba(255,214,129,.53),transparent 68%);pointer-events:none}
/* 도토리 도장 */

@media (prefers-reduced-motion:no-preference){.week .stamp b .acorn-ic{animation:stamp .42s cubic-bezier(.2,.9,.3,1.2) both}}
@keyframes stamp{0%{transform:scale(1.9) rotate(-20deg);opacity:.1}60%{transform:scale(.82) rotate(3deg);opacity:1}100%{transform:scale(1) rotate(0)}}
/* 좁은 화면: 채팅으로 버튼은 아이콘만(접근성 이름은 그대로) */
@media (max-width:430px){.pill.chat{padding:0;width:40px;justify-content:center}.pill.chat .lbl{display:none}.top{gap:6px}}
@media (max-width:350px){.shop-grid{gap:6px}.shop-item{font-size:12px;padding:8px 1px}.shop-btn{padding:0 10px 0 5px;font-size:12.5px}.shop-btn .shop-ic{width:26px;height:26px}.acorn-count{gap:3px}}
.streak .num{font-size:22px;font-weight:900;letter-spacing:-.03em;line-height:1.1}
.streak .said{font-size:13.5px;font-weight:700;color:var(--acorn);background:var(--acorn-soft);border-radius:999px;padding:6px 12px;max-width:62%;text-align:center}
.streak .week{margin-top:4px}
.streak .week b{width:26px;height:26px;font-size:12px;margin-top:2px}
.streak .goal{margin-top:10px;padding-top:10px;border-top:1px dashed var(--line);font-size:14.5px}
.streak .lvrow{margin-top:4px;min-height:38px}
.card.streak{padding:10px 16px;margin-top:0}
.streak .goal{margin-top:8px;padding-top:8px}
.actionbar.home{flex-direction:column;gap:8px}
.actionbar.home .row{gap:8px;width:100%}
.actionbar.home .row>*{flex:1;min-width:0}
.actionbar.home .grow2{flex:1.5;display:flex}
.actionbar.home .grow2>.btn{flex:1;min-height:48px;font-size:15.5px;border-radius:15px}
.actionbar.home .row .btn{padding:0 8px}
.actionbar.home>.btn{max-width:none}
.lvrow{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:10px;min-height:40px;width:100%;text-align:left}

.tagline .chip{white-space:normal;height:auto;min-height:24px;padding:3px 9px;text-align:left}
.mg-body>.ko{margin:6px 0}
.sbs .pair .cols.two{display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start}
.sbs .pair .cols.two .en{margin-top:0}
.sbs .mg-body{display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start}
.sbs .mg-body>.ko{margin:14px 0 0 14px}
.sbs .mg-body .pair{margin-top:0}
/* 넓은 화면: 접이식 펼친 화면, 태블릿, PC */
@media (min-width:720px){
  #app{max-width:720px}
  #app.wide{max-width:1120px}
  main{padding-left:28px;padding-right:28px}
  .top{padding-left:24px;padding-right:24px}
  .actionbar.foot{padding-left:28px;padding-right:28px}
  .actionbar.foot .btn{max-width:520px;margin:0 auto}
  .sheet{border-radius:24px;margin-bottom:5vh;max-height:84%}
  .overlay{align-items:center}
  .tabs{justify-content:center;gap:24px}
  .tabs button{flex:0 1 150px}
}
/* 아주 좁은 화면: 접이식 커버 화면 */
@media (max-width:350px){
  main{padding-left:12px;padding-right:12px}
  .top{padding-left:8px;padding-right:8px}
  .top h1{font-size:16px}
  .pill{padding:0 10px;font-size:12.5px;height:40px}
  .acorn-count{padding:0 9px;font-size:13px}
  .card{padding:13px}
  .en{font-size:17px}
  .btn{padding:0 12px;font-size:14.5px}
  .btn.big{min-height:52px;font-size:15.5px}
  .week b{width:26px;height:26px;font-size:12px}
  .hero .num{font-size:26px}
  .opt{font-size:15.5px;padding:8px 12px}
  .tabs button{font-size:10px}
  .tabs .ico{padding:2px 8px}
  .pair{padding:11px;gap:9px}
  .actionbar.foot{padding-left:12px;padding-right:12px}
  .stat3 b{font-size:18px}
  input:is(.blank,.slot){max-width:60vw}
}
.actionbar.foot{position:static;flex:none;margin:0;padding:10px 16px calc(env(safe-area-inset-bottom,0px) + 14px);background:var(--bg);box-shadow:0 -10px 14px -6px var(--bg);z-index:5}
.actionbar>*{pointer-events:auto}
details.fold>summary{min-height:44px;display:flex;align-items:center}
details.fold>summary::after{content:'▾';margin-left:6px}
details.fold[open]>summary::after{content:'▴'}

.finish-list .item{min-height:48px;padding:10px 16px}

/* ───── 읽기 쉬움 · 누르기 쉬움 보정(D8 점검 · UI 바이블 1.0, 1.28.0) ───── */
/* 읽어야 하는 작은 글자는 진한 회색으로(밝은 바탕 대비 약 5:1). 꼬리표·탭 글자는 12px 이상 */
.tiny{color:var(--ink2)}
.tabs button{color:var(--ink2);font-size:12px}
.chip{font-size:12px;height:26px}
.food span,.vtile span{font-size:12px}
.food em{font-size:12px}
.food.none{opacity:.72}
.fb-next{opacity:1}
.bond-chip .hearts,.bond-chip span:first-child{color:#B4365A}
.care-hint em{color:var(--acorn)}
@media (max-height:620px){.care-hint{min-height:44px}}
.ach.just-got{outline:2px solid var(--pri);outline-offset:2px;border-radius:14px}
@media (prefers-reduced-motion:no-preference){.ach.just-got{animation:justgot 1.4s ease-out 1}@keyframes justgot{0%,40%{background:var(--pri-soft)}100%{background:transparent}}}
/* 자랑 카드로 가는 한 줄(오늘의 진도 아래 · 학습 마무리). 보조 동작이라 연한 바탕을 쓴다 */
.card-entry{display:flex;align-items:center;gap:8px;width:100%;min-height:68px;padding:10px;margin-top:12px;border-radius:16px;background:var(--pri-soft);text-align:left}
.card-entry b{display:block;font-size:15px;font-weight:800;color:var(--pri)}
.card-entry-sub{display:block;font-size:13px;color:#564C69;margin-top:2px}
[data-theme=dark] .card-entry-sub{color:#F2EDF8}
.card-entry-art{flex:none;width:46px;height:46px;border-radius:10px;background:#fffaf2;border:2px solid #f3d9c9;box-shadow:0 1px 2px rgba(66,33,10,.15);overflow:hidden;display:block}
.card-entry-art img{width:100%;height:100%;object-fit:cover;display:block}
.card-entry-go{flex:none;font-size:20px;color:var(--pri);padding:0 4px}
@media (max-width:330px){.card-entry-go{display:none}}
/* 글꼴: 한국어와 영어 모두 고딕으로 통일한다(영어 세리프를 쓰던 것을 바꿈) */
.en,.en input,.q-line,.ex-term{font-family:inherit;letter-spacing:0}
/* 풀이 화면(학습 UX 2.0 ①): 뜻은 제목으로, 단어 수는 다음 줄 */
.q-mean{margin:0;font-size:23px;line-height:1.35;font-weight:800;word-break:keep-all;overflow-wrap:anywhere}
.q-count{margin-top:2px;font-size:14px;color:var(--ink2);font-weight:600}
/* 키보드가 올라와 화면이 낮을 때: 뜻과 제출 버튼이 함께 보이도록 제목을 줄이고 단어 수 줄은 한 줄로 붙인다 */
.typing .q-mean{font-size:18px;line-height:1.3}
.typing .q-count{font-size:12.5px;margin-top:0}
@media (max-height:520px){.typing #q-slot-help,.typing .q-taptip{display:none}.typing .q-clue{margin-top:0!important}.typing .q-line .slots input.slot{min-height:38px}.typing .q-mean{font-size:17px}.typing .q-line{line-height:1.45}.typing input:is(.blank,.slot){min-height:38px;padding-top:4px;padding-bottom:4px}}
/* 하루 학습량: 새 표현 · 복습 몫 */
.goal-split{margin-top:6px;font-size:13px;font-weight:700;color:var(--ink2)}
.goal-backlog{margin-top:4px;font-size:12.5px;color:var(--ink2)}
.plan-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px}
.plan-row .btn{min-width:44px;min-height:44px}
.plan-sum{margin-top:10px;font-weight:800}
.q-extra{font-weight:800;font-size:12px;white-space:nowrap}
/* 오답 비교 줄 */
.q-diff{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:6px;font-size:17px;font-weight:800;font-family:inherit}
.q-diff .d-miss{display:inline-flex;align-items:center;justify-content:center;min-width:34px;height:30px;border:2px dashed currentColor;border-radius:8px;font-weight:900}
.q-diff .d-extra{background:#FFD3BF;color:#7A2E12;border-radius:6px;padding:0 5px;text-decoration-thickness:2px}
[data-theme=dark] .q-diff .d-extra{background:#5A2E1E;color:#FFD3BF}
.q-diff .d-spell{text-decoration:underline wavy;text-underline-offset:4px}
.q-diff .d-swap{font-weight:900}
.tr-fail{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;padding-top:8px;border-top:1px dashed var(--line);font-size:13px;color:var(--ink2);font-weight:700}
.tr-fail span{flex:1;min-width:150px}
.fb .explain{margin-top:10px}
/* 누르는 곳은 44px 이상 */
.btn.sm,.seg button,.pill,.shop-btn,.acorn-count{min-height:44px}
.pill,.shop-btn,.acorn-count{height:44px}
.pill.chat{min-width:44px;justify-content:center}
.linkbtn{min-height:44px;min-width:44px;display:inline-flex;align-items:center;justify-content:center}
.ko-toggle{min-height:44px}
input:is(.blank,.slot){min-height:44px;padding-top:8px;padding-bottom:8px}
.btn.sm{min-width:44px}
.lvrow,.streak .lvrow{min-height:44px}
.shop-btn .badge{font-size:12px;background:#C8323A}
/* 결과 화면: 보조 동작은 본문에, 아래에는 '다음 문제' 하나만 크게 */
.fb-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
/* 색 바탕 위에서도 버튼으로 보이게: 흰 바탕 + 또렷한 테두리 + 아래 그림자 */
.fb-acts .btn{background:var(--card);color:var(--ink);border:1.5px solid rgba(43,36,51,.22);box-shadow:0 2px 0 rgba(43,36,51,.14)}
[data-theme=dark] .fb-acts .btn{border-color:rgba(242,237,248,.28);box-shadow:0 2px 0 rgba(0,0,0,.35)}
.fb-acts .btn[aria-pressed=true]{background:var(--pri);color:var(--pri-ink);border-color:transparent}
.actionbar.result{flex-direction:column;align-items:stretch;gap:6px}
.actionbar.result #q-retry{align-self:center}
.actionbar.result #q-next{width:100%;min-height:56px}
/* 좁은 화면: 돌봄 네 칸을 그대로 두고 칸 너비만 줄인다 */
@media (max-width:350px){.care-acts{grid-template-columns:repeat(4,minmax(0,1fr))}.care-act{min-width:0;width:100%;aspect-ratio:auto}}

/* 딸기 화면 색: 연분홍 큰 버튼과 딸기 스티커(오늘 화면의 주 버튼에만) */
[data-palette=berry] .btn.pri{background:var(--btn);color:var(--btn-ink);box-shadow:0 4px 0 var(--btn-d)}
[data-palette=berry] .btn.pri:active{box-shadow:0 1px 0 var(--btn-d)}
[data-palette=berry] .actionbar.home .btn.pri.big{position:relative;min-height:58px;border-radius:14px;padding-left:56px;padding-right:56px}
[data-palette=berry] .actionbar.home .btn.pri.big::before{content:"";position:absolute;left:12px;top:50%;width:36px;height:36px;transform:translateY(-50%);background:var(--sticker) center/contain no-repeat}
[data-palette=berry] .actionbar.home .btn.pri.big::after{content:"→";position:absolute;right:10px;top:50%;width:38px;height:38px;transform:translateY(-50%);border-radius:50%;background:var(--pri);color:var(--pri-ink);display:flex;align-items:center;justify-content:center;font-weight:900}
@media (max-width:350px){[data-palette=berry] .actionbar.home .btn.pri.big{padding-left:48px;padding-right:50px}[data-palette=berry] .actionbar.home .btn.pri.big::before{width:32px;height:32px;left:10px}}
/* 설정: 검색과 여섯 메뉴 */
.set-search{width:100%;min-height:48px;border-radius:14px;border:1.5px solid transparent;background:var(--pri-soft);padding:11px 14px;outline:none;color:var(--ink)}
.set-search:focus{border-color:var(--pri)}
.set-search::placeholder{color:var(--ink2)}
.set-menu{display:flex;align-items:center;gap:10px;width:100%;min-height:60px;padding:10px 2px;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);color:var(--ink)}
.set-menu:last-child{border-bottom:0}
.set-menu .t{font-weight:800;font-size:16px}
.set-menu .s{font-size:13px;color:var(--ink2);margin-top:2px}
.set-menu .go{color:var(--ink2);font-weight:900}
.pal{display:flex;gap:8px;flex-wrap:wrap}
.pal button{flex:1;min-width:92px;min-height:64px;border-radius:14px;border:2px solid var(--line);background:var(--card);font-weight:800;color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px}
.pal button.on{border-color:var(--pri)}
.pal i{width:44px;height:14px;border-radius:999px;display:block}

/* 잉수 탐정단 */
.det-entry{display:flex;align-items:center;gap:12px;width:100%;min-height:60px;text-align:left;margin-bottom:12px;color:var(--ink)}
.det-entry .t{font-weight:800}.det-entry .s{font-size:13px;color:var(--ink2);margin-top:2px}
.det-entry-ic{font-size:24px}
.cast-row{display:flex;justify-content:center;gap:4px;margin:8px 0}
.cast{display:block;width:120px;height:120px;background-size:900% 100%;background-position:0 0;background-repeat:no-repeat}
/* 배역은 옷장과 같은 전용 동작(그림판)으로 움직인다. 동작 줄이기에서는 첫 칸 정지 그림이다 */
.cast.moving{background:none}
.cast.moving{position:relative;overflow:visible}
.cast.moving .sprite{position:relative;width:100%;height:100%;background-repeat:no-repeat;will-change:transform}
.det-season{padding:10px 16px 4px;font-size:12.5px;font-weight:800;color:var(--ink2)}
.det-season+.item{border-top:0}
.det-icon{width:44px;height:44px;object-fit:contain;flex:none}
.det-state{font-size:13px;color:var(--pri);white-space:nowrap}
.det-award{display:flex;align-items:center;gap:12px;margin-top:12px}
.det-award .ach-badge{width:56px;height:56px;flex:none}
.det-say{margin:4px 0 10px;padding:10px 14px;border-radius:14px;background:var(--pri-soft);color:var(--ink);font-weight:700}
.det-step{font-size:12.5px;font-weight:800;color:var(--ink2);margin-bottom:6px}
.det-words{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.det-word{min-height:46px;min-width:44px;padding:8px 12px;border-radius:12px;border:2px solid var(--line);background:var(--card);font-size:18px;font-weight:700;color:var(--ink);display:inline-flex;align-items:center}
.det-word.no,.det-prop.no{border-style:dashed;color:var(--ink2);opacity:.75}
.det-word.yes{border-color:var(--ok);background:var(--ok-soft);color:var(--ok)}
.det-props{display:flex;gap:8px;margin-top:12px}
.det-prop{flex:1;min-height:96px;border-radius:14px;border:2px solid var(--line);background:var(--card);font-weight:800;color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:8px 4px}
.det-prop img{width:52px;height:52px;object-fit:contain}
.det-msg{margin-top:12px;min-height:44px;font-weight:700;color:var(--warn)}
.det-book{margin-top:12px}.det-book summary{font-weight:800;min-height:44px;display:flex;align-items:center;cursor:pointer}
.det-note{border-top:1px solid var(--line);padding:12px 0}
.det-note .en{font-weight:800;font-size:16px}.det-note .ko{margin:2px 0 4px}
.det-note .btn{margin-top:8px;min-height:44px}
.det-kept{margin-top:8px;font-weight:800;color:var(--ok);font-size:13px}

/* 딸기 화면 색: 두 버튼이 나란한 줄의 주 버튼은 화살표를 빼고 딸기를 줄여 한 줄에 들어가게 한다(전체 폭 버튼의 장식은 그대로) */
[data-palette=berry] .actionbar.home .grow2 > .btn.pri.big{padding:8px 8px 8px 38px;min-height:50px;text-wrap:balance}
[data-palette=berry] .actionbar.home .grow2 > .btn.pri.big::before{width:26px;height:26px;left:7px}
[data-palette=berry] .actionbar.home .grow2 > .btn.pri.big::after{content:none}
@media (max-width:350px){.actionbar.home .grow2>.btn{font-size:14.5px;letter-spacing:-.02em;white-space:nowrap;padding-left:8px;padding-right:8px}[data-palette=berry] .actionbar.home .grow2 > .btn.pri.big{padding-left:30px;padding-right:4px;font-size:13.5px;letter-spacing:-.03em;white-space:nowrap}[data-palette=berry] .actionbar.home .grow2 > .btn.pri.big::before{width:22px;height:22px;left:6px}}
/* 상점 '보유한 것만': 보이는 크기는 그대로 두고 누르는 영역만 44px로 넓힌다 */
.shop-tools .chip{position:relative}
.shop-tools .chip::after{content:"";position:absolute;left:0;right:0;top:50%;height:44px;transform:translateY(-50%)}

/* 잉수의 옷장 */
.closet-row{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}
@media (max-width:350px){.closet-row{grid-template-columns:repeat(2,1fr)}}
.closet-card{min-height:112px;border-radius:14px;border:2px solid var(--line);background:var(--card);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:8px 4px}
.closet-card.on{border-color:var(--pri)}
.closet-thumb{display:block;width:56px;height:56px;background-size:900% 100%;background-position:0 0;background-repeat:no-repeat;font-style:normal;font-size:34px;line-height:56px;text-align:center}
.closet-name{font-weight:800;font-size:13px;word-break:keep-all;text-align:center}
.closet-tag{font-size:12px;color:var(--ink2);font-weight:700}
.closet-tag.worn{color:var(--ok)}

/* 딸기 한 알, 두 입: 그림판이 재생되는 동안 평소 잉수와 친구 그림은 숨긴다(자리는 그대로 둔다) */
.study .stage canvas.duet{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.study .stage.duet-on .mascot,.study .stage.duet-on .friend{visibility:hidden}

/* 나란히 낮잠: 친구가 발치(아래에서 13px 위)를 중심으로 잉수 쪽으로 5° 기대고 숨 쉰다 */
.study .stage .friend.nap{transform-origin:50% 93.8%;transform:rotate(-5deg)}
.study .stage .friend.nap .sprite{width:100%;height:100%;background-repeat:no-repeat;transform-origin:50% 100%}
.study .stage .friend.nap .zz{position:absolute;left:78%;top:8%;font-style:normal;font-weight:900;font-size:clamp(11px,3.4vw,18px);color:#fff1bd;text-shadow:0 1px 2px rgba(40,18,43,.55);opacity:0}
@media (prefers-reduced-motion:no-preference){
  .study .stage .friend.nap.enter{animation:naplean 1.4s ease-out both}
  .study .stage .friend.nap .sprite{animation:napbreath 4s ease-in-out infinite}
  .study .stage .friend.nap .zz{animation:napzz 4s linear infinite}
  .study .stage .friend.nap .zz.b{animation-delay:2s}
  @keyframes naplean{from{transform:rotate(0)}to{transform:rotate(-5deg)}}
  @keyframes napbreath{50%{transform:scaleY(1.016)}}
  @keyframes napzz{0%{opacity:0;transform:translate(0,0) scale(.7)}50%{opacity:.9}100%{opacity:0;transform:translate(14px,-34px) scale(1.25)}}
}

/* 리수서재의 잉수 탐정단 배너: 그림 · 제목 · 진행도 · 열기를 한 버튼으로 */
.det-banner{display:flex;align-items:center;gap:12px;width:100%;min-height:84px;padding:10px 14px;margin-bottom:12px;border-radius:var(--r);border:1.5px solid var(--line);background:var(--pri-soft);color:var(--ink);text-align:left}
.det-banner-art{flex:none;width:68px;height:68px;background-size:900% 100%;background-position:0 0;background-repeat:no-repeat}
.det-banner-t{font-weight:800;font-size:17px}
.det-banner-s{font-size:13px;color:var(--ink2);margin-top:2px;font-weight:600}
.det-banner-go{display:inline-block;margin-top:6px;font-size:13px;font-weight:800;color:var(--pri)}
/* 설정 첫 화면: 서재 그림 위에 세 캐릭터가 검색창 위에 앉는다(삽화일 뿐, 보유 · 착용 · 친구 선택과 무관) */
/* (위 여백은 본문의 위쪽 안여백 6px 만큼만 당긴다: 세 화면 색 모두 삽화가 머리줄 바로 아래에서 같은 높이로 시작한다) */
.set-hero{position:relative;height:136px;margin:-6px -16px 0;background-size:cover;background-position:center 58%;overflow:hidden}
.set-hero::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(23,19,41,.72),rgba(21,16,43,.3) 48%,rgba(30,24,41,0) 86%)}
.set-hero h1{position:absolute;left:18px;bottom:44px;margin:0;color:#fff;font-size:28px;font-weight:800;text-shadow:0 1px 3px rgba(0,0,0,.4)}
/* 세 캐릭터는 검색창 위에 발까지 보이게 앉는다(검색창이 삽화 아래 22px 를 덮는다) */
.set-cast{position:absolute;right:10px;bottom:25px;display:flex;align-items:flex-end}
.set-cast i{display:block;background-size:900% 100%;background-position:0 0;background-repeat:no-repeat;filter:drop-shadow(0 2px 2px rgba(40,18,30,.35))}
.set-cast .pal{width:56px;height:56px}
.set-cast .su{width:92px;height:92px;margin:0 -12px -4px}
.set-hero + .set-search{position:relative;margin-top:-22px;background:var(--card);box-shadow:0 2px 9px rgba(24,20,43,.14)}
@media (max-width:350px){.set-hero{height:124px}.set-cast .pal{width:48px;height:48px}.set-cast .su{width:80px;height:80px}.set-hero h1{font-size:25px}}
.set-sec{display:flex;align-items:center;gap:12px;margin:18px 2px 8px;font-size:12.5px;font-weight:800;color:var(--pri)}
.set-sec::after{content:"";flex:1;height:1px;background:var(--line)}
.set-plan{display:flex;align-items:center;gap:12px;width:100%;min-height:68px;padding:10px 14px;border-radius:var(--r);background:var(--card);border:0;color:var(--ink);text-align:left;box-shadow:var(--shadow)}
.set-plan .ring{flex:none;width:36px;height:36px;border-radius:50%;background:conic-gradient(var(--pri) var(--p),var(--line) 0);-webkit-mask:radial-gradient(circle,transparent 11px,#000 12px);mask:radial-gradient(circle,transparent 11px,#000 12px)}
.set-plan .t{font-weight:800;font-size:16px}.set-plan .s{font-size:13px;color:var(--ink2);margin-top:2px}
.set-plan b{color:var(--pri);white-space:nowrap}
.set-list{padding:0}
.set-menu{gap:14px;min-height:68px;padding:10px 2px}
.set-menu svg{flex:none;width:23px;height:23px;stroke:var(--pri);fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}

/* 움직이는 옷(꿀벌 · 탐정)의 그림판: 평소 그림과 같은 자리와 크기 */
.mascot canvas.outfit-cv{display:block;width:100%;height:100%}

/* 오늘 화면 위쪽의 옷장 바로가기(둥근 단추, 44px) */
.pill.closet-go{position:relative;flex:none;width:44px;height:44px;min-height:44px;padding:0;justify-content:center;font-size:19px}
.pill.closet-go img{width:28px;height:28px;object-fit:contain}
.pill.closet-go .dot{position:absolute;right:4px;top:4px;width:9px;height:9px;border-radius:50%;background:var(--bad);border:2px solid var(--card)}
/* (오늘 화면처럼 상점 단추까지 함께 있을 때만 앱 이름을 접는다. 상점 화면의 위쪽은 제목 · 도토리 · 옷장뿐이라 접지 않는다) */
@media (max-width:430px){header.top:has(.closet-go){gap:5px}}

/* 목욕 3단계: 단계 표시와 도구 · 무지개 거품(잉수 그림과 같은 자리의 상자 안에 놓는다) */
.bath-steps{display:flex;gap:6px;margin-bottom:10px}
.bath-step{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 2px;border-radius:12px;border:1.5px solid var(--line);font-size:12.5px;font-weight:800;color:var(--ink2)}
.bath-step img{width:34px;height:34px;object-fit:contain}
.bath-step.on{border-color:var(--pri);background:var(--pri-soft);color:var(--ink)}
.bath-step.done{opacity:.55}
.study .stage .bath-tools{position:absolute;aspect-ratio:1;pointer-events:none;--soap:0}
.bath-tools .bath-foam{position:absolute;top:59%;width:25.6%;aspect-ratio:1;transform:translateX(-50%);opacity:var(--soap)}
.bath-tools .bath-bub{position:absolute;top:74%;aspect-ratio:1;background-size:298% 304%;background-position:62% 5%;background-repeat:no-repeat;transform:translateX(-50%);opacity:0}
.bath-tools .bath-tool{position:absolute;transform:translate(-50%,-50%);filter:drop-shadow(0 3px 3px rgba(60,30,40,.3));pointer-events:auto;touch-action:none;cursor:grab;-webkit-tap-highlight-color:transparent;user-select:none}
.bath-tools .bath-tool.held{cursor:grabbing}
.bath-tools .bath-tool.t0{cursor:pointer;transform-origin:50% 90%}
/* 샴푸에서 짜낸 거품 한 덩이: 통 아래에서 머리로 떨어진다 */
.bath-tools .bath-squirt{position:absolute;left:62%;top:22%;width:13%;aspect-ratio:1;background-size:298% 304%;background-position:62% 5%;background-repeat:no-repeat;pointer-events:none;opacity:0}
/* 물방울은 샤워기를 누르고 있는 동안에만 보인다 */
.bath-tools:not(.spraying) .bath-drop{display:none}
.bath-tools .bath-tool.t0{left:75%;top:6.7%;width:40.5%;rotate:-12deg}
.bath-tools .bath-tool.t1{left:48.9%;top:61.6%;width:33.2%}
.bath-tools .bath-tool.t2{left:68.3%;top:14%;width:45.3%}
.bath-tools .bath-tool img{display:block;width:100%}
/* 샤워기의 물: 방울이 아니라 가는 물줄기 여섯 가닥이 샤워기 아래에서 비스듬히 흘러내린다. 끝으로 갈수록 옅어진다 */
.bath-tools .bath-drop{position:absolute;top:44%;width:2.6%;height:58%;border-radius:999px;transform-origin:50% 0;transform:rotate(var(--tilt,16deg));background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(190,238,255,.9) 30%,rgba(150,215,245,.75) 70%,rgba(150,215,245,0));opacity:0;pointer-events:none}
.bath-tools.still.spraying .bath-drop{opacity:.9}
.bath-tools.still .bath-squirt{opacity:.9;top:44%;left:50%}
.bath-tools.still .bath-drop:nth-child(n+5){top:44%}
@media (prefers-reduced-motion:no-preference){
  .bath-tools:not(.still) .bath-foam{animation:bathfoam 1.6s ease-in-out infinite}
  .bath-tools:not(.still) .bath-bub{animation:bathbub 3s linear infinite}
  /* 기다리는 동안에는 도구가 제자리에서 살짝만 흔들린다(잡기 쉽게). 누르거나 잡으면 그 동작으로 바뀐다 */
  .bath-tools:not(.still) .bath-tool:not(.held):not(.squeeze){animation:bathidle 1.8s ease-in-out infinite}
  .bath-tools:not(.still) .bath-tool.squeeze{animation:bathsqueeze .52s ease-out}
  .bath-tools:not(.still) .bath-squirt{animation:bathsquirt .52s ease-in forwards}
  .bath-tools.spraying:not(.still) .bath-drop{animation:bathdrop .42s linear infinite;background-size:100% 200%}
  @keyframes bathidle{50%{transform:translate(-50%,-54%)}}
  @keyframes bathsqueeze{0%{transform:translate(-50%,-50%) scale(1,1)}35%{transform:translate(-50%,-46%) scale(1.14,.74)}70%{transform:translate(-50%,-51%) scale(.96,1.06)}100%{transform:translate(-50%,-50%) scale(1,1)}}
  @keyframes bathsquirt{0%{opacity:0;transform:scale(.3)}25%{opacity:1;transform:scale(.8)}100%{opacity:.9;transform:translate(-95%,170%) scale(1.25)}}
  @keyframes bathfoam{50%{transform:translateX(-50%) translateY(-5%) rotate(4deg)}}
  @keyframes bathbub{0%{opacity:0;transform:translateX(-50%) translateY(0)}45%{opacity:var(--soap)}100%{opacity:0;transform:translateX(-50%) translateY(-520%)}}
  @keyframes bathtap{0%,55%,100%{transform:translate(-50%,-50%)}25%{transform:translate(-50%,-42%)}80%{transform:translate(-50%,-42%)}}
  @keyframes bathrub{0%,100%{left:22%}50%{left:76%}}
  @keyframes bathrinse{0%,100%{top:8%}50%{top:21%}}
  /* 물줄기는 자리를 지키고, 길이가 살짝 늘었다 줄며 흐르는 느낌을 낸다 */
  @keyframes bathdrop{0%{opacity:.75;transform:rotate(var(--tilt,16deg)) scaleY(.93)}50%{opacity:.95;transform:rotate(var(--tilt,16deg)) scaleY(1)}100%{opacity:.75;transform:rotate(var(--tilt,16deg)) scaleY(.93)}}
}

/* 내 사전(L6) */
.md-group{margin-bottom:12px}
.md-room{font-weight:800;margin-bottom:4px}
.md-row{display:flex;gap:10px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--line)}
.md-term{font-weight:800;font-size:16px}
.md-ko{margin:2px 0}
.md-ex{margin-top:4px;font-size:13px;color:var(--ink2);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.md-acts{display:flex;flex-direction:column;gap:6px;flex:none}
.md-acts .btn{min-height:44px;min-width:64px}
.md-muted{border-top:1px solid var(--line);padding-top:10px}
.md-mute{display:flex;align-items:center;gap:8px;min-height:48px}

/* 설정 첫 화면 · 숲의 서가(A안): 연둣빛 머리줄과 숲 삽화를 바로 맞댄다. 경계에 흐림 · 덮개 · 선 · 그림자를 넣지 않는다 */
.set-index[data-set-palette=forest] header.top{background:#e7eedc;border:0;box-shadow:none}
[data-theme=dark] .set-index[data-set-palette=forest] header.top{background:#1d2b25}
.set-index[data-set-palette=forest] .set-hero{background-position:left center}
.set-index[data-set-palette=forest] .set-hero::before{background:linear-gradient(90deg,rgba(22,52,39,.8),rgba(22,52,39,.42) 30%,rgba(22,52,39,0) 55%)}

/* 옷장 단추의 글자: 자리가 넉넉한 폭에서만 보인다(좁은 화면에서는 그림만. 이름은 접근성 이름으로 읽힌다) */
.pill.closet-go .lbl{display:none;font-size:13.5px;font-weight:800}
@media (min-width:440px){.pill.closet-go{width:auto;padding:0 12px 0 8px;gap:4px}.pill.closet-go .lbl{display:inline}.pill.closet-go .dot{right:6px;top:5px}}
/* (L32) 상단 줄(오늘 화면 · 상점): 넓으면 글자를 모두 보이고, 모자라면 차례로 줄인다(app.fitHeader 가 단계를 붙인다). 이름은 끝까지 남긴다. */
header.top.fit h1{flex:1 0 auto}
header.top.fit h1 span:not(.logo){white-space:nowrap}
header.top.fit .pill.chat{width:auto;padding:0 14px}
header.top.fit .pill.chat .lbl{display:inline}
header.top.fit .pill.closet-go{width:auto;padding:0 12px 0 8px;gap:4px}
header.top.fit .pill.closet-go .lbl{display:inline}
header.top.fit .pill.closet-go .dot{right:6px;top:5px}
header.top.fit.fit1 .pill.chat{width:44px;padding:0}
header.top.fit.fit1 .pill.chat .lbl{display:none}
header.top.fit.fit2{gap:4px;padding-left:8px;padding-right:8px}
header.top.fit.fit2 h1{gap:4px;font-size:16px}
header.top.fit.fit2 .acorn-count{padding:0 8px;gap:3px}
header.top.fit.fit2 .shop-btn{padding:0 9px 0 4px}
header.top.fit.fit2 .pill.closet-go{padding:0 9px 0 6px}
header.top.fit.fit3 .pill.closet-go{width:44px;padding:0}
header.top.fit.fit3 .pill.closet-go .lbl{display:none}
header.top.fit.fit3 .pill.closet-go .dot{right:4px;top:4px}
header.top.fit.fit3 .shop-btn{padding:0 7px;min-width:44px;justify-content:center}
header.top.fit.fit3 .shop-btn .lbl{display:none}
/* 그래도 모자라면(도토리가 아주 많은 좁은 화면) 로고 그림만 접는다: 이름은 남긴다 */
header.top.fit.fit4 h1 .logo{display:none}
/* (L32) 첫 학습 안내: 두 단추 둘레로 은은한 빛이 두 번 퍼진다(최초 한 번, 동작 줄이기에서는 없음) */
@keyframes firstGlow{0%{box-shadow:0 0 0 0 var(--pri);opacity:.55}100%{box-shadow:0 0 0 13px var(--pri);opacity:0}}
.btn.first-glow{position:relative}
.btn.first-glow::after{content:'';position:absolute;inset:-1px;border-radius:inherit;pointer-events:none;opacity:0;animation:firstGlow 1.25s ease-out 2;animation-delay:var(--gd,0ms)}
@media (prefers-reduced-motion:reduce){.btn.first-glow::after{animation:none}}
/* (L32) 오늘의 표현 담기: 보기 전환 · 문장으로 보기 */
.uview{display:flex;justify-content:flex-end;gap:8px;margin:10px 0 0}
.uview .btn{min-height:44px}
.urow.sview .uex{margin-top:0;padding-top:0;border-top:0;margin-bottom:8px}
.urow.sview .uex .en{font-size:15.5px;line-height:1.5}
.urow.sview .uterm{font-size:14.5px}
/* (L34) AI 진입점: 요약 아래 전체 폭의 연보라 단추(아래 담기 단추만 진한 단색으로 남긴다). 깜빡이지 않는다 */
.btn.ai-entry{min-height:50px;margin:8px 0 2px;background:var(--pri-soft,rgba(120,90,220,.12));border:1.5px solid var(--pri);color:var(--pri-d,var(--pri));font-weight:800}
.btn.ai-entry.ready{background:var(--pri);color:var(--pri-ink,#fff)}
/* (L44) 빈칸으로 고르기 */
.umode{display:flex;margin:10px 0 0}
.umode button{flex:1;min-height:44px;font-weight:800}
.ublanks{white-space:nowrap}
.ublank{display:inline-block;width:2.6em;height:1.15em;margin:0 2px;vertical-align:-.2em;border-bottom:3px solid var(--pri);border-radius:6px 6px 0 0;background:var(--pri-soft)}
/* 같은 말이 또 나온 자리: 출제 칸이 아니라는 것이 보이게 점선 · 옅은 바탕으로 가린다 */
.ublank.dup{width:2.2em;border-bottom:2px dashed var(--ink3,#9a93a6);background:rgba(120,110,140,.10)}
.ublankrow .uex{margin-top:6px;padding-top:0;border-top:0}
.ublankrow .umeaning{color:var(--ink2)}
.upeek{min-height:36px;font-size:13.5px}
[data-theme=dark] .btn.ai-entry{color:var(--ink)}
/* (L37) 해석에서 학습 표현에 대응하는 부분: 연보라 배경 + 진보라 글자 + 굵게 + 밑줄(정오답의 초록 · 빨강과 구분). 정답 공개 뒤의 영어 표현도 같은 색이다 */
mark.pairmark{background:var(--pri-soft);color:var(--pri-d,var(--pri));font-weight:800;box-shadow:inset 0 -2px 0 var(--pri);border-radius:6px;padding:1px 3px}
.q-line .expr.done{color:var(--pri-d,var(--pri))}
[data-theme=dark] mark.pairmark,[data-theme=dark] .q-line .expr.done{color:inherit}
/* (L36-3) 목표에 모자란 장수 안내 */
.goal-short{margin-top:6px;font-size:13px;color:var(--ink2);line-height:1.45}
/* (L36-2) 문장 듣기 · 단어 듣기 */
.q-listen-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}
/* (L34) 접어 두는 뜻 확인 구역 */
.ufold{margin-top:12px}
.ufold>summary{min-height:44px;display:flex;align-items:center;gap:4px;cursor:pointer}
/* (V3) 뜻 고르고 더 담기: 연보라 카드 전체가 단추다 */
.ufold.umore>summary{flex-direction:column;align-items:stretch;gap:6px;padding:14px;border-radius:18px;background:var(--pri-soft,rgba(120,90,220,.12));list-style:none}
.ufold.umore>summary::-webkit-details-marker{display:none}
.ufold.umore>summary::marker{content:''}
.ufold.umore>summary::after,.ufold.umore>summary::before{display:none!important;content:none!important}
.ufold.umore>summary .umore-cta{display:flex;align-items:center;justify-content:center;min-height:44px;border-radius:14px;background:var(--pri);color:#fff;font-weight:800;font-size:15px}
.ufold.umore[open]>summary .umore-cta{background:transparent;color:var(--pri);box-shadow:inset 0 0 0 1.5px var(--pri)}
.ufold.umore[open]>summary{margin-bottom:8px}
.btn.ai-ask{color:var(--pri);box-shadow:inset 0 0 0 1.5px var(--pri);background:transparent;font-weight:800}
/* (V3) 머리 카드의 오늘 학습 안내 */
.uplan{margin-top:8px}
.uplan b{font-size:14px;margin-top:2px}
.uplan-track{height:6px;border-radius:99px;background:rgba(120,90,220,.18);overflow:hidden;margin-bottom:4px}
.uplan-track>i{display:block;height:100%;border-radius:99px;background:var(--pri)}
.cf-opt.held{opacity:.55}
/* (1.83.1) 뜻 고르기: 질문 옆에 사전 찾기, 바로 아래 선택지 */
.cf-askrow{align-items:center;gap:8px;margin:10px 0 6px}
.cf-askrow p{margin:0;min-width:0}
.cf-askrow .btn{flex:none;white-space:nowrap;padding:0 10px}
/* (1.83.1) 상점의 이벤트 배지는 한 줄로: 좁아서 상점이 아이콘만 남으면 날짜만 적는다 */
.shop-btn .badge{white-space:nowrap}
header.top.fit.fit3 .shop-btn .badge .bpre{display:none}
/* (L31) 뜻 고르기: 원문과 번역을 늘 펼쳐 둔다 */
.cf-ctx .ko{margin-top:8px}


/* 탐정단 배역: 목록은 꼬마 탐정 혼자, 단서 장면은 초상과 글을 한 줄에(좁으면 글이 내려간다) */
.det-desk{display:flex;flex-direction:column;align-items:center;margin:8px 0 10px}
.det-desk .det-say{margin:4px 0 0;text-align:center}
.det-who{font-size:12.5px;font-weight:800;color:var(--pri);margin-bottom:3px}
.det-scene{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:6px 0 10px}
.det-por{position:relative;flex:none;width:80px;height:80px}
.det-mail{display:block;width:80px;height:80px;object-fit:contain;user-select:none;-webkit-user-drag:none}
.det-talk{flex:1 1 180px;min-width:0}
.det-talk .det-say{margin:0}
.det-invite{display:flex;align-items:center;gap:8px}
/* 새 의뢰: 오른쪽 위에서 날아와 1.3초쯤에 사뿐히 앉는다(바깥 상자만 움직인다) */
@media (prefers-reduced-motion:no-preference){.det-scene.fly .det-por{animation:detland 1.3s cubic-bezier(.22,.7,.3,1) both}@keyframes detland{0%{transform:translate(38px,-34px) rotate(6deg);opacity:0}18%{opacity:1}78%{transform:translate(0,3px) rotate(0)}100%{transform:none;opacity:1}}}

/* 뜻 확인: 번역 단서가 있을 때 나머지 뜻은 접어 둔다 */
#cf-more{margin:6px 0}
#cf-more>summary{cursor:pointer;padding:10px 4px;font-weight:700;color:var(--pri);font-size:14px;min-height:44px;display:flex;align-items:center}

/* 저장고: 친구랑 같이 먹을 수 있는 딸기 */
.food .food-share{display:block;margin-top:3px;font-style:normal;font-size:11px;font-weight:800;color:var(--pri);line-height:1.2}

/* 많이 배고픈 잉수: 두 시트를 겹쳐 놓고 한 번에 하나만 보인다 */
.mascot .sprite.alt{position:absolute;left:0;top:0}
.mascot .sprite.off{visibility:hidden}
/* 딸기 소풍 V6: 꼬리(뒤)와 몸(앞) 두 겹. 가려질 때는 감싼 .sprite 가 숨겨지며 함께 숨는다 */
.mascot .sprite.berry>i{position:absolute;display:block;background-repeat:no-repeat}
.mascot .sprite.berry>i.off{visibility:hidden}

/* 9칸 동작에 딸린 효과: 꿀단지를 끌어안는 동안(8번 칸) 반짝임 둘, 돋보기로 살피는 동안(4번 칸) 렌즈의 반짝임, 잠든 동안 떠오르는 z.
   자리는 승인 영상의 좌표를 잉수 상자에 대한 비율로 옮긴 것이다. 동작 줄이기에서는 보이지 않는다. */
.sprite .fx-spark,.sprite .fx-z{position:absolute;pointer-events:none;opacity:0}
.sprite .fx-spark{width:9%;aspect-ratio:1;transform:translate(-50%,-50%);background:radial-gradient(circle,#fffec7 0,rgba(255,204,74,.55) 38%,rgba(255,204,74,0) 70%)}
.sprite .fx-spark::after{content:'';position:absolute;inset:18%;background:#fffce3;clip-path:polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%)}
.sprite[data-fx=detective] .fx-spark{left:26.4%;top:32.7%;width:10%}
.sprite[data-fx=bee] .fx-spark.a{left:84.3%;top:38.9%}
.sprite[data-fx=bee] .fx-spark.b{left:4.8%;top:46.5%;width:6.5%}
.sprite .fx-z{left:18%;top:29%;font-style:normal;font-weight:800;font-size:clamp(10px,3vw,16px);color:#fff4d4;text-shadow:0 1px 2px rgba(60,40,20,.45)}
@media (prefers-reduced-motion:no-preference){
  .sprite[data-fx=detective][data-frame="4"] .fx-spark{animation:fxpulse 2.07s ease-in-out}
  .sprite[data-fx=bee][data-frame="8"] .fx-spark{animation:fxrise 2.5s ease-in-out}
  .sprite .fx-z{animation:fxz 4s linear infinite}
  .sprite .fx-z.b{animation-delay:-1.92s}
  @keyframes fxpulse{0%,100%{opacity:0;transform:translate(-50%,-50%) scale(.2)}50%{opacity:1;transform:translate(-50%,-50%) scale(1)}}
  @keyframes fxrise{0%{opacity:0;transform:translate(-50%,-50%) scale(.2)}50%{opacity:1;transform:translate(-50%,-110%) scale(1)}100%{opacity:0;transform:translate(-50%,-170%) scale(.2)}}
  @keyframes fxz{0%{opacity:0;transform:translate(0,0) rotate(-12deg) scale(.6)}50%{opacity:.8}100%{opacity:0;transform:translate(-110%,-220%) rotate(8deg) scale(1.5)}}
}

/* 정답 보기: 내가 쓴 답과 정답을 나란히. 다른 글자만 표시한다(색에만 기대지 않도록 밑줄 · 굵기도 함께) */
.q-compare{margin:8px 0 12px;padding:10px 12px;border-radius:12px;background:rgba(127,127,127,.12);display:grid;gap:6px}
.cmp-row{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.cmp-label{flex:none;min-width:5.2em;font-size:12.5px;font-weight:700;opacity:.8}
.cmp-text{font-size:18px;font-weight:700;letter-spacing:.02em;word-break:break-word;margin:0}
.cmp-text mark{background:none;color:inherit;border:0;box-shadow:none;border-radius:3px;padding:0 1px}
.cmp-text.mine mark{background:rgba(229,83,83,.28);text-decoration:line-through;text-decoration-thickness:2px}
.cmp-text.right mark{background:rgba(64,170,110,.3);text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:3px}

/* 낱말을 눌러 뜻 보기: 누를 수 있는 낱말은 글자 모양을 바꾸지 않는다(줄이 밀리지 않게 배경만 칠한다) */
.tw{cursor:pointer;border-radius:5px;padding:7px 0;margin:-7px 0;-webkit-tap-highlight-color:transparent;transition:background .12s}
.tw.on{background:var(--pri-soft);box-shadow:0 0 0 3px var(--pri-soft)}
.tw:focus-visible{outline:2px solid var(--pri);outline-offset:2px}
.q-look{margin-top:10px;padding:10px 12px;border-radius:12px;border:1.5px solid var(--line);background:var(--bg)}
.q-look[hidden]{display:none}
.look-head{display:flex;align-items:center;gap:8px}
.look-word{font-size:17px;margin:0}
.look-close{min-height:44px;min-width:44px;margin:-10px -8px -10px 0}
.look-hit+.look-hit{margin-top:8px;padding-top:8px;border-top:1px dashed var(--line)}
.look-ko{margin:2px 0 0;font-weight:700}
.look-none{margin:2px 0 0}
.look-mine{margin-top:3px}
.q-taptip{margin:8px 0 0}
/* 사전에서 찾기(기기 안) */
.dict-hit{padding:10px 0;border-top:1px solid var(--line)}
.dict-hit:first-child{border-top:0}
.dict-term{font-size:18px;font-weight:800;margin:0}
.dict-senses{margin:4px 0 0;padding-left:1.1em}
.dict-senses li{margin:2px 0}

/* 의상 교감: 교감 그림을 잉수 그림 위에 같은 크기로 겹치고, 그동안 대기 그림은 숨긴다 */
.mascot.touching>.sprite{visibility:hidden}
.touch-sprite{position:absolute;inset:0;background-repeat:no-repeat;background-size:900% 100%;transform-origin:0 0;pointer-events:none}
.touch-say{position:absolute;left:50%;bottom:96%;transform:translateX(-50%);width:max-content;max-width:170%;padding:7px 12px;border-radius:14px;background:rgba(255,250,243,.96);color:#3a2b4a;font-weight:800;font-size:13.5px;line-height:1.35;text-align:center;box-shadow:0 3px 10px rgba(0,0,0,.18);pointer-events:none;z-index:3}
.touch-say[hidden]{display:none}

/* L20 · 기본형과 문법 해설 */
.gr{margin:10px 0 2px;padding-top:10px;border-top:1px dashed rgba(127,127,127,.35)}
.gr-base{font-size:18px;font-weight:800;margin:0}
.gr-head{display:flex;align-items:baseline;gap:8px}
.gr-src{flex:none;font-weight:800;color:var(--pri)}
.gr-cell.on .tiny{color:var(--pri);font-weight:800}
.ex-src{float:right;font-weight:800}
.ex-more{margin-top:6px}
.ex-more summary{font-size:13px;font-weight:800;color:var(--pri);cursor:pointer;min-height:32px;display:flex;align-items:center}
details.ex>summary{list-style:none;cursor:pointer;display:flex;align-items:baseline;gap:6px;min-height:32px}
details.ex>summary::-webkit-details-marker{display:none}
details.ex>summary::after{content:'＋';margin-left:auto;color:var(--pri);font-weight:800}
details.ex[open]>summary::after{content:'－'}
.gr-forms{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:8px 0}
.gr-cell{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:10px;background:rgba(127,127,127,.12);border:1.5px solid transparent;min-width:0}
.gr-cell b{font-size:17px;overflow-wrap:anywhere}
.gr-cell.on{border-color:var(--pri);background:var(--pri-soft)}
.gr-tense{margin-top:6px;font-size:17px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.gr-tag{font-size:13px;font-weight:800;padding:2px 9px;border-radius:999px;background:var(--pri);color:var(--pri-ink)}
.gr-note{margin:6px 0 0;font-size:15px;line-height:1.5}
.vbase{font-size:13px}
@media (max-width:340px){.gr-forms{grid-template-columns:1fr}}

/* L21 · 갈라진 표현: 핵심 둘에만 음영, 사이의 목적어는 일반 본문 */
.q-line .expr-gap{background:none;box-shadow:none;padding:0}

/* 첫인사 v2: 무대(3:2) 위에 장면 폭의 53%로 겹친다. 그동안 평소 그림은 숨긴다 */
.mascot.greeting>.sprite{visibility:hidden}
.hello-sprite{position:absolute;width:53%;aspect-ratio:1;background-repeat:no-repeat;background-size:900% 100%;pointer-events:none;z-index:2;left:-60%;top:74%}
.hello-say{position:absolute;left:6%;top:8%;padding:7px 12px;border-radius:14px;background:rgba(255,250,243,.96);color:#3a2b4a;font-weight:800;font-size:13.5px;box-shadow:0 3px 10px rgba(0,0,0,.18);pointer-events:none;opacity:0;transition:opacity .15s;z-index:3}
.hello-card{margin-bottom:10px}
.study-wrap.greeting .bond-chip{visibility:hidden}
/* 오늘 화면의 '잉수의 방 〉' */
.room-link{position:absolute;right:8px;bottom:8px;min-height:44px;padding:0 14px;border-radius:999px;background:rgba(255,250,243,.94);color:#4a3558;font-weight:800;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.2);z-index:4}
/* 방의 첫 만남 안내: 말풍선과 작아지는 동그라미(누름을 통과시킨다) */
.meet-say{position:absolute;left:50%;bottom:98%;transform:translateX(-50%);width:max-content;max-width:170%;padding:7px 12px;border-radius:14px;background:rgba(255,250,243,.96);color:#3a2b4a;font-weight:800;font-size:13.5px;box-shadow:0 3px 10px rgba(0,0,0,.18);pointer-events:none;z-index:3}
.meet-ring{position:absolute;left:50%;top:16%;width:34%;aspect-ratio:1;margin-left:-17%;border-radius:50%;border:3px solid rgba(255,255,255,.9);box-shadow:0 0 0 2px rgba(105,69,218,.35);pointer-events:none;opacity:0;z-index:3}
.meet-heart{position:absolute;left:50%;top:6%;font-style:normal;font-size:26px;color:#e5486a;transform:translateX(-50%);pointer-events:none;z-index:3;text-shadow:0 1px 2px rgba(0,0,0,.2)}
@media (prefers-reduced-motion:no-preference){
  .meet-ring{animation:meetring 1.1s ease-out 3}
  .meet-heart{animation:meetheart 2s ease-out forwards}
  @keyframes meetring{0%{opacity:.95;transform:scale(1.5)}80%{opacity:.8;transform:scale(.7)}100%{opacity:0;transform:scale(.6)}}
  @keyframes meetheart{0%{opacity:0;transform:translate(-50%,10px) scale(.6)}20%{opacity:1}100%{opacity:0;transform:translate(-50%,-46px) scale(1.15)}}
}
@media (prefers-reduced-motion:reduce){.meet-ring{opacity:.8}}

/* 테마 B: 큰 미리보기 · 삽화 카드 세 장 · 밝기 */
.tb-preview{position:relative;border-radius:18px;overflow:hidden;background:var(--card);border:1.5px solid var(--line)}
.tb-tag{position:absolute;right:10px;top:10px;z-index:2;padding:4px 10px;border-radius:999px;background:var(--pri-soft);color:var(--pri);font-size:12.5px;font-weight:800}
.tb-art{position:relative;height:150px;background-size:cover;background-position:center 62%}
.tb-su,.tb-pal{position:absolute;display:block;background-size:900% 100%;background-position:0 0;background-repeat:no-repeat;filter:drop-shadow(0 2px 2px rgba(40,18,30,.35))}
.tb-art .tb-su{width:118px;height:118px;left:50%;margin-left:-70px;bottom:4px}
.tb-art .tb-pal{width:70px;height:70px;left:50%;margin-left:34px;bottom:6px}
.tb-body{padding:12px 14px 14px}
.tb-btn{display:flex;align-items:center;justify-content:center;margin-top:12px;position:relative;pointer-events:none}
[data-palette=berry] .tb-btn::before{content:"";position:absolute;left:12px;top:50%;width:34px;height:34px;transform:translateY(-50%);background:var(--sticker) center/contain no-repeat}
/* 숲: 발밑에 선반 한 줄 */
[data-palette=forest] .tb-art::after{content:"";position:absolute;left:0;right:0;bottom:0;height:10px;background:linear-gradient(#b9793a,#8d5626);box-shadow:0 -1px 0 rgba(255,255,255,.25) inset}
.tb-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}
.tb-card{position:relative;display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:5px 5px 8px;min-height:44px;border-radius:16px;border:2px solid var(--line);background:var(--card);color:var(--ink)}
.tb-card.on{border-color:var(--pri);color:var(--pri)}
.tb-thumb{position:relative;display:block;aspect-ratio:1.36;border-radius:11px;overflow:hidden;background-size:cover;background-position:center 62%}
.tb-thumb .tb-su{width:62%;aspect-ratio:1;left:19%;bottom:2%}
.tb-name{font-size:13.5px;font-weight:800;text-align:center;letter-spacing:-.02em;white-space:nowrap}
.tb-check{position:absolute;right:9px;top:9px;width:22px;height:22px;border-radius:50%;background:var(--pri);color:var(--pri-ink);font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px var(--card)}
.tb-mode{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;margin-top:8px;border-radius:14px;background:rgba(127,127,127,.14)}
.tb-mode button{min-height:44px;border-radius:11px;font-size:14px;font-weight:800;color:var(--ink2);background:none}
.tb-mode button.on{background:var(--card);color:var(--pri);box-shadow:0 1px 4px rgba(0,0,0,.12)}
@media (max-width:340px){.tb-name{font-size:12px}.tb-art{height:132px}.tb-art .tb-su{width:104px;height:104px;margin-left:-62px}.tb-art .tb-pal{width:60px;height:60px;margin-left:30px}}

/* 1.60.0 검수 반영 */
.cta-more{display:block;margin:6px auto 0;min-height:32px;font-size:13.5px}
.det-usage summary{font-size:13px;font-weight:800;color:var(--pri);cursor:pointer;min-height:32px;display:flex;align-items:center;margin-top:4px}
/* 좁은 화면의 L22: 쓰인 형태 한 줄(시제 · 형태 설명)을 변화표보다 먼저 보여 준다 */
@media (max-width:340px){.gr{display:flex;flex-direction:column}.gr-head{order:0}.gr-tense{order:1}.gr-note{order:2}.gr-forms{order:3}}
/* 짧은 화면의 테마 B: 소제목과 여백을 줄여 세 카드의 이름까지 한 화면에 */
@media (max-height:600px){#sec-screen{display:none}#theme-card{padding-top:10px}.tb-art{height:96px}.tb-art .tb-su{width:84px;height:84px;margin-left:-52px}.tb-art .tb-pal{width:50px;height:50px;margin-left:24px}.tb-body{padding:8px 12px 10px}.tb-btn{margin-top:8px;min-height:40px;padding-top:6px;padding-bottom:6px}#theme-pal-title{margin-top:10px!important}.tb-cards{margin-top:6px}.tb-thumb{aspect-ratio:1.7}}

/* 탐정단 기념사진 */
.ph-img{display:block;width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:12px;background:rgba(127,127,127,.15)}
.ph-lines{margin-top:8px}.ph-lines p{margin:3px 0;font-size:14.5px;line-height:1.45}.ph-lines b{font-size:12.5px;color:var(--pri);margin-right:2px}
.ph-all{margin:0 0 8px;color:var(--pri)}
.ph-jump{display:block;margin:8px auto 0;min-height:44px;font-weight:800}
.ph-row{margin-top:10px;min-height:52px}
.ph-album{display:flex;flex-direction:column;gap:12px;margin-top:10px}
.ph-item{display:block;width:100%;text-align:left;padding:8px;border-radius:16px;background:var(--card);box-shadow:var(--shadow);color:var(--ink)}
.ph-cap{display:flex;flex-direction:column;gap:3px;padding:8px 4px 2px}
.ph-cap .btn{align-self:flex-start;margin-top:4px;min-height:44px}
.ph-lock{position:relative;aspect-ratio:3/2;border-radius:12px;background:repeating-linear-gradient(135deg,rgba(127,127,127,.16) 0 12px,rgba(127,127,127,.1) 12px 24px);display:flex;align-items:center;justify-content:center;font-size:28px}
.ph-sil{position:absolute;left:50%;bottom:10%;width:34%;aspect-ratio:1;transform:translateX(-50%);border-radius:46% 46% 40% 40%;background:rgba(60,45,70,.28)}
.ph-sil::before,.ph-sil::after{content:"";position:absolute;top:-10%;width:30%;aspect-ratio:1;border-radius:50%;background:rgba(60,45,70,.28)}
.ph-sil::before{left:6%}.ph-sil::after{right:6%}
.mem-photo{width:100%;text-align:left;color:var(--ink)}.mem-photo img{object-fit:cover;border-radius:8px}

/* 짧은 화면에서 단서를 맞힌 직후: 문장 낱말을 작게 모으고 장면을 줄여, 다음 동작이 첫 화면에 들어오게 한다 */
@media (max-height:600px){
  #det-right .det-words{gap:4px;margin-top:8px}
  #det-right .det-word{min-height:0;min-width:0;padding:3px 7px;font-size:16px;border-width:1.5px;border-radius:9px}
  #det-right .ko.lead{margin-top:6px!important;font-size:15.5px}
  #det-right{padding-top:10px;padding-bottom:8px}
  main.det:has(#det-right) .det-scene{margin:2px 0 4px}
  main.det:has(#det-right) .det-por{width:56px;height:56px}
  main.det:has(#det-right) .det-say{padding:7px 12px}
  main.det:has(#det-right) #det-right{margin-top:8px}
}

/* 교감 체험: 단계마다 동그라미의 자리를 옮긴다(자리는 요소에 직접 준다) */
.meet-ring[style]{margin-left:0;width:26%;transform-origin:center;translate:-50% -50%}
.meet-ring.big{width:46%}
.meet-skip{position:absolute;left:8px;bottom:8px;min-height:44px;padding:0 12px;border-radius:999px;background:rgba(255,250,243,.9);color:#4a3558;font-size:12.5px;font-weight:800;z-index:4;box-shadow:0 2px 6px rgba(0,0,0,.18)}

/* 탐정단 앨범 v3: 가로형 카드(왼쪽 폴라로이드 약 34%, 오른쪽 글). 카드 전체가 버튼 하나다 */
.ph3-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.ph3-head small{font-size:13px;color:var(--ink2);white-space:nowrap}
.ph3-list{display:flex;flex-direction:column;gap:12px;margin-top:14px}
.ph3{position:relative;display:flex;align-items:center;gap:14px;width:100%;min-height:44px;padding:13px 31px 13px 11px;text-align:left;border-radius:16px;border:1px solid var(--line);background:var(--card);color:var(--ink);box-shadow:0 3px 0 rgba(88,50,0,.04)}
.ph3.got{padding-right:11px}
.ph3:active{filter:brightness(.97)}
.ph3-pola{position:relative;flex:none;width:34%;padding:4px 4px 10px;background:#fff;box-shadow:0 2px 6px rgba(68,36,5,.2);transform:rotate(-4deg)}
.ph3-pola.s2{transform:rotate(3deg)}
.ph3-pola::before{content:"";position:absolute;top:-5px;left:28%;width:43%;height:12px;background:rgba(230,188,116,.73);transform:rotate(6deg)}
.ph3-pola.s2::before{background:rgba(175,162,215,.73)}
.ph3-pola img{display:block;width:100%;aspect-ratio:1.1;object-fit:cover}
.ph3-cast{display:block;aspect-ratio:1.1;background:#fbe8c6 0 center/900% auto no-repeat}
.ph3-pola.s2 .ph3-cast{background:#ece3f7 center/93% auto no-repeat}
.ph3-plus{position:absolute;right:1px;bottom:1px;width:22px;height:22px;border-radius:50%;background:#fff;color:var(--pri);font-style:normal;font-weight:800;font-size:15px;line-height:22px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.2)}
.ph3-body{flex:1;min-width:0;display:flex;flex-direction:column}
.ph3-body small{font-size:13px;color:var(--ink2)}
.ph3-body b{font-size:17px;margin:3px 0 8px}
.ph3-bars{display:flex;gap:4px;margin-bottom:6px}
.ph3-bars u{flex:1;height:6px;border-radius:3px;background:rgba(127,127,127,.22);text-decoration:none}
.ph3-bars u.on{background:var(--pri)}
.ph3-foot{font-size:13px;color:var(--ink2)}
/* (2.10.1) 얻은 시즌: 사진과 대사를 그 자리에 그대로 보인다(누르는 동작 없음) */
.ph3x{display:block;padding:12px;border-radius:18px;background:var(--card);box-shadow:var(--shadow-sm,0 1px 3px rgba(0,0,0,.08));text-align:left}
.ph3x>small{display:block;font-size:12.5px;color:var(--ink2)}
.ph3x>b{display:block;font-size:16px;margin:2px 0 8px}
.ph3x .ph3-foot{display:block;margin-top:6px}
.ph3-go{position:absolute;right:13px;top:50%;transform:translateY(-50%);font-style:normal;font-size:20px;color:var(--ink3)}
.ph3-back{display:block;margin:12px auto 0;min-height:44px;font-weight:800;text-decoration:none}
@media (max-width:350px){.ph3{gap:10px;padding:12px 28px 12px 9px}.ph3.got{padding-right:9px}.ph3-body b{font-size:15px}.ph3-body small,.ph3-foot{font-size:12px}}

/* L24 · 내장 사전 안내: 13px, 본문 보조색(밝게 · 어둡게 모두 대비 4.5 이상) */
.dict-note{font-size:13px;line-height:1.55;color:var(--ink2);margin:10px 2px 0;word-break:keep-all}

/* 잠자리 꾸미기 */
.bed-row{min-height:56px;gap:12px}
.bed-row img{width:40px;height:40px;object-fit:contain;flex:none}
.bed-none{width:40px;height:40px;flex:none;display:flex;align-items:center;justify-content:center;font-size:22px;color:var(--ink3)}
.bed-row.on{box-shadow:inset 0 0 0 2px var(--pri)}
.bed-row[disabled]{opacity:.55}
.bed-check{width:22px;height:22px;border-radius:50%;background:var(--pri);color:var(--pri-ink);font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none}

/* L23 · 표현 찾기 방식 카드(첫 설정과 설정이 같이 쓴다) */
.mcards{display:flex;flex-direction:column;gap:8px}
.mcard{display:flex;align-items:flex-start;gap:10px;width:100%;min-height:56px;padding:12px;text-align:left;border-radius:14px;border:1px solid var(--line);background:var(--card);color:var(--ink)}
.mcard.on{border-color:var(--pri);box-shadow:inset 0 0 0 1px var(--pri)}
.mcard[disabled]{opacity:.6}
.mcard b{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:15px}
.mcard em{font-style:normal;font-size:11px;font-weight:700;padding:2px 7px;border-radius:99px;background:var(--pri-soft,rgba(120,90,220,.14));color:var(--pri)}
.mcard-note{display:block;font-size:13px;line-height:1.5;color:var(--ink2);margin-top:3px;word-break:keep-all}
.mcard-dot{flex:none;width:18px;height:18px;margin-top:2px;border-radius:50%;border:2px solid var(--ink3)}
.mcard.on .mcard-dot{border-color:var(--pri);background:radial-gradient(circle,var(--pri) 0 45%,transparent 50%)}
.setup-card{display:flex;align-items:center;gap:10px;padding:12px 14px}
.setup-card b{font-size:14px}
.welcome-ex{margin-top:14px;text-align:center}
.welcome-ex .en{font-size:18px;margin:4px 0}

/* 첫 화면: 서재의 인사를 작게(두 선택지가 320×568에서도 먼저 보이게) */
.welcome-stage .study{width:min(100%,calc(27vh * var(--study-aspect,1.5)));margin:2px auto 8px}
.welcome-line{font-size:18px;line-height:1.35;margin:4px 8px 0;letter-spacing:-.02em;word-break:keep-all}
.welcome-ex{margin-top:10px;padding:10px 12px}
@media (max-height:600px){.welcome-stage .study{width:min(100%,calc(24vh * var(--study-aspect,1.5)))}.welcome-ex .tiny{display:none}.welcome-ex .en{font-size:16px;margin:0}.welcome-line{font-size:16px}}

.save-mark{margin:8px 0 0;color:var(--ink3)}
.save-mark.bad{color:var(--bad,#c0392b);font-weight:700}

.btn.two{display:flex;flex-direction:column;align-items:center;gap:1px;line-height:1.25}
.btn.two small{font-size:12px;font-weight:600;opacity:.85}
.setup-level-line{margin:0 0 8px;font-size:14px;align-items:center}

.goal-more{margin-top:6px;font-size:13px;font-weight:700;color:var(--pri)}

/* 1.69.0: 작은 화면 다듬기 */
.pouch-acts{display:flex;gap:8px;flex-basis:100%}
.pouch-acts .btn{flex:1;min-height:44px}
.bed-list{max-height:calc(88vh - 250px);overflow-y:auto}
@media (max-height:600px){.bed-list{max-height:calc(88vh - 232px)}.bed-row{min-height:50px;padding-top:6px;padding-bottom:6px}.bed-row img,.bed-none{width:34px;height:34px}
#welcome .stack{gap:6px;margin-top:8px!important}#welcome .btn.big{min-height:46px;padding-top:8px;padding-bottom:8px}#welcome .tiny{margin-top:6px!important;line-height:1.35}#welcome-keep{margin-top:2px!important}#welcome-later{min-height:44px;padding:4px 14px}.welcome-stage .study{width:min(100%,calc(21vh * var(--study-aspect,1.5)));margin-bottom:4px}.welcome-ex{margin-top:6px;padding:7px 10px}.welcome-ex .ko{display:none}}

.mask-state{min-height:16px;margin-top:6px}
.mask-state.bad{color:var(--bad,#c0392b);font-weight:700}

.pair.lexpick.saved{opacity:.6}

/* L25: 담기 / 담고 학습 두 단추가 한 줄씩에 들어가게 */
.actionbar.two .btn{flex:1;font-size:14px;padding-left:6px;padding-right:6px;white-space:nowrap;letter-spacing:-.02em}
@media (max-width:350px){.actionbar.two{gap:6px}.actionbar.two .btn{font-size:12.5px;letter-spacing:-.04em;padding-left:2px;padding-right:2px}}

/* L28-1 */
.cf-line{display:flex;flex-direction:column}
.cf-lv{color:var(--ink3);margin:-2px 0 4px}
.lex-lower{margin-top:14px}
.lex-lower>summary{font-weight:800;font-size:15px;min-height:44px;display:flex;align-items:center}

/* L25 통합 화면: 오늘의 표현 담기 */
.uhead{display:flex;gap:12px;align-items:center;padding:12px 14px;border-radius:18px;background:var(--pri-soft,rgba(120,90,220,.12));margin-bottom:6px}
.uhead.done{background:rgba(70,170,120,.16)}
.uhead b{font-size:16px;display:block}
.uhead .mascot{flex:none}
.usec{margin-top:14px}
.uhead .short{display:none}
/* (L42 후속) 높이가 짧은 화면: 첫 줄의 예문이 아래 고정 영역 위로 보이게 상단 안내를 줄인다(안내 한 줄 · 작은 잉수 · 좁은 여백). 단추의 터치 크기는 그대로다 */
@media (max-height:620px){.uhead{padding:8px 12px;gap:10px;margin-bottom:2px}.uhead .mascot{width:44px!important;height:44px!important}.uhead b{font-size:15px}.uhead .long{display:none}.uhead .short{display:inline}.uhead #lex-ai-off{margin-top:2px!important}.uview{margin-top:4px}.uview+.usec,.uview~.usec:first-of-type{margin-top:4px}.ai-entry{margin-top:6px}}
.usec-head{align-items:center;gap:8px;margin-bottom:6px}
.ucount{color:var(--pri);font-weight:800}
.ulist{border:1px solid var(--line);border-radius:16px;background:var(--card);overflow:hidden}
.urow{display:flex;align-items:flex-start;gap:8px;padding:10px 8px 10px 10px;border-top:1px solid var(--line)}
.urow:first-child{border-top:0}
.urow.on{background:var(--pri-soft,rgba(120,90,220,.1))}
.ucheck{flex:none;width:44px;height:44px;margin:-6px -4px -6px -8px;display:flex;align-items:center;justify-content:center;background:none;border:0;padding:0}
.ucheck .check{width:22px;height:22px;border-radius:7px;border:2px solid var(--ink3);display:flex;align-items:center;justify-content:center;color:transparent}
.ucheck .check svg{width:16px;height:16px;stroke-width:3}
.urow.on .ucheck .check{background:var(--pri);border-color:var(--pri);color:var(--pri-ink,#fff)}
.urow.saved .ucheck .check{background:rgba(70,170,120,.18);border-color:transparent;color:#2c8a5c}
.umain{min-width:0;cursor:pointer}
.uterm{font-size:16px;display:block;word-break:break-word}
.uko{font-size:13.5px;color:var(--ink2);margin-top:2px}
.utags{margin-top:5px;gap:4px}
.utags .chip{height:22px;font-size:11px;padding:0 7px}
.uex{margin-top:8px;padding-top:8px;border-top:1px dashed var(--line)}
.uex .en{font-size:15px;margin:0}
.uexp{flex:none;width:36px;height:44px;margin:-6px 0;background:none;border:0;color:var(--ink3);font-size:18px}
.sense-btn{flex:none;min-height:36px;white-space:nowrap}
.udone{flex:none;align-self:center}
.ubar{flex-direction:column;gap:8px}
.ubar-info{width:100%;align-items:center;gap:8px;font-size:13.5px}
.ubar .two{width:100%;gap:8px}
.ubar .two .btn{flex:1;font-size:14px;padding-left:6px;padding-right:6px;white-space:nowrap;letter-spacing:-.02em}
@media (max-width:350px){.ubar .two .btn{font-size:12.5px;letter-spacing:-.04em}.uterm{font-size:15px}.sense-btn{padding:0 8px;font-size:12.5px}}

.urow.useq{padding:8px 10px}
.urow.useq .btn{width:100%}

.goal-extra{gap:8px;margin-top:8px}
.goal-extra .btn{flex:1;white-space:nowrap}
.goal-hint{margin-top:6px}

.badge-row{display:flex;align-items:center;gap:10px;padding:6px 0}
.badge-row .ach-badge{width:44px;height:44px;flex:none}

.ex-gap{letter-spacing:.1em;color:var(--pri);font-weight:800;margin:0 2px}

.cta-links{justify-content:center;gap:18px}
@media (max-width:350px){#first-find-chat,#first-examples{font-size:13.5px;letter-spacing:-.03em;padding-left:4px;padding-right:4px}}

.stamp-note{display:flex;align-items:center;gap:5px;margin-top:7px;font-size:13px;font-weight:700;color:var(--acorn-ink,#8a5a00)}
.stamp-note img{width:16px;height:16px}
#saved-count.flash{color:var(--pri);font-weight:800}

.q-alt{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 10px}
.alt-cell{padding:9px 11px;border-radius:12px;background:rgba(127,127,127,.12);min-width:0}
.alt-cell.orig{background:var(--surface,#fff);box-shadow:inset 0 0 0 1.5px var(--ok)}
.alt-text{font-size:17px;font-weight:700;margin-top:2px;overflow-wrap:anywhere;color:var(--ink)}
.finish-nav{display:grid;gap:8px;margin:12px 0 6px}

.urow{flex-wrap:wrap}
.ufoot{flex:0 0 100%;margin-top:8px;padding-left:44px;box-sizing:border-box}
.alt-btn{display:inline-block;min-height:44px;line-height:1.35;padding:6px 12px;border-radius:12px;border:1.5px solid var(--line,rgba(127,127,127,.35));background:transparent;color:var(--pri);font:inherit;font-size:13.5px;font-weight:700;text-align:left;white-space:normal;overflow-wrap:anywhere;cursor:pointer}
.alt-btn:focus-visible{outline:2px solid var(--pri);outline-offset:2px}
.swap-note{margin-top:6px;color:var(--ink2)}

@media (max-width:350px){#more-examples,#more-examples+.grow .btn{font-size:14px;letter-spacing:-.03em;padding-left:6px;padding-right:6px;white-space:nowrap}}

.q-mix{margin:0 0 8px;padding:6px 10px;border-radius:10px;background:rgba(127,127,127,.1);color:var(--ink2);font-weight:700}
`;
