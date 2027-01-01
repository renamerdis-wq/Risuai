import json
lines=open('log').readlines()
for w in ['320','390']:
 d={l.split()[1]:json.loads(l.split(' ',2)[2]) for l in lines if l.startswith(w+' ') and '{"v"' in l}
 for key in ['insertSpace','firstEnter']:
  assert d[key]['v']==['holding','out'] and d[key]['focus']==1
 assert d['doubleSpace']['v']==['holding',''] and d['back']['focus']==0
 assert d['resume']['v']==['hol',''] and d['restart']['v']==['','']
 for key in ['fold','unfold','wrongEnter']:
  assert d[key]['v']==['holding','ot']
 for key in ['firstEnter','wrongEnter','threeFilled','insertSpace']:
  assert d[key]['reviews']==d[key]['nut']==d[key]['tries']==0
 for key in ['lastEnter','reload','afterCorrection','reveal','practice','done','threeResult']:
  assert d[key]['reviews']==1 and d[key]['nut']==21
 assert d['threeFilled']['v']==['looking','forward','to']
 assert not any(x['wide'] for x in d.values())
 print(w,len(d),'OK')
