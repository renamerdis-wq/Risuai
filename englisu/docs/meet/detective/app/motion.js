function detectiveTouch(canvas,images,notify=()=>{},reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches){
 const g=canvas.getContext('2d'),events=new AbortController(),watch=(el,e,fn)=>el.addEventListener(e,fn,{signal:events.signal});
 const seq={
 poke:[[0,75],[1,145],[2,110],[3,95],[4,240],[5,255],[6,220],[7,100],[8,310]],
 tail:[[1,150],[2,180],[3,220],[4,160],[5,680],[4,115],[3,100],[6,315],[7,400],[8,260]],
 hug:[[0,240],[1,310],[2,490],[3,180],[4,220],[5,1200],[6,420],[7,240],[8,260]],
 pat:[[1,130],[2,140],[3,100],[4,95],[5,300],[4,95],[3,100],[2,110],[6,95],[7,100],[8,340],[7,110],[6,110],[2,260],[1,140]]};
 const lines={poke:{1:'응?',4:'으읍!',6:'볼에 지문 남았어!'},tail:{2:'응?!',5:'꼬리를 톡 친 범인은…',6:'찾았다, 너지!'},hug:{0:'수사는 잠깐 쉬고…',2:'이리 와!',5:'꼬오옥…',6:'따뜻해…'},pat:{1:'으응…',2:'헤헤, 좋아…'}};
 let timer,pointer=null,mode='',wait=false,index=0,pos=0,target=0,drag=false;
 function draw(k,i){g.clearRect(0,0,416,416);g.drawImage(images[k],416*i,0,416,416,0,0,416,416);index=i}
 function idle(){clearTimeout(timer);mode='';pointer=null;drag=wait=false;draw('pat',0);notify('',0,'또 같이 놀자!')}
 function play(k,hold=false){
 if(mode||!seq[k])return;mode=k;
 const list=reduced()?[[{pat:2,poke:5,hug:5,tail:5}[k],1450]]:seq[k];
 function step(j){if(j===list.length)return idle();const [i,ms]=list[j];draw(k,i);notify(k,i,lines[k][i]);timer=setTimeout(()=>{if(k==='hug'&&i===5&&hold&&pointer!==null)wait=()=>step(j+1);else step(j+1)},ms)}
 step(0)}
 function follow(){let aim=pointer===null?0:target;pos+=Math.sign(aim-pos);draw('pat',[5,4,3,2,6,7,8][pos+3]);if(pointer===null&&!pos){timer=setTimeout(()=>{draw('pat',1);timer=setTimeout(idle,130)},200)}else timer=setTimeout(follow,68)}
 let startX,startY,x,y;
 watch(canvas,'pointerdown',e=>{
 if(mode||pointer!==null||e.button!==0)return;
 let r=canvas.getBoundingClientRect();startX=e.clientX;startY=e.clientY;x=(startX-r.left)/r.width;y=(startY-r.top)/r.height;
 pointer=e.pointerId;canvas.setPointerCapture(pointer);timer=setTimeout(()=>play('hug',true),600)});
 watch(canvas,'pointermove',e=>{
 if(e.pointerId!==pointer||mode&&!drag)return;let dx=Math.abs(e.clientX-startX),dy=Math.abs(e.clientY-startY);
 if(!drag&&dy>16&&dy>dx)return idle();
 if(dx>10)clearPending();
 function clearPending(){if(!drag)clearTimeout(timer)}
 if(y>.54||x>.77||(!drag&&dx<20))return;
 let r=canvas.getBoundingClientRect();target=Math.round(Math.max(-3,Math.min(3,((e.clientX-r.left)/r.width-.47)*10)));
 if(!drag){if(reduced())return play('pat');drag=true;mode='pat';pos=0;draw('pat',1);notify('pat',1,'손이 포근해…');timer=setTimeout(follow,115)}
 });
 function release(e){if(e.pointerId!==pointer)return;pointer=null;if(wait){const resume=wait;wait=false;resume();return}if(mode)return;clearTimeout(timer);
 if(e.type!=='pointerup'||Math.hypot(e.clientX-startX,e.clientY-startY)>19)return;
 play(x>.735&&y>.20&&y<.82?'tail':x<.43&&y>.31&&y<.58?'poke':'pat')}
 for(let t of ['pointerup','pointercancel','lostpointercapture'])watch(canvas,t,release);
 watch(canvas,'contextmenu',e=>e.preventDefault());watch(window,'blur',idle);watch(document,'visibilitychange',()=>{if(document.hidden)idle()});
 draw('pat',0);return {play:k=>{if(pointer===null)play(k)},reset:idle,dispose(){events.abort();clearTimeout(timer);pointer=null},state:()=>[mode,index],seq,lines}
}
