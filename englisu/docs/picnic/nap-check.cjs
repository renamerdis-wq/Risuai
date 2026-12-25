// Run from docs/picnic with Playwright and Chromium installed.
const { chromium } = require('playwright')
const fs = require('node:fs')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME || '/usr/bin/chromium'})
 try{
 const page=await browser.newPage({reducedMotion:'reduce'})
 await page.setContent(fs.readFileSync('nap.html','utf8').replace(/[.a-zA-Z0-9_/-]+\.webp/g,x=>'data:image/webp;base64,'+fs.readFileSync(x).toString('base64')))
 console.log(await page.evaluate(async()=>{
  await ready
  const a=document.createElement('canvas')
  a.width=960;a.height=640
  const m=a.getContext('2d',{willReadFrequently:true})
  // Bounds at alpha >= 16, including blanket and dream overlay.
  function bounds(layer,t,j,b,r){
   m.clearRect(0,0,960,640);paint(m,t,j,b,r,layer)
   const d=m.getImageData(480,240,360,330).data
   let lo=840,hi=0
   for(let i=3;i<d.length;i+=4)if(d[i]>=16){
    const x=480+((i>>2)%360);lo=Math.min(lo,x);hi=Math.max(hi,x)
   }
   return [lo,hi]
  }
  const results=[]
  for(const r of [false,true]){
   let room=999,margin=[999,999,999,999],left=999
   for(let f=0;f<144;f++){
    const t=f/12
    const su=margin.map((_,b)=>bounds('su',t,0,b,r)[1])
    for(let j=0;j<6;j++){
     const [l,h]=bounds('pal',t,j,0,r)
     left=Math.min(l,left);room=Math.min(room,822-h-1)
     su.forEach((x,b)=>margin[b]=Math.min(margin[b],l-x-1))
    }
   }
   results.push({r,margin,room:r?room:null,left})
  }
  return results
 }))
 }finally{await browser.close()}
})()
