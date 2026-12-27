import json,re,pathlib,random
out=[];sources=[]
for f in sorted(pathlib.Path('/tmp/emobooks').glob('*.txt')):
 s=f.read_text(encoding='utf-8-sig')
 title=re.search('^Title: (.*)',s,re.M)[1]
 s=re.split(r'\*\*\* START OF .*?\*\*\*',s)[-1].split('*** END OF')[0]
 p=[' '.join(x.split()) for x in re.split(r'\n\s*\n',s) if ('“' in x or '"' in x) and 5<=len(x.split())<=90]
 batches=[p[i:i+3] for i in range(0,len(p)-2,3)]
 ix=sorted(random.Random(28).sample(range(len(batches)),min(100,len(batches))))
 for i in ix:out.append(dict(id=f.stem+'-'+str(i),replies=batches[i]))
 sources.append([title,'https://www.gutenberg.org/ebooks/'+f.stem,len(ix)])
json.dump(out,open('/tmp/q170/englisu/emotion-corpus.json','w'))
json.dump(sources,open('sources.json','w'),indent=1)
print(len(out))
