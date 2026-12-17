'use strict';
const el=id=>document.getElementById(id);
let clip,index=0,playing=false,cut=false,last=0,position=0,request=0;
function show(i){
 if(!clip)return;
 index=Math.max(0,Math.min(clip.frames.length-1,Math.round(i)));
 el('seek').value=index;
 el('time').textContent=(index/clip.fps).toFixed(3)+' / '+((clip.frames.length-1)/clip.fps).toFixed(2)+' s';
 const count=clip.diagnostics[index][2];
 el('state').textContent=count+' columns with 3+ crossings';
 paintBreaker(el('view'),clip,index,cut);
}
function play(on){
 playing=on;
 if(on&&index===clip.frames.length-1)show(0);
 position=index;last=performance.now();
 el('play').textContent=on?'Pause':'Play';
}
function load(){
 play(false);
 const id=++request,script=document.createElement('script');
 script.src=el('case').value+'.js';
 script.onload=()=>{
  if(id!==request)return;
  clip=window.breakerClip;
  el('settings').textContent=(clip.dx*1000).toFixed(2)+' mm cells · '+clip.amplitude+' m pulse · '+Math.round(clip.slope*100)+'% slope · '+clip.fps+' Hz';
  el('seek').max=clip.frames.length-1;
  show(.83333*clip.fps);
  window.dispatchEvent(new Event('clipready'));
 };
 script.onerror=()=>{if(id===request)el('state').textContent='Recording missing. Run detailed/run.py and refresh.'};
 document.head.append(script);
}
el('case').onchange=load;
el('play').onclick=()=>play(!playing);
el('start').onclick=()=>{show(0);play(true)};
el('side').onclick=()=>{cut=!cut;el('side').textContent=cut?'Orbit view':'Cross-section';show(index)};
el('seek').oninput=e=>{play(false);show(+e.target.value)};
window.onresize=()=>show(index);
window.onkeydown=e=>{
 if(!clip||['INPUT','SELECT'].includes(e.target.tagName))return;
 if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();play(false);show(index+(e.key==='ArrowLeft'?-1:1))}
};
el('export').onclick=()=>{
 const rows=['time_s,x0_m,z0_m,x1_m,z1_m,u_m_s,w_m_s'];
 clip.frames.forEach((a,j)=>{for(let i=0;i<a.length;i+=6)rows.push([j/clip.fps,...a.slice(i,i+6)].join(','))});
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));
 link.download='interface.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
};
function tick(now){
 if(playing){
  position+=Math.max(0,now-last)/1000*clip.fps*Number(el('rate').value);
  if(position>=clip.frames.length){
   if(el('loop').checked)position%=clip.frames.length;
   else{show(clip.frames.length-1);play(false)}
  }
  if(Math.floor(position)!==index)show(Math.floor(position));
 }
 last=now;requestAnimationFrame(tick);
}
if(location.search.includes('side=1')){cut=true;el('side').textContent='Orbit view'}
load();requestAnimationFrame(tick);



