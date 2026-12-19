'use strict';
// Data from a running solver is immutable until a new case invalidates it.
let trainJob=null, demoToken=0;
const offline=location.protocol==='file:'||location.hostname.endsWith('.github.io');
const launchHelp=location.hostname.endsWith('.github.io')
 ? 'For new Basilisk runs, download WaveSim from GitHub and follow the Windows setup in the README.'
 : 'Open Launch WaveSim.cmd to compute edited cases. The surf replay works offline.';
const elTrain=id=>document.getElementById(id);
const statusTrain=text=>{elTrain('trainStatus').textContent=text};
function setMesh(cells){
 const mesh=elTrain('mesh');
 mesh.value=String(cells);
 if(!mesh.value)mesh.value='256';
 elTrain('fineCost').hidden=mesh.value!=='1024';
}
elTrain('mesh').onchange=e=>setMesh(e.target.value);
function trainSettings(){
 const cells=run?.clip?.cells||trainJob?.cells;
 return cells?{cells,replay:!!run?.demo}:{};
}
function showPending(active){
 $('studyStart').disabled=active;
 $('train').hidden=active;
 $('cancel').hidden=!active;
 $('mesh').disabled=active;
 $('progress').hidden=!active;
}
function cancelJob(job){
 if(job?.id)fetch('/api/run/'+encodeURIComponent(job.id),{method:'DELETE',keepalive:true}).catch(()=>{});
}
function clearTrain(){
 if(typeof studyPanelUI!=='undefined')studyPanelUI.reset();
 else{
  // A previous server may still be serving this folder with its old allowlist.
  $('studyOpen').hidden=$('study').hidden=true;
  $('showContour').disabled=typeof contourSegments==='undefined';
  $('showContour').checked=false;
  $('studyUnavailable').hidden=false;
 }
 comparison.reset();
 $('preparing').hidden=true;
 demoToken++;
 cancelJob(trainJob);
 trainJob=null;
 showPending(false);
 $('breaker').hidden=true;
 $('scrub').max=2000;
 statusTrain(offline?launchHelp:'');
}
function crossing(a,x,velocity=false){
 let low=Infinity,u=null;
 for(let i=0;i<a.length;i+=6){
  const l=a[i],r=a[i+2];
  if(x<Math.min(l,r)||x>=Math.max(l,r))continue;
  const z=a[i+1]+(a[i+3]-a[i+1])*(x-l)/(r-l);
  if(z<low){low=z;u=a[i+4]}
 }
 return velocity?u:Number.isFinite(low)?low-c.tide:null;
}
function drawFold(f,x,z,line,ctx){
 const a=run.clip.frames[f];
 const {lines,spans,step}=breakerSection(run.clip,f);
 ctx.fillStyle='#c0e8ef';
 for(const [xp,bottom,top] of spans){
  ctx.fillRect(x(xp-step/2),z(top),x(X+step)-x(X)+.5,z(bottom)-z(top));
 }
 ctx.setLineDash([4,4]);line([[x(X),z(c.tide)],[x(X+L),z(c.tide)]],'#699bac');ctx.setLineDash([]);
 ctx.beginPath();
 for(const s of lines){
  ctx.moveTo(x(s.a),z(s.b));ctx.lineTo(x(s.d),z(s.e));
 }
 ctx.lineWidth=2;ctx.strokeStyle='#008687';ctx.stroke();
 // Horizontal velocity of the cell containing the lowest crossing.
 for(let i=1;i<30;i++){
  const xp=X+L*i/30,px=x(xp);
  if((x(X+L)-x(X))<750&&i%2)continue;
  const u=crossing(a,xp,true),eta=crossing(a,xp);
  if(u===null||Math.abs(u)<.08||eta+c.tide<sample(j=>c.bed[j],xp))continue;
  const y=z(c.tide+eta)-8,sign=Math.sign(u),tip=px+sign*Math.min(21,5+Math.abs(u)*8);
  line([[px,y],[tip,y],[tip-sign*4,y-3],[tip,y],[tip-sign*4,y+3]],u<0?'#dd6226':'#1467be',2);
 }
}
function addFrames(batch,cells,demo=false,phase=[]){
 if(!batch.length)return;
 if(!run?.clip){
  const clip={tide:c.tide,x0:X,x1:X+L,z0:-1,z1:1.5,dx:L/cells,cells,fps:30,
   bed:c.bed.map((v,i)=>[X+i*L/400,v]),frames:[],phase:[]};
  run={clip,demo,maxZ:c.tide,surfaceU:c.gauges.map(()=>[]),traces:c.gauges.map(()=>[])};
  ref=null;seconds=0;playing=!demo;
  $('sea').hidden=true;$('breaker').hidden=!visible;
  $('badge').textContent='Basilisk · '+cells+' cells · '+(demo?'Replay':'VOF');
  $('breaking').textContent='Lowest crossing · blue onshore / orange offshore';
  $('signal').textContent='Regular waves · 1-period startup';
  $('message').textContent='Vertical slice repeated across the crest. Foam and spray are visual effects.';
  record();
 }
 for(const [index,a] of batch.entries()){
  run.clip.phase.push(phase[index]);
  run.clip.frames.push(a);
  c.gauges.forEach((x,j)=>{
   run.traces[j].push(crossing(a,x));
   run.surfaceU[j].push(crossing(a,x,true));
  });
  for(let i=1;i<a.length;i+=6)run.maxZ=Math.max(run.maxZ,a[i],a[i+2]);
 }
 run.warmed=false;
 $('scrub').max=run.clip.frames.length-1;
 $('compare').hidden=!run.clip.phase[0];
 dirty=true;
}
function finishTrain(text){
 trainJob=null;
 showPending(false);
 statusTrain(text);
 dirty=true;
}
async function api(path,options){
 const response=await fetch('/api/run'+path,options);
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Solver unavailable');
 return data;
}
async function startTrain(){
 if(offline)return statusTrain(launchHelp);
 if(c.mode!=='Regular'||c.angle||c.reef)return statusTrain('Choose Regular, 0° approach and 0 m lateral relief.');
 if(!apply({...c}))return;
 const job=trainJob={cells:+$('mesh').value};
 showPending(true);$('progress').value=0;
 statusTrain('Preparing Basilisk…');
 try{
  const data=await api('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...c,cells:job.cells})});
  job.id=data.id;
  if(trainJob!==job)return cancelJob(job);
  let n=0;
  while(trainJob===job){
   const result=await api('/'+encodeURIComponent(job.id)+'?from='+n);
   if(trainJob!==job)return;
   addFrames(result.frames,job.cells,false,result.phase);
   n+=result.frames.length;
   $('progress').value=n;
   if(result.error)throw Error(result.error);
   const elapsed=fmt(Math.max(0,n-1)/30);
   if(result.done){
    finishTrain('Completed '+elapsed+' s · '+n+' frames');
    return;
   }
   statusTrain('Computing · '+elapsed+' / 20 s · '+n+' frames');
   // Drain queued frames immediately. Poll quickly at startup, then back
   // off when playback has caught up with the simulation.
   if(result.frames.length<30){
    const delay=n===0?40:result.frames.length?150:500;
    await new Promise(resolve=>setTimeout(resolve,delay));
   }
  }
 }catch(e){
  if(trainJob===job){
   cancelJob(job);
   finishTrain('Run interrupted. '+e.message);
  }
 }
}
async function loadDemo(expected){
 const token=++demoToken;
 statusTrain('Loading surf recording…');
 try{
  if(!window.trainDemo)await new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.onload=resolve;script.onerror=()=>reject(Error('Surf recording unavailable.'));
   script.src='detailed/demo.js';document.head.append(script);
  });
  if(token!==demoToken)return;
  const data=window.trainDemo,{cells=256,...v}=data.case;
  if(expected&&Object.keys(expected).some(k=>JSON.stringify(expected[k])!==JSON.stringify(v[k])))throw Error('Saved case differs from the bundled replay. Use Run Basilisk.');
  if(!data.frames.length||!apply(v))return;
  setMesh(cells);visible=true;$('toggle').textContent='Hide 3D';
  addFrames(data.frames,cells,true,data.phase);
  seek((data.start||0)*30);
  statusTrain('Recorded '+fmt(endTime())+' s · Press Play.'+(offline?' '+launchHelp:''));
 }catch(e){statusTrain(e.message)}
}
elTrain('demo').onclick=()=>loadDemo();
elTrain('train').onclick=()=>startTrain();
elTrain('cancel').onclick=()=>{
 cancelJob(trainJob);
 finishTrain(run?.clip?'Stopped. Available frames retained.':'Stopped.');
};
window.addEventListener('pagehide',()=>cancelJob(trainJob));
