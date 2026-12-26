function draw(ctx,room,sheet,steps,k,tick){
 const p=tick%360, t=p/30, tau=Math.PI*2;
 let i=0,at=0,len=0;
 for(const [id,n] of steps){i=id;len=n;if(p<at+n)break;at+=n}
 const f=(p-at)/len;
 ctx.drawImage(room,0,0,960,640);
 const breathe=(1-Math.cos(tau*(k===2?4:5)*t/12))/2;
 const pulse=Math.sin(f*Math.PI);
 const size=k===2?464:425;
 const h=size+(k===2?9:7)*breathe;
 const w=size-2*breathe;
 const left=(k===2?480:510)-w/2,top=536-h*392/416;
 ctx.drawImage(sheet,416*i,0,416,416,left,top,w,h);
 function spark(x,y,s,a){
 ctx.save();ctx.translate(x,y);ctx.globalAlpha=a;
 const grad=ctx.createRadialGradient(0,0,0,0,0,s*2);grad.addColorStop(0,'#fffec7');grad.addColorStop(1,'rgba(255,204,74,0)');
 ctx.fillStyle=grad;ctx.fillRect(-s*2,-s*2,s*4,s*4);
 ctx.beginPath();ctx.moveTo(0,-s*1.45);
 for(let j=0;j<4;j++){ctx.quadraticCurveTo(0,0,s,0);ctx.rotate(Math.PI/2)}
 ctx.fillStyle='#fffce3';ctx.fill();ctx.restore()
 }
 if(k===1&&i===2)spark(left+112,top+139,11*pulse,pulse);
 if(k===0&&i===5){spark(656,301-f*25,9*pulse,pulse);spark(318,333-f*24,6*pulse,pulse)}
 if(k===2){
 for(let j=0;j<2;j++){
 const z=((t/4+j*.48)%1);
 ctx.save();ctx.translate(332-z*52+6*Math.sin(tau*z),233-103*z);ctx.rotate(-.21+.34*z);ctx.globalAlpha=.8*Math.sin(Math.PI*z);ctx.strokeStyle='#fff4d4';ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=3;
 const r=4+6*z;ctx.beginPath();ctx.moveTo(-r,-r);ctx.lineTo(r,-r);ctx.lineTo(-r,r);ctx.lineTo(r,r);ctx.stroke();ctx.restore();
 }}
}
