'use strict';
// Use only the archived fractions and original facets, independent of display geometry.
const meshStudy=(()=>{
 const {X,L,sample}=typeof module==='undefined'?window.swashInputs:require('../physics.js');
 const fps=30,meshes=[256,512,1024];
 const metrics=[
  ['foldX','First fold x','m',.05],
  ['foldTime','First fold time','s',.067],
  ['jet','Fold velocity','m/s',.15],
  ['height','Wave height at x = 0','m',.01],
  ['runup','Peak run-up above still water','m',.02],
  ['backwash','Peak return speed','m/s',.15],
  ['balance','Peak water balance residual','%',.01]
 ];
 function shoreline(c){
  const j=c.bed.findIndex(z=>z>=c.tide);
  if(j<1)return null;
  const a=c.bed[j-1],b=c.bed[j];
  return X+(j-1+(c.tide-a)/(b-a))*L/400;
 }
 // Four-neighbour connectivity excludes detached droplets. A cut cell
 // counts only if its centre is in the fluid domain.
 function connected(field,mask,wet,queue,rows){
  wet.fill(0);
  let head=0,end=0;
  function visit(k){
   if(!wet[k]&&mask[k]&&field[k]>=128){wet[k]=1;queue[end++]=k}
  }
  for(let j=0;j<rows;j++)visit(j);
  while(head<end){
   const k=queue[head++],j=k%rows;
   if(j>0)visit(k-1);
   if(j<rows-1)visit(k+1);
   if(k>=rows)visit(k-rows);
   if(k+rows<field.length)visit(k+rows);
  }
  return end;
 }
 function create(c,n){
  if(!meshes.includes(n)||c.mode!=='Regular'||c.angle!==0||c.reef!==0||c.duration!==20)
   throw Error('Use a 20 s regular wave at 0° with zero lateral relief.');
  const shore=shoreline(c);
  if(shore===null||shore<X+1||c.bed.at(-1)<=c.tide)throw Error('Keep open water at the inlet and a dry right bank.');
  const gauge=shore-.75,dx=L/n,rows=n/8,size=n*rows;
  const stationBed=sample(j=>c.bed[j],0),gaugeBed=sample(j=>c.bed[j],gauge);
  const base=Math.min(0,...c.bed)-.071;
  const bed=Float64Array.from({length:n},(_,i)=>sample(j=>c.bed[j],X+(i+.5)*dx));
  const field=new Uint8Array(size),mask=new Uint8Array(size),wet=new Uint8Array(size);
  const queue=new Int32Array(size);
  for(let k=0;k<size;k++){
   const floor=bed[Math.floor(k/rows)],z=base+(k%rows+1)*dx;
   mask[k]=z-dx/2>floor;
  }
  const result={cells:n,dx,gauge,foldX:null,foldTime:null,jet:null,height:null,
   runup:null,backwash:null,balance:null,samples:0,velocitySamples:0,frameCount:0,boundary:false};
  let lo=Infinity,hi=-Infinity;
  const column=x=>Math.floor((x-X)/dx);
  function frame(a,packed){
   const f=result.frameCount,t=f/fps;
   if(!packed||!Number.isFinite(packed[0])||Math.abs(packed[0]-base)>1e-7||a.length%6||!a.every(Number.isFinite))throw Error('Invalid frame.');
   let k=0;
   for(let m=1;m<packed.length;m++){
    const v=packed[m],end=k+Math.floor(v/256);
    if(!Number.isInteger(v)||end<=k||end>size)throw Error('Invalid water field.');
    field.fill(v%256,k,end);k=end;
   }
   if(k!==size)throw Error('Incomplete water field.');
   const count=connected(field,mask,wet,queue,rows);
   let crest=0;
   for(let p=0;p<count;p++){
    const cell=queue[p],i=Math.floor(cell/rows);
    if(i===n-1||cell%rows===rows-1)result.boundary=true;
    if(base+(cell%rows+.5)*dx-bed[i]<=dx)crest=Math.max(crest,bed[i]-c.tide);
   }
   if(count)result.runup=Math.max(result.runup??0,crest);
   const cols=new Map();
   let lowest=Infinity,velocity=null,eta=Infinity;
   for(let m=0;m<a.length;m+=6){
    const x1=a[m],z1=a[m+1],x2=a[m+2],z2=a[m+3],u=a[m+4];
    const l=Math.min(x1,x2),r=Math.max(x1,x2);
    if(l===r)continue;
    const at=x=>z1+(z2-z1)*(x-x1)/(x2-x1);
    if(l<=gauge&&gauge<r&&at(gauge)<lowest&&at(gauge)>gaugeBed){
     lowest=at(gauge);velocity=u;
    }
    if(l<=0&&0<r&&at(0)>stationBed)eta=Math.min(eta,at(0));
    if(result.foldTime!==null)continue;
    for(let i=Math.max(0,column(l));i<=Math.min(n-1,column(r));i++){
     const x=X+(i+.5)*dx;
     if(x<l||x>=r||x<-.5||x>shore)continue;
     if(!cols.has(i))cols.set(i,[]);
     cols.get(i).push([at(x),u]);
    }
   }
   if(t>=2*c.T){
    if(Number.isFinite(eta)){
     lo=Math.min(lo,eta);hi=Math.max(hi,eta);result.samples++;
     if(result.samples>1)result.height=hi-lo;
    }
    if(velocity!==null){
     result.velocitySamples++;
     result.backwash=Math.max(result.backwash??0,-velocity);
    }
   }
   for(const [i,hits] of cols){
    if(hits.length!==3)continue;
    hits.sort((a,b)=>a[0]-b[0]);
    const [[a0],[b0],[c0,u]]=hits;
    if(a0<=bed[i]||b0-a0<=.7*dx||c0-b0<=.4*dx||u<=.4)continue;
    let air=false,lip=false,water=false;
    for(let j=0;j<rows;j++){
     const z=base+(j+.5)*dx,p=i*rows+j;
     if(z<a0&&wet[p])water=true;
     if(z>b0&&z<c0&&wet[p])lip=true;
     if(z>a0&&z<b0&&field[p]<128)air=true;
    }
    const x=X+(i+.5)*dx;
    if(water&&air&&lip&&(result.foldX===null||x>result.foldX)){
     result.foldX=x;result.foldTime=t;result.jet=u;
    }
   }
   result.frameCount++;
  }
  function finish(){
   if(result.frameCount!==fps*c.duration+1)throw Error('Incomplete recording.');
   return {...result};
  }
  return {frame,finish};
 }
 function evaluate(results,key,tolerance){
  const values=results.map(r=>r[key]);
  if(values.some(v=>!Number.isFinite(v)))return {label:'Missing',pass:false};
  const deltas=values.slice(1).map((v,i)=>Math.abs(v-values[i]));
  if(values.length<3)return {label:'Pending',pass:false,deltas};
  const pass=key==='balance'?values.every(v=>v<=tolerance):deltas.every(d=>d<=tolerance);
  return {label:pass?'Within limit':'Unresolved',pass,deltas};
 }
 return {meshes,metrics,create,evaluate,connected};
})();
if(typeof module!=='undefined')module.exports=meshStudy;
