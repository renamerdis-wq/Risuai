import json,re
from pathlib import Path
D=[];T=[]
for i,line in enumerate(Path('source.txt').read_text().splitlines()):
 l,p,k,e,h,n,note=line.split('|')
 ts=[];ds=[];mask=[]
 for j,t in enumerate(p.split()):
  if t.startswith('*'):mask=[j];t=t[1:]
  ds.append({'@':"one's",'%':'someone'}.get(t,t.split('/')[0]))
  v={'@':'my/your/his/her/our/their','%':'me/you/him/her/us/them'}.get(t,t).split('/')
  ts.append(v[0] if len(v)==1 else {'oneOf':v})
 d=' '.join(ds);id='en.'+re.sub('[^a-z]+','_',d)
 patterns=[dict(t=ts,mask=mask,sense='main',auto=False)]
 if p.count('@')==2:patterns=[dict(t=[v if t=='@' else a for t,a in zip(p.split(),ts)],mask=mask,sense='main',auto=False) for v in ts[1]['oneOf']]
 if i==0:d="one's voice cracks"
 if i==1:d="the corner of one's mouth twitches"
 D.append(dict(id=id,display=d,revision=1,senses=[dict(id='main',ko=k,levelHint=l)],patterns=patterns,tags=[['romance','fantasy','mystery'][min(2,i//8)]]))
 T.append(dict(id=id,en=e,ko=h,negative=n,note=note))
for f,x in [('third',D),('third-examples',T)]:Path(f+'.json').write_text(json.dumps(x,ensure_ascii=False,indent=2))
