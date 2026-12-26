const fs=require('fs'),names=['pat','poke','tail','hug'],uri=p=>'data:image/webp;base64,'+fs.readFileSync(p).toString('base64'),files=Object.fromEntries(names.map(n=>[n,'app/'+n+'.webp']))
let s=fs.readFileSync('index.html','utf8').replace('FILES',JSON.stringify(files));fs.writeFileSync('index.html',s)
for(let file of [...Object.values(files),'picnic.webp'])s=s.replace(file,uri(file))
fs.writeFileSync('../StrawberryTouch.html',s.replace(' src="app/motion.js">','>'+fs.readFileSync('app/motion.js','utf8')))
