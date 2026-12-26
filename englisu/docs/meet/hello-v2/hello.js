const times=[0,200,400,600,800,1067,1300,1833,2033]
const path=[[0,-203,218],[80,-158,156],[150,-141,138],[200,-139,138],[200,-126,119],[290,-125,119],[360,-106,106],[400,-83,88],[400,-64,53],[470,-30,36],[520,-5,39],[600,37,71],[600,48,66],[680,62,66],[800,70,66],[800,103.4,44],[2200,103.4,44]]
function paint(t){
 const el=document.querySelector('.hi i');if(!el)return
 const i=times.findLastIndex(a=>a<=t),k=path.findLastIndex(a=>a[0]<=t),a=path[k],b=path[k+1]||a,u=(t-a[0])/(b[0]-a[0]||1)
 el.style.left=(a[1]+u*(b[1]-a[1]))/4.4+'%'
 el.style.top=(a[2]+u*(b[2]-a[2]))/2.933333+'%'
 el.style.bottom='auto';el.style.visibility='visible'
 el.style.backgroundPosition=i*12.5+'% 0'
 if(el.dataset.frame!=i+1)el.dataset.frame=i+1
 document.querySelector('.hi b').style.opacity=i>=7?1:0
}
function hello(){
 const el=document.querySelector('.hi i')
 if(greeted||matchMedia('(prefers-reduced-motion:reduce)').matches){paint(2200);return}
 greeted=true
 const pic=new Image();pic.src=art.welcome
 pic.decode().then(()=>{let start;function move(t){if(!el.isConnected)return;start??=t;paint(t-start);if(t-start<2033)requestAnimationFrame(move)}requestAnimationFrame(move)}).catch(()=>paint(2200))
}
