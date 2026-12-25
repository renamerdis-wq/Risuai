// Compare mascot alpha bounds against the received fruit's conservative left edge.
const fs=require('node:fs')
const {chromium}=require('playwright')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium'})
 try{
 const page=await b.newPage({reducedMotion:'reduce'})
 const html=fs.readFileSync('friends.html','utf8').replace(/[.a-zA-Z0-9_/-]+\.webp/g,x=>'data:image/webp;base64,'+fs.readFileSync(x).toString('base64'))
 await page.setContent(html.replace('layer(false)','if(pass===1&&gone<1) window.sample={fx,tilt,a,chew,nibble,gone};return;layer(false)').replace('c.drawImage(bg,0,0)',''))
 await page.waitForSelector('nav button')
 console.log(await page.evaluate(()=>{
 const edge=Array.from({length:9},(_,i)=>{
 c.clearRect(0,0,416,416)
 for(const img of [images[1],images[2],images[3]])c.drawImage(img,i*416,0,416,416,0,0,416,416)
 const d=c.getImageData(0,0,416,416).data
 let max=0
 for(let q=3;q<d.length;q+=4)if(d[q]>=16)max=Math.max(max,(q>>2)%416)
 return max+1
 })
 let gap=[999,999],n=0
 for(let j=0;j<6;j++)for(let i=48;i<=173;i++){
 window.sample=null;draw(i/24,j);if(!window.sample)continue
 const {fx,tilt,a,chew}=window.sample
 // Tilt about (128,230), at most 150 px to the farthest berry pixel.
 for(let r=0;r<2;r++){
 const left=(r?595.2:624)+211.2/256*(fx-9*chew-150*Math.abs(tilt))
 gap[r]=Math.min(gap[r],left-(r?235.2:254.4)-edge[a]*393.6/416)
 }
 n++
 }
 return {gap,n,edge}
 }))
 }finally{await b.close()}
})()
