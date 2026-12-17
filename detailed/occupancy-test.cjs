// Check all frames against raw solver cell centres, independent of PLIC parity.
const assert=require('node:assert/strict')
const fs=require('node:fs')
global.window={}
require('./view.js')
let data
if(process.argv[2]){
 const records=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse)
 data={case:JSON.parse(fs.readFileSync(process.argv[3])),frames:records.map(r=>r[0]),phase:records.map(r=>r[1])}
}else{
 require('./demo.js')
 data=window.trainDemo
}
const {case:c,phase,frames}=data
const n=c.cells,dx=14.972/n,rows=n/8
assert.equal(phase.length,601)
let wet=0,air=0
for(let f=0;f<frames.length;f++){
 // Use one-frame clips to avoid retaining the whole rendering cache.
 const clip={...c,x0:-2.813,x1:12.159,dx,fps:30,frames:[frames[f]],phase:[phase[f]],
  bed:c.bed.map((z,i)=>[-2.813+i*14.972/400,z])}
 const {spans}=window.breakerSection(clip,0)
 const intervals=Array.from({length:n},()=>[])
 for(const [x,low,high] of spans){
  const a=(x-clip.x0)/dx,i=Math.floor(a)
  if(Math.abs(a-i-.5)<1e-6)intervals[i].push([low,high])
 }
 const field=phase[f],base=field[0]
 let offset=0
 for(let i=1;i<field.length;i++){
  const value=field[i]%256
  for(let j=0;j<Math.floor(field[i]/256);j++,offset++){
   const col=Math.floor(offset/rows),z=base+(offset%rows+.5)*dx
   const a=(col+.5)*400/n,k=Math.floor(a)
   const bed=c.bed[k]+(a-k)*(c.bed[k+1]-c.bed[k])
   if(z<=bed+dx)continue
   const filled=intervals[col].some(([lo,hi])=>lo<=z&&hi>=z)
   if(filled!==(value>=128))assert.fail('frame '+f+' col '+col+' z '+z)
   if(filled)wet++;else air++
  }
 }
 assert.equal(offset,n*rows)
}
assert(wet>0&&air>0)
console.log('PASS',n,'cells, 601 frames, wet centres',wet,'air centres',air)
