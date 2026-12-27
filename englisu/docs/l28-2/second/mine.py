import json,re,collections
a=json.load(open('/tmp/quotes28.json'))
train='1342 1260 1400 768 514 2852 74 45 145 174'.split()
def words(x):return re.findall("[a-z]+(?:'[a-z]+)?",x.lower())
if __name__=='__main__':
 c=collections.defaultdict(collections.Counter)
 for i in train:
  for x in a[i]:
   w=words(x)
   for n in (3,4,5,6):
    for j in range(len(w)-n+1):c[' '.join(w[j:j+n])][i]+=1
 for x in sorted(c,key=lambda t: -sum(c[t].values())):
  if len(c[x])>=3:print(sum(c[x].values()),len(c[x]),x)
