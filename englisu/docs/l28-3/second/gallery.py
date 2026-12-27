import json,re,zipfile,glob
from pathlib import Path
h="""<!doctype html><html lang=ko><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>잉글리수 · 말하지 않은 마음</title><style>body{margin:auto;max-width:960px;padding:24px 5%;background:#faf6ed;color:#322938;font:16px/1.6 system-ui;word-break:keep-all}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:16px}article{padding:22px;background:white;border-radius:20px}button,summary{cursor:pointer}button{padding:12px;border-radius:22px;background:#ede4da;border:0;color:#332939}button[aria-pressed=true]{background:#644295;color:white}nav{margin:20px 0}small,summary,b{color:#654195}mark{background:#ffe6ae}summary{padding-top:12px}h2{margin:12px 0 0;font: bold 26px Georgia}</style><b>잉글리수　·　L28-3 Ⅱ</b><h1>말하지 않은 마음</h1>원문에서 강조한 낱말의 뜻을 떠올린 뒤 카드를 펼쳐 보세요.<nav><button aria-pressed=true>전체 32</button> <button>C1 · 13</button> <button>C2 · 19</button></nav><main>"""
extra={w:f"<hr><b>다른 장면에서는</b><p>{en}</p>{ko}<p>{note}</p>" for w,en,ko,note in json.load(open("contrasts.json"))}
for x,e in zip(json.load(open('words-l28.json')),json.load(open('examples.json'))):
 s,c=re.subn(r"\b("+'|'.join(x['forms'])+r")\b",r'<mark>\1</mark>',e['en'],flags=re.I)
 assert c==1
 h+=f"""<article data-l="{x['level']}"><small>추정 {x['level']}　·　{dict(adj='형용사',adv='부사',noun='명사',verb='동사')[x['pos']]}</small><p>{s}</p><details><summary>뜻과 번역 보기</summary><h2>{x['lemma']}</h2><b>{x['senses'][0]['ko']}</b><p>{e['ko']}</p>{extra.get(x['lemma'],'')}</details></article>"""
Path('index.html').write_text(h+"""</main><p>AI 작성 예문과 풀이입니다. 수준은 내부 추정이며 문맥에 따라 뜻이 달라질 수 있어요.</p><script>document.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{document.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));document.querySelectorAll('article').forEach(x=>x.hidden=i>0&&x.dataset.l!='C'+i)})</script></html>""")
with zipfile.ZipFile('../L28-emotion.zip','w',8) as z:
 for f in glob.glob('*'):z.write(f)
