'use strict';
const assert=require('node:assert/strict');
const {create,evaluate,connected,metrics,meshes}=require('./study.js');
const {preset}=require('../physics.js');
const c=preset('Surf');
const wet=new Uint8Array(12);
const field=Uint8Array.from([255,255,0,0, 255,0,255,0, 255,0,255,255]);
const mask=new Uint8Array(12).fill(1);
const queue=new Int32Array(12);
assert.equal(connected(field,mask,wet,queue,4),4);
assert.deepEqual([...wet],[1,1,0,0,1,0,0,0,1,0,0,0]);
mask[4]=0;
assert.equal(connected(field,mask,wet,queue,4),2);
assert.throws(()=>create({...c,angle:45},512));
assert.throws(()=>create(preset('Flat'),512));
const missing=create(c,256);
assert.throws(()=>missing.frame([],[-.571,256]));
assert.throws(()=>missing.finish());
const assess=(v,key='height')=>evaluate(v.map(x=>({[key]:x})),key,.01);
assert.equal(assess([0,0,null]).label,'Missing');
assert.equal(assess([.2,.2]).label,'Pending');
assert(!assess([.2,.4,.4]).pass);
assert(!assess([.2,.2,.4]).pass);
assert(assess([.2,.203,.206]).pass);
assert(!assess([.1,.1,.1],'balance').pass);
global.window={};
require('./demo.js');
require('./study-results.js');
assert.deepEqual(window.surfStudy.map(r=>r.cells),meshes);
for(const row of window.surfStudy){
 const b=row.budget;
 assert.equal(row.frameCount,601);
 assert(b.initial_area>0&&b.final_area>0&&b.peak_residual>=0);
 assert(Number.isFinite(row.balance)&&row.balance===b.peak_percent);
 assert(Math.abs(b.final_area-b.initial_area-b.net_transport)<=b.peak_residual+1e-12);
 assert(Math.abs(100*b.peak_residual/b.initial_area-row.balance)<1e-12);
}
const demo=window.trainDemo;
const study=create(demo.case,512);
demo.frames.forEach((a,i)=>study.frame(a,demo.phase[i]));
const observed=study.finish();
const published=window.surfStudy.find(row=>row.cells===512);
for(const [key] of metrics){
 if(key!=='balance')assert(Number.isFinite(published[key])&&Math.abs(observed[key]-published[key])<1e-8,key+' '+observed[key]);
}
assert.equal(observed.foldTime,140/30);
assert(observed.jet>2&&observed.runup>0&&observed.backwash>0);
console.log('PASS water connectivity, invalid data, refinement criteria and recorded 512-cell metrics');
