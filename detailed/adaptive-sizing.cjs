'use strict';
// Spatial sizing experiment only. No evolution, interpolation or timing model.
// Coarsen 2x2 patches away from mixed cells, a wet/dry jump and the bed.
// Compare the reconstructed VOF field after area-averaging the other patches.
const assert=require('node:assert/strict');
global.window={};
require('./demo.js');
const {phase,case:c}=window.trainDemo;
const n=c.cells,m=n/8,dx=14.972/n,base=phase[0][0];
const field=new Uint8Array(n*m);
const bed=Float64Array.from({length:n},(_,i)=>{
 const x=(i+.5)*400/n,j=Math.floor(x);
 return c.bed[j]+(x-j)*(c.bed[j+1]-c.bed[j]);
});
for(const halo of [1,3,5]){
 let total=0,peak=0,maxDelta=0,changed=0;
 const blocks=new Uint8Array(n*m/4);
 for(const frame of phase){
  let offset=0;
  for(const word of frame.slice(1)){
   const end=offset+(word>>>8);
   field.fill(word&255,offset,end);offset=end;
  }
  assert.equal(offset,n*m);
  blocks.fill(0);
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
   const k=i*m+j,v=field[k];
   if((v>0&&v<255)||Math.abs(base+(j+.5)*dx-bed[i])<=dx||
       (i>0&&Math.abs(v-field[k-m])>=128)||(j>0&&Math.abs(v-field[k-1])>=128)){
    for(let a=Math.max(0,i-halo)>>1;a<=(Math.min(n-1,i+halo)>>1);a++){
     const start=a*(m/2);
     blocks.fill(1,start+(Math.max(0,j-halo)>>1),start+1+(Math.min(m-1,j+halo)>>1));
    }
   }
  }
  let leaves=0;
  for(let i=0;i<n;i+=2)for(let j=0;j<m;j+=2){
   if(blocks[(i/2)*(m/2)+j/2]){leaves+=4;continue}
   leaves++;
   const k=i*m+j,v=(field[k]+field[k+1]+field[k+m]+field[k+m+1])/4;
   for(const p of [k,k+1,k+m,k+m+1]){
    if(field[p]!==v)changed++;
    maxDelta=Math.max(maxDelta,Math.abs(field[p]-v));
   }
  }
  peak=Math.max(peak,leaves);total+=leaves;
 }
 console.log({halo,meanLeaves:Math.round(total/phase.length),peakLeaves:peak,
              meanReduction:100*(1-total/(n*m*phase.length)),changed,maxDelta});
 assert.equal(changed,0);
}
