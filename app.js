"use strict";
const $=id=>document.getElementById(id),fields=['mode','H','T','tide','reef','angle','seed','count','lull'];
let c,p,run,ref,trace,seconds=13,playing=false,gauge=8,dirty=true,visible=true;
const fmt=(x,n=2)=>x.toFixed(n);
const hz=()=>run?.clip?.fps||100;
const endTime=()=>run?.clip?(run.clip.frames.length-1)/hz():20;
const frame=()=>Math.round(seconds*hz());
const at=(i,f)=>run?run.frames[f][i]:p.eta(i,f/100);
function validate(v){
 const base=preset(v.name);
 if(!Array.from($('preset').options).some(o=>o.value===v.name)||
 !['Regular','Sets','Spectrum','Pair'].includes(v.mode)||
 !Array.isArray(v.bed)||v.bed.length!==401||!v.bed.every(z=>Number.isFinite(z)&&z>=-1&&z<=.6)||
 !Array.isArray(v.gauges)||!v.gauges.length||v.gauges.length>100||!v.gauges.every(x=>Number.isFinite(x)&&x>X&&x<X+L)||
 !['version','duration','rate','g'].every(k=>v[k]===base[k])||!Number.isFinite(v.phase)||
 !fields.slice(1).every(k=>Number.isFinite(v[k])&&v[k]>=+$(k).min&&v[k]<=+$(k).max)||
 !Number.isInteger(v.count)||!Number.isInteger(v.seed)||v.tide-v.bed[0]<.01)
 throw Error('Invalid case or input. Check ranges and keep the generator submerged.');
}
function apply(v,solveTank=false){
 try{
  validate(v);
  const next=profile(v),start=performance.now(),result=solveTank==="swash"?solveSwash(v):solveTank?solve(v):null;
  clearTrain();
  c=v;p=next;run=result;playing=false;
  $('message').textContent=run?'20 s computed in '+fmt(performance.now()-start,0)+' ms · 800 cells · '+(run.shore?'adaptive step · 1D flow':'Δt 5 ms'):'';
  const baseline=preset(c.name);
  ref=Object.keys(baseline).every(k=>JSON.stringify(c[k])===JSON.stringify(baseline[k]))?lab[c.name]:null;
  $('preset').value=c.name;
  $('title').textContent=$('preset').selectedOptions[0].textContent;
  $('badge').textContent=run?.shore?'Beach flow · shallow water':run?'Linear tank · 2D section':'Linear preview · no overturning';
  $('sea').hidden=(!!run&&!run.shore)||!visible;
  $('toggle').disabled=!!run&&!run.shore;
  $('gauge').replaceChildren(...c.gauges.map((x,i)=>new Option('WG '+(i+1)+' · '+x+' m',i)));
  gauge=Math.min(gauge,c.gauges.length-1);$('gauge').value=gauge;
  $('heightLabel').textContent=c.mode==='Spectrum'?'Significant H · m':'Wave height · m';
  $('periodLabel').textContent=c.mode==='Spectrum'?'Peak period · s':'Period · s';
  $('seed').disabled=c.mode!=='Spectrum';
  $('count').disabled=$('lull').disabled=c.mode!=='Sets';
  $('signal').textContent=({Sets:'Set onset interval '+fmt(c.count*c.T+c.lull)+' s',Spectrum:'32 JONSWAP components',Pair:'Second wave 0.052 m at 1.0 s',Regular:'Trough to crest · 2-period startup'})[c.mode];
  const criterion=c.mode==='Spectrum'?'Significant height':c.mode==='Pair'?'Combined envelope':'Wave height';
  $('breaking').textContent=criterion+' / depth = 0.78 · '+(p.breaker==null?'No crossing':'Estimated breaking at '+fmt(p.breaker)+' m');
  if(!run&&p.stop<401)$('message').textContent='Preview stops at the first depth limit, dry bed or turning point. Flat water beyond it is a placeholder.';
  record();return true;
 }catch(e){$('message').textContent=e.message;return false}
 finally{
  fields.forEach(k=>$(k).value=c[k]);
  $('lambda').value=fmt(wave(c.T,c.tide-c.bed[0],c.g).lambda,5);
 }
}
function series(j){
 return run?run.traces[j]:Array.from({length:2001},(_,f)=>sample(i=>at(i,f),c.gauges[j]));
}
function record(){
 const x=c.gauges[gauge],i=Math.round((x-X)*400/L),w=p.nodes[i];
 $('local').textContent='WG '+(gauge+1)+'  /  depth '+fmt(c.tide-p.bed[i],3)+' m'+(w&&!run?.shore&&!run?.clip?'  /  local λ '+fmt(w.lambda)+' m':'')+(!run&&i>=p.stop?'  /  prediction suppressed':'');
 trace=series(gauge);
 $('legend').innerHTML='<span style="color:#087e83">━ WaveSim</span>'+(ref?'<span style="color:#bd5815">━ Lab mean ± uncertainty</span><span style="color:#7556be">━ Published iVoF A</span>':'');
 $('stats').textContent=ref?'Aalborg · unedited case · common 100 Hz clock':'Simulated trace · 100 Hz';
 dirty=true;
}
function canvas(id){
 const el=$(id),w=el.clientWidth,h=el.clientHeight,d=devicePixelRatio;
 if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
 const ctx=el.getContext('2d');ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
 ctx.font='11px system-ui';ctx.fillStyle='#557282';
 function line(points,color,width=1,fill=null){
  ctx.beginPath();
  for(const [x,y] of points)ctx.lineTo(x,y);
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
 }
 return {ctx,w,h,line};
}
function section(f){
 const {ctx,w,h,line}=canvas('slice'),a=42,b=w-15,dx=(b-a)/400;
 const low=Math.min(...p.bed)-.035,high=Math.max(...p.bed,c.tide+.14,c.tide+c.H,run?.clip?run.maxZ+.02:-Infinity);
 const sy=(h-32)/(high-low),z=v=>10+sy*(high-v),x=v=>a+(v-X)*(b-a)/L;
 $('scale').textContent='Vertical ×'+fmt(sy*L/(b-a),1)+' · z (m)';
 const tick=Math.ceil(145/sy);
 for(let v=Math.ceil(low*10/tick)*tick;v<=high*10;v+=tick){
  const y=z(v/10);line([[a,y],[b,y]],'#e7eef1');ctx.fillText(fmt(v/10,1),6,y+4);
 }
 for(let i=-2;i<=12;i+=w<500?4:2){ctx.fillText(i+' m',x(i)-8,h-4)}
 let water;
 if(run?.clip){
  drawFold(f,x,z,line,ctx);
 }else{
 water=p.bed.map((v,i)=>[a+i*dx,z(c.tide+at(i,f))]);
 line([...water,[b,h-20],[a,h-20]],'#d7eff1',1,'#d7eff1');
 ctx.setLineDash([4,4]);line([[a,z(c.tide)],[b,z(c.tide)]],'#699bac');ctx.setLineDash([]);
 line(water,'#008687',2);
 water.forEach(([u,v],i)=>{if(v<water[i-1]?.[1]&&v<water[i+1]?.[1]&&v<z(c.tide)-.5){
  ctx.fillStyle='#088788';ctx.beginPath();ctx.arc(u,v,2.6,0,tau);ctx.fill();
 }});
 }
 line([...p.bed.map((v,i)=>[a+i*dx,z(v)]),[b,h-20],[a,h-20]],'#b8a282',1.5,'#dfd1ba');
 c.gauges.forEach((v,j)=>line([[x(v),14],[x(v),z(sample(i=>p.bed[i],v))]],j===gauge?'#db6826':'#274a6333',j===gauge?2:1));
 ctx.fillStyle='#ac4e21';ctx.fillText('WG '+(gauge+1),Math.min(b-38,x(c.gauges[gauge])+3),12);
 if(run?.shore){
  $('breaking').textContent='Shore x = '+fmt(run.shore[f])+' m';
  const edge=x(run.shore[f]);
  line([[edge,18],[edge,z(sample(i=>p.bed[i],run.shore[f]))]],'#168977',2);
  for(let i=12;i<400;i+=Math.max(10,Math.ceil(32/dx))){
   const v=run.velocity[f][i], [px,py]=water[i];
   if(Math.abs(v)<.025||px>edge)continue;
   const dir=Math.sign(v),tip=px+dir*Math.min(23,6+Math.abs(v)*25),yy=py-9;
   line([[px,yy],[tip,yy],[tip-dir*4,yy-3],[tip,yy],[tip-dir*4,yy+3]],v<0?'#dd6226':'#1467be',2);
  }
 }else if(!run?.clip&&p.breaker!=null){
  const marker=x(p.breaker),label='Estimated breaking point';
  line([[marker,14],[marker,h-20]],'#d3525a',2);
  ctx.font='600 11px system-ui';
  const width=ctx.measureText(label).width+10;
  const left=Math.max(a,Math.min(b-width,marker-width/2));
  const top=left+width>x(c.gauges[gauge])-40&&left<x(c.gauges[gauge])+42?16:0;
  ctx.fillStyle='#fff1f1';ctx.fillRect(left,top,width,16);
  ctx.fillStyle='#a32132';ctx.fillText(label,left+5,top+12);
 }
}
function plot(f){
 const {ctx,w,h,line}=canvas('plot'),a=42,b=w-15,x=i=>a+(b-a)*i/(20*hz());
 const measured=ref?.lab[gauge],unc=ref?.unc[gauge],pub=ref?.published[gauge];
 const range=Math.ceil(Math.max(.005,...[trace,measured||[],pub||[]].flat().map(Math.abs))*120)/100;
 const y=v=>12+(h-36)*(.5-v/(2*range));
 for(let i=-1;i<=1;i++){
  const v=range*i;line([[a,y(v)],[b,y(v)]],'#dae5eb');ctx.fillText(fmt(v*1000,0),6,y(v)+4);
 }
 ctx.fillText('mm',5,35);
 for(let i=0;i<=20;i+=5)ctx.fillText(i+' s',x(i*hz())-9,h-6);
 if(ref){
  const edge=s=>measured.map((v,i)=>[x(i),y(v+s*unc[i])]);
  line([...edge(1),...edge(-1).reverse()],'transparent',1,'#ed9a432f');
  line(measured.map((v,i)=>[x(i),y(v)]),'#d47526',1.6);
  let segment=[];
  pub.forEach((v,i)=>{if(v==null){line(segment,'#8056bb');segment=[]}else segment.push([x(i),y(v)])});
  line(segment,'#8056bb');
 }
 let wet=[];
 for(let i=0;i<trace.length;i++){
  if(trace[i]===null){line(wet,'#087e83',1.6);wet=[]}
  else wet.push([x(i),y(trace[i])]);
 }
 line(wet,'#087e83',1.6);
 line([[x(f),5],[x(f),h-20]],'#193649',1.5);
 $('stats').textContent='WG '+(gauge+1)+'   ·   '+(trace[f]===null?(run?.clip?'No crossing':'Dry'):fmt(trace[f]*1000,2)+' mm simulated')+(run?.shore?' · '+fmt(sample(i=>run.velocity[f][i],c.gauges[gauge]))+' m/s':'')+(run?.clip&&run.surfaceU[gauge][f]!=null?' · '+fmt(run.surfaceU[gauge][f])+' m/s at interface':'')+(ref?'   /   '+fmt(measured[f]*1000,2)+' mm measured   /   '+(pub[f]==null?'iVoF unavailable':fmt(pub[f]*1000,2)+' mm published iVoF'):'')+'   ·   '+hz()+' Hz';
}
$('preset').onchange=e=>{
 const name=e.target.value;
 if(name==='Beach'){gauge=8;seconds=13;visible=true;$('toggle').textContent='Hide 3D'}
 if(apply(preset(name),name==='Beach'?'swash':false)&&name==='Beach')playing=true;
};
function edit(v){
 if(!run?.shore||v.angle||v.reef||v.bed[400]<=v.tide)return apply(v);
 if(!apply(v,'swash')){
  const reason=$('message').textContent;
  if(apply(v))$('message').textContent=reason+' Showing preview.';
 }
}
fields.forEach(k=>$(k).onchange=()=>edit({...c,[k]:k==='mode'?$(k).value:+$(k).value}));
$('lambda').onchange=()=>{try{edit({...c,T:period(+$('lambda').value,c.tide-c.bed[0],c.g)})}catch(e){$('message').textContent=e.message}};
$('gauge').onchange=()=>{gauge=+$('gauge').value;record()};
$('preview').onclick=()=>apply({...c});
$('tank').onclick=()=>{if(apply({...c},true)){seconds=0;playing=true}};
$('swash').onclick=()=>{if(apply({...c},'swash')){seconds=0;playing=true}};
$('toggle').onclick=()=>{if(visible)comparison.show(false);visible=!visible;dirty=true;$(run?.clip?'breaker':'sea').hidden=!visible;$('toggle').textContent=visible?'Hide 3D':'Show 3D'};
$('play').onclick=()=>{if(seconds>=endTime())seconds=0;playing=!playing;dirty=true};
$('reset').onclick=()=>{seconds=0;playing=true};
function seek(f){seconds=Math.max(0,Math.min(endTime()*hz(),Math.round(f)))/hz();playing=false;dirty=true}
$('scrub').oninput=e=>seek(e.target.value);
$('plot').onpointerdown=e=>seek(20*hz()*(e.offsetX-42)/($('plot').clientWidth-57));
let original,resumeBeach;
function brush(e){
 const i=Math.max(0,Math.min(400,Math.round(400*(e.offsetX-42)/($('slice').clientWidth-57))));
 const tool=$('tool').value;
 if(tool==='Inspect'){
  const d=c.gauges.map(x=>Math.abs(x-X-i*L/400));
  gauge=d.indexOf(Math.min(...d));$('gauge').value=gauge;record();return;
 }
 if(!$('radius').reportValidity()||!$('stroke').reportValidity())return;
 const bed=c.bed.map((z,j)=>{
  const r=Math.abs(i-j)*L/400/+$('radius').value;
  if(r>=1||j<3||j>397)return z;
  const weight=.5+.5*Math.cos(Math.PI*r);
  if(tool==='Smooth')return z+weight*((c.bed[j-2]+c.bed[j-1]+c.bed[j+1]+c.bed[j+2])/4-z);
  const sign=tool==='Raise'?1:-1;
  return sign*Math.max(sign*z,sign*original[j]+weight*+$('stroke').value);
 });
 apply({...c,bed});
}
$('slice').onpointerdown=e=>{resumeBeach=!!run?.shore&&$('tool').value!=='Inspect';original=c.bed;$('slice').setPointerCapture(e.pointerId);brush(e)};
$('slice').onlostpointercapture=()=>{if(resumeBeach)apply({...c},'swash');resumeBeach=false};
$('slice').onpointermove=e=>{if($('slice').hasPointerCapture(e.pointerId))brush(e)};
function download(name,data){
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([data]));link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
$('save').onclick=()=>download(c.name+'.json',JSON.stringify({...c,...trainSettings(),solver:run?.clip||trainJob?'basilisk-v1':run?.shore?'swash-v1':run?'tank-v1':'preview-v1'}));
$('load').onclick=()=>$('file').click();
$('file').onchange=async e=>{
 try{const {solver,cells,replay,...v}=JSON.parse(await e.target.files[0].text());
 if(apply(v,solver==='swash-v1'?'swash':solver==='tank-v1')&&solver==='basilisk-v1'){
  setMesh(cells);
  if(replay)loadDemo(v);else startTrain();
 }}catch{$('message').textContent='Cannot read case'}
 e.target.value='';
};
$('csv').onclick=()=>{
 const traces=c.gauges.map((_,j)=>series(j));
 const rows=['model,time_s,WG,x_m,eta_m,lab_m,expanded_unc_m,published_iVoF_A_m,velocity_m_s,shore_x_m'];
 traces.forEach((r,j)=>r.forEach((v,i)=>rows.push([run?.clip?'basilisk':run?.shore?'swash':run?'tank':'preview',i/hz(),j+1,c.gauges[j],v,ref?.lab[j][i],ref?.unc[j][i],ref?.published[j][i],run?.shore?sample(k=>run.velocity[i][k],c.gauges[j]):run?.surfaceU?.[j][i],run?.shore?.[i]].join(','))));
 download(c.name+'.csv',rows.join('\n'));
};
window.onresize=()=>dirty=true;
for(const event of ['wheel','pointermove','dblclick','webglcontextrestored']){
 $('sea').addEventListener(event,e=>{if(event!=='pointermove'||e.buttons)dirty=true});
}
let last=performance.now(),start=last,frames=0;
function draw(now){
 const dt=(now-last)/1000;last=now;
 if(playing){const previous=frame();
  seconds=Math.min(endTime(),seconds+dt*parseFloat($('speed').value));
  if(seconds===endTime()&&!trainJob){playing=false;dirty=true}
  if(previous!==frame())dirty=true}
 const f=frame(),redraw=dirty;
 // Keep a long seek interruptible. The next animation tick always picks up
 // the latest requested frame, even after a new run or an edit.
 if(run?.clip&&run.prepared!==run.clip.frames.length){
  const total=run.clip.frames.length;
  const waiting=(run.prepared||0)<=f;
  run.prepared=prepareBreaker(run.clip,total,performance.now()+(waiting?6:2));
  $('preparing').hidden=run.prepared===total;
  if(run.prepared<total){
   $('readyFrames').max=total;
   $('readyFrames').value=run.prepared;
   $('readyText').textContent='Preparing replay · '+run.prepared+' / '+total;
   if(run.prepared<=f){
    $('scrub').value=f;
    requestAnimationFrame(draw);
    return;
   }
  }
 }
 if(dirty){
  $('time').textContent=fmt(f/hz(),run?.clip?3:2)+' s';$('scrub').value=f;
  $('play').textContent=playing?'Pause':seconds>=endTime()?'Replay':'Play';
  section(f);plot(f);dirty=false;
 }
 if(redraw&&run?.clip&&!$('breaker').hidden){
  try{paintBreaker($('breaker'),run.clip,f);frames++}
  catch(e){$('breaker').hidden=true;$('message').textContent=e.message}
 }
 if(redraw&&run?.clip&&!$('comparison').hidden)comparison.draw(run.clip,f);
 if(redraw&&!$('sea').hidden){
  try{drawScene($('sea'),c,f/100,run)}catch(e){$('sea').hidden=true;$('message').textContent='3D unavailable · '+e.message}
  frames++;
 }
 if(!redraw&&!playing&&run?.clip&&run.prepared===run.clip.frames.length&&!run.warmed){
  run.warmed=warmBreaker(run.clip,performance.now()+2);
 }
 if(now-start>=1000){$('perf').textContent=playing&&frames?fmt(frames*1000/(now-start),0)+' display fps · '+hz()+' Hz samples':hz()+' Hz samples';frames=0;start=now}
 requestAnimationFrame(draw);
}
apply(preset('Beach'),'swash');requestAnimationFrame(draw);
loadDemo();
