'use strict';
// The reference image reads the recorded bytes independently of the geometry builder.
const comparison = (() => {
 const el=id=>document.getElementById(id);
 const raw=el('rawCells'),cut=el('cutFace'),panel=el('comparison');
 const raster=document.createElement('canvas'),pixels=raster.getContext('2d');
 let selected=null,view=null;
 function show(open){
  panel.hidden=!open;
  el('scene').classList.toggle('comparing',open);
  el('compare').setAttribute('aria-expanded',String(open));
  el('compare').textContent=open?'Close comparison':'Compare views';
  if(open&&!visible)el('toggle').click();
  dirty=true;
 }
 function reset(){
  show(false);
  el('compare').hidden=true;
  selected=view=null;
 }
 el('compare').onclick=()=>show(panel.hidden);
 el('extent').onchange=()=>{selected=null;dirty=true};
 el('prevFrame').onclick=()=>seek(frame()-1);
 el('nextFrame').onclick=()=>seek(frame()+1);
 el('curlFrame').onclick=()=>seek(144);
 el('slitFrame').onclick=()=>seek(596);
 for(const target of [raw,cut]){
  function inspect(e){
   if(!view)return;
   const {left,right,low,high,base,dx,n,rows}=view;
   const x=left+e.offsetX/target.clientWidth*(right-left);
   const z=high-e.offsetY/(target.clientHeight-19)*(high-low);
   const i=Math.floor((x-X)/dx),j=Math.floor((z-base)/dx);
   if(i<0||i>=n||j<0||j>=rows||z<low)return;
   if(selected?.i===i&&selected.j===j)return;
   selected={i,j};dirty=true;
  }
  target.onpointerdown=target.onpointermove=inspect;
 }
 function draw(clip,f){
  const n=clip.cells,rows=n/8,dx=clip.dx,packed=clip.phase[f];
  if(!packed){reset();return}
  const base=packed[0],full=el('extent').value==='tank';
  const shore=clip.bed.find(([x,z])=>z>=clip.tide);
  const left=full?X:Math.min(X+L-6,Math.max(X,(shore?.[0]??4)-4));
  const right=full?X+L:left+6;
  const low=full?base:Math.max(base,Math.min(base+rows*dx-1.12,clip.tide-.56));
  const high=full?base+rows*dx:low+1.12;
  view={left,right,low,high,base,dx,n,rows};
  el('frameInfo').textContent='Frame '+f+' · '+n+' × '+rows;
  el('prevFrame').disabled=f===0;
  el('nextFrame').disabled=f===clip.frames.length-1;
  el('curlFrame').hidden=!run.demo||clip.frames.length<=144;
  el('slitFrame').hidden=!run.demo||clip.frames.length<=596;
  if(raster.width!==n||raster.height!==rows){raster.width=n;raster.height=rows}
  const image=pixels.createImageData(n,rows);
  let offset=0,value=null;
  for(let k=1;k<packed.length;k++){
   const count=Math.floor(packed[k]/256),byte=packed[k]%256;
   for(let j=0;j<count;j++,offset++){
    const col=Math.floor(offset/rows),row=offset%rows;
    const p=4*((rows-1-row)*n+col),v=byte/255;
    image.data[p]=240-232*v;image.data[p+1]=247-124*v;
    image.data[p+2]=250-113*v;image.data[p+3]=255;
    if(selected&&selected.i===col&&selected.j===row)value=byte;
   }
  }
  pixels.putImageData(image,0,0);
  const {spans,step}=breakerSection(clip,f);
  const xp=selected?X+(selected.i+.5)*dx:null;
  const zp=selected?base+(selected.j+.5)*dx:null;
  const bottom=selected?sample(i=>clip.bed[i][1],xp):null;
  const info=el('cellInfo');
  if(selected){
   const wet=spans.some(([x,b,t])=>Math.abs(x-xp)<step/2&&b<=zp&&zp<=t);
   const state=zp<=bottom?'below bed':wet?'water':'air';
   info.textContent='x '+fmt(xp,3)+' m · z '+fmt(zp,3)+' m · Water '+fmt(100*value/255,1)+'% · Reconstructed centre: '+state;
   if(zp<=bottom+dx)info.textContent+=' · Near or below bed';
   if(zp>bottom+dx&&wet!==(value>=128))info.textContent+=' · Check mismatch';
  }else info.textContent='Cell width '+fmt(dx*1000,1)+' mm · z from '+fmt(low,2)+' to '+fmt(high,2)+' m';
  for(const target of [raw,cut]){
   const {ctx,w,h,line}=canvas(target.id),height=h-19;
   const x=v=>w*(v-left)/(right-left),z=v=>height*(high-v)/(high-low);
   ctx.save();ctx.beginPath();ctx.rect(0,0,w,height);ctx.clip();
   ctx.fillStyle='#f0f7fa';ctx.fillRect(0,0,w,height);
   if(target===raw){
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(raster,x(X),z(base+rows*dx),x(X+L)-x(X),z(base)-z(base+rows*dx));
   }else{
    ctx.fillStyle='#087b89';
    for(const [u,b,t] of spans){
     const a=Math.round(x(u-step/2)*devicePixelRatio)/devicePixelRatio;
     const end=Math.round(x(u+step/2)*devicePixelRatio)/devicePixelRatio;
     ctx.fillRect(a,z(t),end-a,z(b)-z(t));
    }
    line([...clip.bed.map(([u,v])=>[x(u),z(v)]),[x(X+L),height],[x(X),height]],'transparent',1,'#e8dcc8');
   }
   line(clip.bed.map(([u,v])=>[x(u),z(v)]),'#ad742d',1.5);
   if(selected){
    const u=x(xp),v=z(zp);
    ctx.setLineDash([4,3]);
    line([[u,0],[u,height]],'#822352');line([[0,v],[w,v]],'#822352');
    ctx.setLineDash([]);ctx.strokeStyle='#bb225e';ctx.lineWidth=2;
    ctx.strokeRect(u-4,v-4,8,8);
   }
   ctx.restore();
   const ticks=Math.max(2,Math.floor(w/95));
   for(let i=0;i<=ticks;i++){
    const pos=left+i*(right-left)/ticks;
    ctx.textAlign=i===0?'left':i===ticks?'right':'center';
    ctx.fillText(fmt(pos,2)+' m',x(pos),h-4);
   }
  }
 }
 return {show,reset,draw};
})();
