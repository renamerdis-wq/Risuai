const sharp=require('sharp'),fs=require('fs')
const anchors={
hug:[[211,386],[633,386],[1053,386],[215,805],[633,805],[1053,805],[215,1223],[629,1223],[1050,1223]],
pat:[[218,381],[626,381],[1034,381],[218,798],[626,798],[1034,798],[218,1216],[626,1216],[1034,1216]],
poke:[[207,386],[608,386],[1011,386],[207,805],[608,805],[1011,805],[207,1224],[608,1224],[1011,1224]],
tail:[[201,382],[594,382],[985,382],[201,799],[594,799],[985,799],[201,1218],[594,1218],[985,1218]]}
async function build(){for(let [name,a] of Object.entries(anchors)){
let layers=[]
for(let i=0;i<9;i++){let left=i%3*418,top=Math.floor(i/3)*418;
const dx=198+left-a[i][0],dy=393+top-a[i][1];
let input=await sharp('art/'+name+'.png').extract({left:left+Math.max(0,-dx),top:top+Math.max(0,-dy),width:Math.min(418+Math.min(0,dx),416-Math.max(0,dx)),height:416-dy}).png().toBuffer()
let cell=await sharp({create:{width:416,height:416,channels:4,background:'#00000000'}}).composite([{input,left:Math.max(0,dx),top:dy}]).png().toBuffer()
layers.push({input:cell,left:i*416,top:0})}
await sharp({create:{width:3744,height:416,channels:4,background:'#00000000'}}).composite(layers).webp({quality:91,alphaQuality:100}).toFile('app/'+name+'.webp')}}
build()
