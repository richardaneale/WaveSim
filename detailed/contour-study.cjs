'use strict';
// Offline comparison of a single 50% contour and the current hybrid cut.
const assert=require('node:assert/strict');
const {contourSegments}=require('../contour.js');
global.window={};
require('./view.js');
require('./demo.js');
const {case:c,frames,phase}=window.trainDemo;
const n=c.cells,rows=n/8,dx=14.972/n,x0=-2.813,step=dx/3;
const clip={...c,frames,phase,x0,x1:x0+14.972,dx,fps:30,
 bed:c.bed.map((z,i)=>[x0+i*14.972/400,z])};
const samples=Array.from({length:3*n},(_,s)=>{
 const x=x0+(s+.5)*step,t=(s+.5)*400/(3*n),k=Math.floor(t);
 return {x,bed:c.bed[k]+(t-k)*(c.bed[k+1]-c.bed[k])};
});
function decode(p){
 const field=new Uint8Array(n*rows);
 let offset=0;
 for(let i=1;i<p.length;i++){
  const end=offset+(p[i]>>>8);
  field.fill(p[i]&255,offset,end);
  offset=end;
 }
 assert.equal(offset,field.length);
 return field;
}

// Use cell units so shared endpoints at half-integer x agree exactly.
// Intersect [left,right) once at a shared endpoint. The two outer slivers
// inherit the nearest centre, with the last centre approached from inside.
function scan(field,base){
 const cuts=samples.map(()=>[]);
 for(let col=0;col<n;col++){
  assert(field[col*rows]<128&&field[(col+1)*rows-1]<128,'requires dry outer rows');
 }
 for(const [a,b,d,e] of contourSegments(field,n,1,0,0)){
  const lo=Math.min(a,d),hi=Math.max(a,d);
  for(let s=Math.max(1,Math.ceil(3*lo-.5));s<=3*n-2;s++){
   const x=Math.min((s+.5)/3,n-.5-1e-9);
   if(x>=hi)break;
   if(x>=lo)cuts[s].push(base+dx*(b+(x-a)*(e-b)/(d-a)));
  }
 }
 cuts[0]=cuts[1];
 cuts[3*n-1]=cuts[3*n-2];
 return cuts.map((zs,s)=>{
  assert.equal(zs.length%2,0,'unpaired crossing at '+s);
  zs.sort((a,b)=>a-b);
  const intervals=[];
  for(let k=0;k<zs.length;k+=2){
   const bottom=Math.max(samples[s].bed,zs[k]);
   if(zs[k+1]>bottom)intervals.push([bottom,zs[k+1]]);
  }
  return intervals;
 });
}

const stats={frames:frames.length,scanlines:0,centres:0,wet:0,changedCounts:0,changedFrames:0,
 contourBedGaps:0,bedGapsAfterSnap:0,lostIntervals:0,gainedIntervals:0,singleSurfaceSamples:0,contourError:0,hybridError:0};
assert.equal(frames.length,601);
assert.equal(n,512);
for(let f=0;f<frames.length;f++){
 const base=phase[f][0],field=decode(phase[f]),candidate=scan(field,base);
 const hybrid=samples.map(()=>[]);
 for(const [x,lo,hi] of window.breakerSection(clip,f).spans){
  hybrid[Math.floor((x-x0)/step)].push([lo,hi]);
 }
 // Reference raw interface heights only where a single segment intersects.
 const crossings=Array.from({length:n},()=>[]);
 const raw=frames[f];
 for(let k=0;k<raw.length;k+=6){
  const a=raw[k],b=raw[k+1],d=raw[k+2],e=raw[k+3];
  const first=Math.max(0,Math.floor((Math.min(a,d)-x0)/dx));
  for(let i=first;i<n;i++){
   const {x}=samples[i*3+1];
   if(x>=Math.max(a,d))break;
   if(x>=Math.min(a,d))crossings[i].push(b+(x-a)*(e-b)/(d-a));
  }
 }
 let changed=false;
 for(let s=0;s<samples.length;s++){
  const a=candidate[s],b=hybrid[s],{x,bed}=samples[s];
  stats.scanlines++;
  if(a.length!==b.length){
   changed=true;
   stats.changedCounts++;
   stats.lostIntervals+=Math.max(0,b.length-a.length);
   stats.gainedIntervals+=Math.max(0,a.length-b.length);
  }
  if(f===596&&x<=3.5){
   assert(b.length&&b[0][0]<=bed+.001,'hybrid slit');
   if(!a.length||a[0][0]>bed+.001)stats.contourBedGaps++;
   if(!a.length||a[0][0]>bed+dx)stats.bedGapsAfterSnap++;
  }
  if(s%3!==1)continue;
  const i=(s-1)/3;
  for(let j=0;j<rows;j++){
   const z=base+(j+.5)*dx;
   if(z<=bed+dx)continue;
   const wet=field[i*rows+j]>=128;
   stats.centres++;if(wet)stats.wet++;
   if(a.some(([l,h])=>z>=l&&z<=h)!==wet||b.some(([l,h])=>z>=l&&z<=h)!==wet)
    assert.fail('occupancy mismatch at frame '+f+' x '+x+' z '+z);
  }
  if(crossings[i].length===1&&a.length===1&&b.length===1&&crossings[i][0]>bed+dx){
   stats.singleSurfaceSamples++;
   stats.contourError+=Math.abs(a[0][1]-crossings[i][0]);
   stats.hybridError+=Math.abs(b[0][1]-crossings[i][0]);
  }
 }
 if(changed)stats.changedFrames++;
 if(f===144){
  const s=Math.floor((3.576-x0)/step);
  stats.lipX=samples[s].x;
  stats.airPocketMM=[candidate[s],hybrid[s]].map(intervals=>{
   assert.equal(intervals.length,2);
   return 1000*(intervals[1][0]-intervals[0][1]);
  });
  assert(stats.airPocketMM.every(gap=>gap>40));
 }
 if(f===596)stats.slitSamples=samples.filter(({x})=>x<=3.5).length;
}
assert(stats.singleSurfaceSamples>0);
stats.contourError=stats.contourError*1000/stats.singleSurfaceSamples;
stats.hybridError=stats.hybridError*1000/stats.singleSurfaceSamples;
console.log(stats);

// A sheet occupying 0.8 cell heights is either concentrated in one row
// or split over two adjacent rows. Total recorded water is identical.
for(const values of [[204],[102,102]]){
 const field=new Uint8Array(n*rows);
 for(let i=0;i<n;i++)field.set(values,i*rows+32);
 const candidate=scan(field,-.571);
 const sheet=candidate[301];
 assert.equal(sheet.length,values.length===1?1:0);
 console.log('Sheet',values,'recovered thickness in cells',sheet.length?(sheet[0][1]-sheet[0][0])/dx:0);
}
