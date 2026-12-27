import collections,json
a=json.load(open('report28.json'))
for plus in [False,True]:
 for lv in ['C1','C2']:
  b=[x for x in a if x['plus']==plus and x['level']==lv]
  for g in [b[:290],b[290:],b]:
   print(plus,lv,len(g),*[ (sum(bool(x[k])for x in g),sum(len(x[k]) for x in g)) for k in ['before','after']],sum(bool(set(x['before'])-set(x['after'])) for x in g),sum(bool(x['after']+x['la']) for x in g))
  if not plus:print(collections.Counter(w for x in b for w,e in x['new']))
