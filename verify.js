const {wave,period,preset,profile,components,sample,solve}=require('./physics');
require('./lab');
const assert=require('node:assert/strict'),fs=require('node:fs');
const near=(a,b,e)=>assert(Math.abs(a-b)<e,[a,b].join(' vs '));
for(const d of [.01,2,20,50,1000]){
 const w=wave(8,d,9.81);
 near(period(w.lambda,d,9.81),8,1e-9);
 const omega=k=>Math.sqrt(9.81*k*Math.tanh(k*d));
 near((omega(w.k+1e-7)-omega(w.k-1e-7))/2e-7,w.cg,1e-6);
}
near(wave(8,2,9.81).lambda,34.69145,.00001);
const c=preset("Flat"),p=profile({...c,T:8,g:9.81,H:1,bed:c.bed.map((_,i)=>-50+48*i/400)});
near(p.nodes[250].h,.93,.005);
for(let n of p.nodes)near(n.h*n.h*n.cg,p.nodes[0].cg,1e-10);
const sea={...c,mode:"Spectrum"};
assert.deepEqual(components(sea),components(sea));
near(components(sea).reduce((a,[,h])=>a+h*h/8,0),(sea.H/4)**2,1e-12);
// In 0.30 m of water the limit is 0.234 m, above every individual component.
for(const [mode,H] of [['Pair',.19],['Spectrum',.24]]){
 const input={...c,mode,H};
 assert(components(input).every(([,h])=>h<.234));
 assert.equal(profile(input).stop,0);
 assert.equal(profile({...input,H:H-.01}).stop,401);
}
const beach=preset('Beach');
const regular=profile(beach);
assert(Number.isFinite(regular.breaker));
assert.equal(profile({...beach,mode:'Sets'}).breaker,regular.breaker);
const pair=profile({...beach,mode:'Pair',T:1});
near(pair.breaker,profile({...beach,T:1,H:beach.H+.052}).breaker,1e-10);
assert(pair.stop<regular.stop&&pair.eta(pair.stop,10)===0);
assert.equal(profile({...beach,H:0}).breaker,null);
const oblique=profile({...c,angle:30},1);
const base=profile({...c,angle:30},0);
near(oblique.nodes[50].phase-base.nodes[50].phase,base.nodes[0].k*.5,1e-8);
near((base.nodes[51].phase-base.nodes[50].phase)*400/14.972,base.nodes[0].k*Math.cos(Math.PI/6),1e-8);
near(profile(c).nodes[100].delay,14.972/4/wave(c.T,.3).cg,1e-9);
const spec=profile(sea);
const samples=Array.from({length:2400},(_,i)=>spec.eta(0,4+i/100));
near(4*Math.sqrt(samples.reduce((s,v)=>s+v*v,0)/samples.length),sea.H,1e-10);
const rest=solve({...c,H:0});
assert.equal(rest.maxQ,0);assert.equal(rest.maxResidual,0);
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const rms=a=>Math.sqrt(mean(a.map(x=>x*x)));
const height=a=>Math.max(...a)-Math.min(...a);
const peak=a=>a.indexOf(Math.max(...a));
const rows=['case,model,N,dt_s,WG,x_m,start_s,end_exclusive_s,rmse_mm,rms_expanded_unc_mm,within_band_fraction,lab_range_mm,model_range_mm,dominant_crest_lag_s'];
const costs=[];
function compare(c,model,traces,N='',dt=''){
 const a=lab[c.name];
 traces.forEach((r,j)=>{
  const first=Math.ceil(100*(4.5+(c.gauges[j]+2.813)/wave(c.T,.3).c)),end=1900;
  const x=r.slice(first,end),y=a.lab[j].slice(first,end),u=a.unc[j].slice(first,end);
  assert(x.every(Number.isFinite)&&y.every(Number.isFinite)&&u.every(Number.isFinite));
  const errors=x.map((v,i)=>v-y[i]);
  const lags=[],cycle=c.name==='WC4'?300:150;
  for(let i=0;i+cycle<=x.length;i+=cycle){
   const lag=peak(x.slice(i,i+cycle))-peak(y.slice(i,i+cycle));
   lags.push(((lag+1.5*cycle)%cycle-cycle/2)/100);
  }
  rows.push([c.name,model,N,dt,j+1,c.gauges[j],first/100,19,rms(errors)*1000,rms(u)*1000,mean(errors.map((e,i)=>+(Math.abs(e)<=u[i]))),height(y)*1000,height(x)*1000,mean(lags)].join(','));
 });
}
const w=wave(c.T,.3);
for(const [N,sub] of [[400,2],[800,2],[800,4],[1600,4]]){
 for(const name of ['Flat','WC1','WC3']){
  const caseData=preset(name),start=performance.now(),r=solve(caseData,N,sub);
  const info={name,N,dt:r.dt,ms:performance.now()-start};
  costs.push(info);
  if(name==='WC1'&&N===800&&sub===2){
   const seq=['time_s,x_m,eta_m'];
   for(let f=1200;f<=1350;f+=25){
    r.frames[f].forEach((v,i)=>seq.push([f/100,-2.813+i*14.972/400,v].join(',')));
   }
   fs.writeFileSync('crest.csv',seq.join('\n'));
  }
  if(name!=='Flat'){compare(caseData,'tank',r.traces,N,r.dt);continue}
  assert(r.maxResidual<1e-12);
  const [a,b]=r.traces.map(x=>x.slice(1400,2000));
  const phasor=x=>[Math.cos,Math.sin].map(f=>2*mean(x.map((v,i)=>v*f(i*2*Math.PI/150))));
  const [ar,ai]=phasor(a),[br,bi]=phasor(b);
  const delta=c.gauges[1]-c.gauges[0],k=w.k*delta;
  const reflect=s=>Math.hypot(br-ar*Math.cos(k)+s*ai*Math.sin(k),bi-ai*Math.cos(k)-s*ar*Math.sin(k));
  const lag=(Math.atan2(bi,br)-Math.atan2(ai,ar)+2*Math.PI)%(2*Math.PI)*1.5/(2*Math.PI);
  Object.assign(info,{volumeError:r.maxResidual,reflection:reflect(1)/reflect(-1),lag,expected:delta/w.c,H:height(a),speed:delta/lag});
  near(lag,delta/w.c,.01);near(info.H,.024,.001);assert(info.reflection<.03);
 }
}
for(const name of Object.keys(lab)){
 const c=preset(name),p=profile(c);
 compare(c,'preview',c.gauges.map(x=>Array.from({length:2001},(_,i)=>sample(j=>p.eta(j,i/100),x))));
 compare(c,'published-iVoF-A',lab[name].published);
 fs.writeFileSync(name+'.json',JSON.stringify(c));
}
fs.writeFileSync('metrics.csv',rows.join('\n'));
fs.writeFileSync('runs.json',JSON.stringify(costs,null,2));
console.log(costs.filter(x=>x.name==='Flat'));
console.log('All numerical checks passed');
