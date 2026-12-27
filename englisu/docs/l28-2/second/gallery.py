from mine import *
import csv,html
from pathlib import Path
rows=list(csv.reader(open('counts.csv',encoding='utf-8-sig')))
books=rows.pop(0)[5:]
stats=json.load(open('quote-stats.json'))
def totals(ids):return [sum(len(a[i]) for i in ids)]+[sum(stats[i][k] for i in ids) for k in ['quotes','match','eligible']]
print(totals(train),totals(books[10:]))
names='오만과 편견|제인 에어|위대한 유산|폭풍의 언덕|작은 아씨들|바스커빌가의 개|톰 소여의 모험|빨간 머리 앤|미들마치|도리언 그레이의 초상|에마|이성과 감성|설득|오즈의 마법사|브라운 신부의 결백|이상한 나라의 앨리스'.split('|')
links=['<a href="https://www.gutenberg.org/ebooks/'+i+'">'+name+'</a>' for i,name in zip(books,names)]
h="""<!doctype html><html lang=ko><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>잉글리수 · 소설 속 말투</title><style>body{max-width:980px;margin:auto;background:#fffaf1;color:#30253d;font:16px/1.6 system-ui;padding:22px}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,350px),1fr));gap:15px}article{background:white;padding:22px;border:1px solid #eee2d0;border-radius:20px}small,b,a{color:#7148a0}h2{font:bold 26px Georgia;margin:10px 0}p{margin:15px 0 4px}summary{cursor:pointer;color:#7040ae;margin-top:12px}button{border:0;border-radius:24px;background:#67449d;color:white;padding:12px;margin:10px 5px 18px 0;font-weight:bold}button[aria-pressed=false]{background:#eadff8;color:#49296a}mark{background:#ffedbc}footer{padding:20px 0}aside{color:#66586e;font-size:14px;margin-top:12px}</style><b>잉글리수　·　고급 표현 Ⅱ</b><h1>소설 속 말투를 읽는 16가지 표현</h1>고전 소설 대사에서 찾고, 새로 쓴 예문으로 익혀요. 숫자는 발굴용 10편 중 해당 표현이 나온 작품 수와 대사 수예요. 등급은 AI 추정이며 예문과 풀이에 오류가 있을 수 있어요.<br><button aria-pressed=true onclick="show(this,0)">전체 16</button><button aria-pressed=false onclick="show(this,1)">다른 작품에서도 발견 13</button><button aria-pressed=false onclick="show(this,2)">C2 추정 2</button><section>"""
for r,x,t,line in zip(rows,json.load(open('phrases-advanced.json')),json.load(open('tested.json')),open('source.txt')):
 s=x['senses'][0];e=t['en'].replace(t['blank'],'<mark>'+t['blank']+'</mark>',1)
 h+=f"""<article data-v="{r[3]}" data-l="{s['levelHint']}"><small>추정 {s['levelHint']}　·　{r[2]}편 {r[1]}곳</small><h2>{x['display']}</h2><b>{s['ko']}</b><p>{e}</p>{t['ko']}<aside>{line.split('|')[-1]}</aside><details><summary>어느 작품에 나왔을까?</summary>별도 6편 중 {r[4]}편 {r[3]}곳<br>"""+' · '.join(l+' '+c for l,c in zip(links,r[5:]) if int(c))+'</details></article>'
h+='''</section><footer>출처 · Project Gutenberg. 따옴표 안의 구절을 대사로 추정했어요. 같은 철자가 다른 뜻으로 쓰인 경우도 포함돼요. 현대 대화에서의 빈도와 다를 수 있어요.</footer><script>function show(b,n){document.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));document.querySelectorAll('article').forEach(x=>x.hidden=n===1?+x.dataset.v===0:n===2?x.dataset.l!=='C2':false)}</script></html>'''
Path('index.html').write_text(h)
