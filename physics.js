"use strict";
const X=-2.813,L=14.972, tau=2*Math.PI;
function period(lambda,d,g=9.82){
 const k=tau/lambda;
 if(!(lambda>0 && d>0 && Number.isFinite(lambda+d))) throw Error("Check depth and wavelength");
 return tau/Math.sqrt(g*k*Math.tanh(k*d));
}
function wave(T,d,g=9.82){
 if(!(T>0 && d>0 && Number.isFinite(T+d))) throw Error("Generator must be submerged");
 const w=tau/T;
 let a=0,b=w*w/g+w/Math.sqrt(g*d);
 for(let i=0;i<54;i++){
  let k=(a+b)/2;
  if(g*k*Math.tanh(k*d)<w*w)a=k;else b=k;
 }
 const k=(a+b)/2,c=w/k;
 return {k,c,cg:c/2*(1+2*k*d/Math.sinh(2*k*d)),lambda:tau/k};
}
function preset(name){
 const lab=name.startsWith("WC");
 const bed=Array.from({length:401},(_,i)=>{
  let x=X+i*L/400;
  if(name==="Surf")return Math.min(.57,-.50+Math.max(0,x-.6)*.16);
  if(lab)return -.3+.153*Math.max(0,Math.min(1,x/1.51,(3.261-x)/.747));
  if(name==="Beach")return -.3+Math.max(0,x)*.055;
  if(name==="Sandbar")return -.3+.21*Math.exp(-(((x-3)/2)**2));
  if(name==="Reef")return -.3+.18*Math.exp(-(((x-2)/1.8)**4));
  return -.3;
 });
 return {version:1,phase:lab?tau*.2/1.5:0,name,bed,tide:0,angle:name==="Reef"?16:0,reef:name==="Reef"?.07:0,
 H:name==="Surf"?.30:name==="Beach"?.12:name==="WC3"?.101:name==="WC4"?.047:lab||name==="Flat"?.024:.062,T:name==="Surf"?2.2:name==="Beach"?3:1.5,g:9.82,
 mode:name==="WC4"?"Pair":"Regular",seed:42,count:6,lull:3,duration:20,rate:100,
 gauges:name==="Beach"?[-2,-1,0,1,2,3,4,4.5,5,5.5,6,6.5,7,7.5]:[-1.983,-1.311,-.76,-.453,-.205,.199,1.3,1.708,2.305,2.707,3.051,3.46,6.703,6.775,6.89,7.172,7.461,8.023,8.69,11.966]};
}
function components(c){
 if(c.mode==="Pair")return [[c.T,c.H,-c.phase],[1,.052,0]];
 if(c.mode!=="Spectrum")return [[c.T,c.H,-c.phase]];
 let seed=c.seed;
 const bins=Array.from({length:32},(_,i)=>{
  const r=(10+i)/16,sigma=r<=1?.07:.09;
  const S=r**-5*Math.exp(-1.25*r**-4)*3.3**Math.exp(-.5*((r-1)/sigma)**2);
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return [c.T/r,S,tau*seed/2**32];
 });
 const sum=bins.reduce((s,b)=>s+b[1],0);
 return bins.map(([T,S,p])=>[T,c.H*Math.sqrt(S/(2*sum)),p]);
}
function ramp(c,t){
 if(t<=0)return 0;
 let f=Math.min(1,t/(2*c.T));
 if(c.mode==="Sets"){
  const end=c.count*c.T,u=t%(end+c.lull);
  f=Math.max(0,Math.min(1,u/c.T,(end-u)/c.T));
 }
 return .5-.5*Math.cos(Math.PI*f);
}
function profile(c,y=0){
 const bed=c.bed.map((z,i)=>z+c.reef*Math.exp(-(((X+i*L/400-2)/1.5)**2)-y*y));
 const dx=L/400,angle=c.angle*Math.PI/180;
 let stop=401,breaker=null;
 const parts=components(c).map(([T,H,offset])=>{
  const src=wave(T,c.tide-bed[0],c.g),ky=src.k*Math.sin(angle);
  let phase=offset+ky*y,delay=y*Math.sin(angle)/src.cg,lastK,lastV;
  const nodes=[];
  for(let i=0;i<401;i++){
   const d=c.tide-bed[i];
   if(d<=0){stop=Math.min(stop,i);break}
   const w=wave(T,d,c.g),kx=Math.sqrt(w.k*w.k-ky*ky);
   if(!(kx>0)){stop=Math.min(stop,i);break}
   const v=w.cg*kx/w.k;
   if(i){phase+=dx*(kx+lastK)/2;delay+=dx*(1/v+1/lastV)/2}
   const h=H*Math.sqrt(src.cg*Math.cos(angle)/v);
   nodes.push({phase,delay,h,...w});
   lastK=kx;lastV=v;
  }
  return {nodes,omega:tau/T};
 });
 // Each spectral height h contributes h²/8 to variance. Hm0 = 4 sqrt(variance).
 // For a pair use the upper envelope, independent of instantaneous phase.
 const spectral=c.mode==="Spectrum";
 let previous=0;
 for(let i=0;i<stop;i++){
  let total=0;
  for(const part of parts){
   const h=part.nodes[i].h;
   total+=spectral?h*h:h;
  }
  const ratio=(spectral?Math.sqrt(2*total):total)/(c.tide-bed[i]);
  if(ratio>=.78){
   stop=i;breaker=X+dx*(i?i-1+(.78-previous)/(ratio-previous):0);
   break;
  }
  previous=ratio;
 }
 function eta(i,t){
  if(i>=stop)return 0;
  let sum=0;
  for(const p of parts){
   const n=p.nodes[i];
   sum+=n.h/2*ramp(c,t-n.delay)*Math.cos(n.phase-p.omega*t);
  }
  return sum;
 }
 return {bed,eta,stop,breaker,nodes:parts[0].nodes};
}
function sample(fn,x,n=400){
 const u=(x-X)*n/L,i=Math.min(n-1,Math.floor(u));
 return fn(i)*(1-(u-i))+fn(i+1)*(u-i);
}
// Linear time-domain mild-slope system at one carrier frequency.
// W eta_t = -q_x, q_t = -P eta_x. Cell centres and staggered faces.
function solve(c,N=800,sub=2){
 if(c.angle||c.reef||!["Regular","Sets"].includes(c.mode))throw Error("Tank needs normal regular waves or sets and zero lateral relief");
 const dx=L/N,dt=1/(c.rate*sub),P=[],W=[],Z=[],u=new Float64Array(N),q=new Float64Array(N+1);
 for(let i=0;i<N;i++){
  const d=c.tide-sample(j=>c.bed[j],X+(i+.5)*dx);
  if(d<.01)throw Error("Tank requires at least 1 cm water everywhere");
  const {c:v,cg}=wave(c.T,d,c.g);
  if(v*dt/dx>.9)throw Error("Reduce time step");
  P.push(v*cg);W.push(cg/v);Z.push(cg);
 }
 let budget=0,maxResidual=0,maxQ=0;
 const frames=[],traces=c.gauges.map(()=>[]);
 for(let step=0;step<=c.duration*c.rate*sub;step++){
  if(step%sub===0){
   const a=Float64Array.from({length:401},(_,i)=>{
    const x=i*N/400-.5,j=Math.max(0,Math.min(N-2,Math.floor(x)));
    return u[j]+(x-j)*(u[j+1]-u[j]);
   });
   frames.push(a);
   traces.forEach((r,j)=>r.push(sample(i=>a[i],c.gauges[j])));
   let mass=0;
   for(let i=0;i<N;i++){mass+=u[i]*W[i]*dx;maxQ=Math.max(maxQ,Math.abs(q[i]))}
   maxResidual=Math.max(maxResidual,Math.abs(mass-budget)/W[0]);
  }
  const t=(step+.5)*dt;
  for(let i=1;i<N;i++)q[i]-=dt/dx*.5*(P[i]+P[i-1])*(u[i]-u[i-1]);
  q[0]=Z[0]*(c.H*ramp(c,t)*Math.cos(tau*t/c.T+c.phase)-u[0]);
  q[N]=Z[N-1]*u[N-1];
  budget+=dt*(q[0]-q[N]);
  for(let i=0;i<N;i++)u[i]-=dt/dx/W[i]*(q[i+1]-q[i]);
 }
 return {frames,traces,maxResidual,maxQ,dx,dt};
}
if(typeof module!=="undefined")module.exports={X,L,ramp,wave,period,preset,components,profile,sample,solve};

