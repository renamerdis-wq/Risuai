import json,pathlib
from html import escape
d=pathlib.Path(__file__).parent
a=json.loads((d/'phrases8.json').read_text())
s={x['id'] for x in json.loads((d/'split8.json').read_text())}
html="""<!doctype html><html lang=ko><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>잉글리수 · 사전 8차</title><style>body{background:#fcf7f1;color:#30263a;font:16px/1.55 system-ui;margin:auto;max-width:680px;padding:16px}header{background:#fcf7f1;position:sticky;top:0;padding:10px 0}input,select{font:inherit;padding:10px;border:1px solid #ddd3ec;border-radius:13px;min-width:0;background:white;color:inherit}div{display:flex;gap:6px}input{flex:1}article{margin:10px 0;background:white;padding:16px;border-radius:18px}b{font-size:21px}small{color:#6742b2}h2,p{margin:6px 0}summary{color:#6542ad;cursor:pointer}em{font-style:normal;background:#eee6ff;padding:2px 6px;border-radius:7px}</style><header><h2>🐿️ 구동사 노트 <small id=num></small></h2><div><input id=q placeholder="표현 · 활용형 · 뜻 검색" aria-label="검색"><select id=filter aria-label="범위"><option value="">전체</option><option value=b>추가 60개</option><option value=a>첫 40개</option><option value=s>분리형</option></select></div></header>"""
for i,(e,row) in enumerate(zip(a,(d/'source.txt').read_text().splitlines())):
 name,past,l,k,en=row.split('|')
 forms=e['patterns'][0]['t'][0]['oneOf']
 split=e['id'] in s
 html+=f"""<article data-g="{'a' if i<40 else 'b'}{'s' if split else ''}"><small>{i+1:02} · 추정 {l} {'· 분리형 연습' if split else ''}</small><br><b>{name}</b><p>{k.replace('/',' · ')}</p><p>{escape(en)}</p><details><summary>활용형 보기</summary>{' · '.join(v+' '+name.split()[1] for v in forms)}"""
 if split:html+=f"<p>{forms[0]} <em>it / them</em> {name.split()[1]}</p>"
 html+='</details></article>'
html+="""<script>const q=document.querySelector('#q'),f=document.querySelector('select');function run(){let n=0;for(let a of document.querySelectorAll('article')){a.hidden=!(a.dataset.g.includes(f.value)&&a.textContent.toLowerCase().includes(q.value.trim().toLowerCase()));if(!a.hidden)n++}document.querySelector('#num').textContent=n+' / 100'}q.oninput=f.onchange=run;run()</script></html>"""
(d/'L8-100.html').write_text(html)
