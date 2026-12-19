'use strict';
const studyPanelUI=(()=>{
 const el=id=>document.getElementById(id);
 const {metrics,meshes,evaluate}=meshStudy;
 const panel=el('studyPanel'),table=el('studyTable'),status=el('studyStatus');
 const bar=el('studyProgress'),note=el('studyNote');
 let job=null,results=[],example=false,source='';
 el('studyOpen').onclick=()=>{
  panel.open=true;panel.scrollIntoView({block:'start'});
 };
 if(offline){
  el('studyStart').hidden=true;
  el('studyHint').textContent='Use the local Windows solver for a new study. The Surf results below are recorded.';
 }
 function controls(){
  el('studyStart').hidden=offline||!!job;
  el('studyStop').hidden=bar.hidden=!job;
  el('studyExample').disabled=el('train').disabled=!!job;
 }
 function stop(){
  if(!job)return;
  cancelJob(job);
  job=null;
  controls();
  status.textContent='Study stopped. Only finished meshes are included.';
 }
 function reset(){
  stop();
  if(!example){
   results=[];render();
   status.textContent='Run the current case or view the reference Surf results.';
  }
 }
 function rows(){
  return metrics.map(([key,name,unit,limit])=>{
   const {label,deltas=[]}=evaluate(results,key,limit);
   return [name+' ('+unit+')',...meshes.map(n=>results.find(r=>r.cells===n)?.[key]),
           deltas[0],deltas[1],limit,label];
  });
 }
 const header=['Measurement','256','512','1024','|Δ 256→512|','|Δ 512→1024|','Limit','Check'];
 function render(){
  table.replaceChildren();
  table.hidden=el('studyExport').disabled=!results.length;
  note.textContent='';
  if(!results.length)return;
  const head=table.createTHead(),body=table.createTBody();
  for(const [i,row] of [header,...rows()].entries()){
   const tr=(i?body:head).insertRow();
   for(const [j,value] of row.entries()){
    const cell=document.createElement(i&&j?'td':'th');
    cell.textContent=value==null?'—':typeof value==='number'?value.toFixed(i===metrics.length?6:4):value;
    if(value==='Within limit')cell.className='ok';
    if(value==='Unresolved'||value==='Missing')cell.className='warn';
    tr.append(cell);
   }
  }
  note.textContent=source+' · Return speed measured at x = '+results[0].gauge.toFixed(3)+' m. '+
   'A fold is a connected overhang candidate. Missing crossings are excluded. '+
   'Water balance uses integrated solver fluxes.';
  if(example&&results.length===3)note.textContent+=' At 1024 cells a thin fold appears offshore before the larger nearshore curl. The first detections may represent different events.';
  if(results.some(r=>r.boundary))note.textContent+=' Warning: connected water reached the top or right edge. Check the domain before interpreting the results.';
 }
 function summary(){
  const passed=metrics.filter(([key,,,limit])=>evaluate(results,key,limit).pass).length;
  return passed+' of '+metrics.length+' checks within limits. '+
   (passed<metrics.length?'Convergence has not been demonstrated.':'Check time resolution and compare against measurements.');
 }
 function showExample(){
  if(job)return;
  example=true;results=window.surfStudy;
  source='Reference Surf · original bed · H = 0.30 m · T = 2.20 s';
  render();
  status.textContent='Recorded Surf study · '+(results.length===3?summary():'Partial study');
 }
 el('studyExample').onclick=showExample;
 el('studyStop').onclick=stop;
 el('studyExport').onclick=()=>{
  const csv=[['Case',...header],...rows().map(row=>[source,...row])];
  download('WaveSim-study.csv',csv.map(row=>row.join(',')).join('\n')+'\n');
 };
 async function start(){
  if(job||offline||trainJob)return;
  const input={...c,bed:c.bed.slice()};
  const current={id:null};job=current;
  results=[];example=false;bar.value=0;controls();render();
  source='Current bed · H = '+input.H+' m · T = '+input.T+' s · tide = '+input.tide+' m';
  try{
   for(const cells of meshes){
    const study=meshStudy.create(input,cells);
    status.textContent='Starting '+cells+' cells…';
    const {id}=await api('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,cells,audit:true})});
    if(job!==current){cancelJob({id});return}
    current.id=id;
    let offset=0,budget;
    while(job===current){
     const data=await api('/'+encodeURIComponent(id)+'?from='+offset);
     if(job!==current)return;
     if(data.error)throw Error(data.error);
     for(let i=0;i<data.frames.length;i++)study.frame(data.frames[i],data.phase[i]);
     offset+=data.frames.length;
     bar.value=results.length*601+offset;
     status.textContent=cells+' cells · '+offset+' / 601 frames · '+results.length+' of 3 meshes complete';
     if(data.done){budget=data.budget;break}
     if(!data.frames.length)await new Promise(resolve=>setTimeout(resolve,600));
    }
    if(job!==current)return;
    current.id=null;
    if(!Number.isFinite(budget?.peak_percent))throw Error('Missing water audit. Restart the updated server.');
    results.push({...study.finish(),budget,balance:budget.peak_percent});render();
   }
   status.textContent='Study complete · '+summary();
  }catch(error){
   if(job===current){cancelJob(current);status.textContent='Study interrupted. '+error.message}
  }finally{
   if(job===current){job=null;controls()}
  }
 }
 el('studyStart').onclick=start;
 window.addEventListener('pagehide',stop);
 showExample();
 return {reset};
})();
