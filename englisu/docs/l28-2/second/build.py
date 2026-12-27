import json,html,re
from pathlib import Path
D=[];T=[];H=''
for line in Path('input.txt').read_text().splitlines():
 l,p,k,e,h,n=line.split('|')
 tokens=p.split();ts=[];ds=[]
 m=None
 for i,t in enumerate(tokens):
  if t.startswith('*'):m=i;t=t[1:]
  ds.append({'@':"one's",'@self':'oneself'}.get(t,t.split('/')[0]))
  v={'@':'my/your/his/her/our/their','@self':'myself/yourself/himself/herself/ourselves/yourselves/themselves'}.get(t,t).split('/')
  ts.append(v[0] if len(v)==1 else {'oneOf':v})
 assert m is not None
 d=' '.join(ds);id='en.'+re.sub('[^a-z]+','_',d)
 if d=='i dare say':d='I dare say'
 D.append(dict(id=id,display=d,revision=1,senses=[dict(id='main',ko=k,levelHint='C'+l)],patterns=[dict(t=ts,mask=[m],sense='main',auto=False)],tags=['narrative']))
 T.append(dict(id=id,en=e,ko=h,negative=n))
 H+=f'<article><small>추정 C{l}</small><h2>{d}</h2><b>{k}</b><p>{html.escape(e)}</p>{h}</article>'
for f,x in [('phrases-advanced',D),('examples',T)]:Path(f+'.json').write_text(json.dumps(x,ensure_ascii=False,indent=2))
Path('index.html').write_text("""<!doctype html><html lang=ko><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>잉글리수 고급 표현 16</title><style>body{max-width:1020px;margin:auto;background:#fbf6ef;color:#372c3b;font:16px/1.6 system-ui;padding:20px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px}article{background:white;padding:21px;border-radius:19px}small,b{color:#7046ae}h2{font: bold 24px Georgia;margin:10px 0}p{margin:18px 0 4px;color:#423055}</style><b>잉글리수　/　L28-2 Ⅱ</b><h1>말 사이에 숨은 마음</h1>고급 표현 16개 · AI 작성 초안 · 수준은 편집상 추정이며 문맥에 따라 뜻이 달라질 수 있어요.<hr><main>"""+H+'</main></html>')
for x in D:
 p=x['patterns'][0]
 if x['display']=='for my part':p['notNext']=['in']
 if x['display']=='out of the question':x['senses'][0]['ko']='도저히 불가능한 / (leave·put과 함께) 논외로 하고'
Path('phrases-advanced.json').write_text(json.dumps(D,ensure_ascii=False,indent=2))
