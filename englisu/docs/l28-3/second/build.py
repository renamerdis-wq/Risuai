import json
d=[];t=[]
for line in open('words.txt'):
 a,k,e,h=line.strip().split('|');l,p,*v=a.split()
 d.append(dict(id='w.'+v[0],lemma=v[0],forms=v,pos=p,revision=1,auto=False,level='C'+l,senses=[dict(id='main',ko=k)],source='original',review='draft'))
 t.append(dict(id='w.'+v[0],en=e,ko=h))
for n,x in [('words-l28',d),('examples',t)]:json.dump(x,open(n+'.json','w'),ensure_ascii=False,indent=2)
