from pathlib import Path
import re,json,sys
data={}
for f in Path(sys.argv[1]).glob('*.txt'):
 s=f.read_text(encoding='utf-8-sig')
 title=re.search('^Title: (.*)',s,re.M)[1]
 s=re.split(r'\*\*\* START OF .*?\*\*\*',s)[-1].split('*** END OF')[0]
 q=re.findall(r'“([^“”]{3,1800})”' if s.count('“')>100 else r'"([^"]{3,1800})"',s)
 q=[' '.join(x.replace('’',"'").split()) for x in q if '\n\n' not in x]
 data[f.stem]=q
 print(f.stem,title,len(q))
Path('/tmp/quotes28.json').write_text(json.dumps(data))
