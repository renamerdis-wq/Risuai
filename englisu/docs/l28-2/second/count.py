from mine import *
import csv
test='158 161 105 55 204 19033'.split()
books=train+test
rows=[]
dialog={i:[] for i in books}
for x in json.load(open('phrases-advanced.json')):
 p=x['display'].lower()
 counts=[]
 for i in books:
  q=[s for s in a[i] if ' '+p+' ' in ' '+' '.join(words(s))+' ']
  counts.append(len(q));dialog[i].extend(q)
  if p in ['out of the question','for my part','at all events','far be it from me','depend upon it']:
   for s in q:
    j=s.lower().find(p);print(p,i,s[max(0,j-25):j+len(p)+24])
 rows.append([p,sum(counts[:10]),sum(bool(y) for y in counts[:10]),sum(counts[10:]),sum(bool(y) for y in counts[10:]),*counts])
with open('counts.csv','w',encoding='utf-8-sig') as f:
 w=csv.writer(f);w.writerow(['표현','발굴대사','발굴작품','검증대사','검증작품',*books]);w.writerows(rows)
json.dump({k:list(set(v)) for k,v in dialog.items()},open('/tmp/q170/englisu/quotesB.json','w'))
