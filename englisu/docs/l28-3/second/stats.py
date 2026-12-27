import json,collections
a=json.load(open('emo-results.json'))
for lv in ['C1','C2']:
 for n in [17,18,19]:
  b=[x for x in a if x['level']==lv and min(x['n'],17)==17 and (x['n']==n if n>=18 else x['n']<=17)] if n>=18 else [x for x in a if x['level']==lv and x['n']<=17]
  print(lv,n,len(b),*[(sum(bool(x[k])for x in b),sum(len(x[k])for x in b)) for k in ['original','before','after']],sum(bool(x['after']+x['low']) for x in b),collections.Counter(w for x in b for w,e in x['hits']))
