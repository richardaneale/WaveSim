const assert=require('node:assert/strict');
const {preset}=require('../physics');
const {solveSwash}=require('../swash');
const beach=preset('Beach');
// A constant offset survives a drift check. Check absolute WG3 levels at both times.
for(const n of [400,800,1600]){
 for(const raise of [0,.02]){
  const bed=beach.bed.slice();
  bed[75]+=raise;
  const c={...beach,bed,H:0,duration:3};
  const wg3=solveSwash(c,n).traces[2];
  for(const t of [0,3]){
   const level=wg3[t*c.rate];
   assert(Number.isFinite(level)&&Math.abs(level)<1e-10,
    `WG3 at ${n} cells, bed edit ${raise} m, t=${t} s: ${level} m`);
  }
 }
}
const rest=solveSwash({...beach,H:0});
assert(rest.velocity.every(row=>row.every(v=>Math.abs(v)<1e-10)));
const train=solveSwash(beach);
assert(train.maxResidual<1e-10);
assert(train.shore[1450]>train.shore[0]+1);
assert(train.shore[1600]<train.shore[1450]-.4);
assert(train.velocity[1300][180]>.1&&train.velocity[1300][209]<-.1);
assert(train.traces[10].some(x=>x===null)&&train.traces[10].some(Number.isFinite));
assert(train.frames.every(row=>row.every((v,i)=>v>=beach.bed[i])));
console.log('Open volume residual (m²)',train.maxResidual);
// Six seconds is exactly two carrier periods, so the second source pulse
// has the same phase as the first and has no overlapping source ramp.
const pulse={...beach,mode:'Sets',count:1,lull:3,phase:Math.PI,duration:12};
for(const n of [400,800,1600]){
 const pair=solveSwash(pulse,n),single=solveSwash({...pulse,lull:30},n);
 const coupled=pair.traces[7][1190],sum=single.traces[7][1190]+single.traces[7][590];
 assert(single.velocity[1190][195]<-.05);
 assert(Number.isFinite(coupled)&&sum-coupled>.004);
 assert(pair.maxResidual<1e-10);
 console.log(n,'cells at WG8, t=11.90 s, coupled and independent (mm)',coupled*1000,sum*1000);
}
