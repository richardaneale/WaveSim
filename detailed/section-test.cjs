const assert=require('node:assert/strict');
global.window={};
require('./view.js');
require('./demo.js');
const {case:c,frames,phase}=window.trainDemo;
const clip={...c,x0:-2.813,x1:12.159,dx:14.972/c.cells,fps:30,
 bed:c.bed.map((v,i)=>[-2.813+i*14.972/400,v]),frames:[frames[596],frames[144]],phase:[phase[596],phase[144]]};
const original=frames[596].slice();
const {spans,step}=window.breakerSection(clip,0);
for(let j=0;j<3*c.cells;j++){
 const x=clip.x0+(j+.5)*step;
 if(x>3.5)break;
 const bed=Math.max(-.5,-.5+.16*(x-.6));
 assert(spans.some(([p,b])=>Math.abs(x-p)<1e-6&&b<=bed+.001),'bed slit at '+x);
}
assert.deepEqual(frames[596],original);
const lip=window.breakerSection(clip,1).spans.filter(([x])=>Math.abs(x-3.576)<step/2).sort((a,b)=>b[2]-a[2]);
assert.equal(lip.length,2);
assert(lip[0][1]-lip[1][2]>.04,'lost resolved air pocket');

// A detached sheet above a real dry bank must remain detached.
const bank={x0:0,x1:3,dx:.1,tide:0,bed:[[0,.1],[3,.1]],fps:30,
 frames:[[0,.2,1,.2,0,0,1,.4,1.2,.4,0,0,1,.5,1.2,.5,0,0,1.2,.2,3,.2,0,0]]};
const sheet=window.breakerSection(bank,0).spans.filter(([x])=>x>1&&x<1.2);
assert(sheet.length&&sheet.every(([,b])=>b===.4));
console.log('PASS frame 596, unmodified data, plunging air gap and dry bank');
