import json,html,re
from pathlib import Path
h="""<!doctype html><html lang=ko><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>잉글리수 · 장면을 읽는 영어</title><style>*{box-sizing:border-box}body{background:#faf6ee;color:#342539;max-width:1050px;margin:0 auto;padding:28px 5%;font:16px/1.6 system-ui;word-break:keep-all}h1{letter-spacing:-1.5px;line-height:1.25}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:15px}article{background:#fff;border-radius:20px;padding:21px;border-top:5px solid var(--c);box-shadow:0 4px 14px #563a2808}h2{font: bold 25px Georgia;letter-spacing:-.4px;margin:14px 0 5px;overflow-wrap:anywhere}small,b{color:var(--c)}p{margin:15px 0 4px}aside{font-size:14px;color:#736378;margin-top:14px}button{border:0;border-radius:25px;padding:12px;background:#ece4d8;color:#423042;font-weight:700;cursor:pointer}button[aria-pressed=true]{background:#473050;color:white}nav{display:flex;gap:6px;flex-wrap:wrap;margin:22px 0}mark{background:#ffeab5}details{border-top:1px solid #eee3d8;margin-top:15px;padding-top:10px}summary{cursor:pointer;font-weight:600;color:var(--c)}footer{margin-top:24px;color:#716474;font-size:14px}</style><header>잉글리수　/　표현 수첩　03<h1>장면을 읽는 영어</h1>표정 하나, 마법의 대가, 수상한 대답까지. 빈칸을 먼저 풀고 뜻과 장면을 펼쳐 보세요.</header><nav>"""
names={'romance':'로맨스','fantasy':'판타지','mystery':'미스터리'}
for i,(tag,name) in enumerate(zip(['all',*names],['전체 25','로맨스 8','판타지 8','미스터리 9'])):
 h+=f'<button aria-pressed="{str(i==0).lower()}" data-tag="{tag}">{name}</button>'
h+='</nav><main>'
for i,(d,x) in enumerate(zip(json.load(open('third.json')),json.load(open('third-tested.json')))):
 s=d['senses'][0];g=d['tags'][0];c={'romance':'#a03556','fantasy':'#6644a8','mystery':'#236457'}[g]
 a,b=re.split(r"\b"+x['blank']+r"\b",x['en'],1)
 h+=f"""<article data-kind="{g}" style="--c:{c}"><small>{i+1:02}　{names[g]} · 추정 {s['levelHint']}</small><p>{a}<mark>　　　　</mark>{b}</p>{x['ko']}<details><summary>표현과 뉘앙스 보기</summary><h2>{d['display']}</h2><b>{s['ko']}</b><p>{a}<mark>{x['blank']}</mark>{b}</p><aside>{x['note']}</aside></details></article>"""
h+="""</main><footer>AI로 만든 창작 예문과 풀이입니다. 난도는 편집상 추정이며 문맥에 따라 해석이 달라질 수 있어요.</footer><script>document.querySelectorAll('button').forEach(b=>b.onclick=()=>{document.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));document.querySelectorAll('article').forEach(x=>x.hidden=b.dataset.tag!='all'&&x.dataset.kind!=b.dataset.tag)})</script></html>"""
Path('index.html').write_text(h)
