"use strict";
function advanceWater(b,h,q,u,dh,dq,n,g,dry,ratio){
  let inflow=0;
  // Hydrostatic reconstruction. Subtract cell hydrostatic pressure
  // on both faces to avoid cancellation in the momentum update.
  for(let i=0;i<=n;++i) {
    const j=i+1, z=Math.max(b[i],b[j])
    const L=Math.max(0,h[i]+b[i]-z), R=Math.max(0,h[j]+b[j]-z)
    const a=Math.max(Math.abs(u[i])+Math.sqrt(g*L), Math.abs(u[j])+Math.sqrt(g*R))
    const m=L*u[i], p=R*u[j]
    const mass=.5*(m+p-a*(R-L))
    const adv=.5*(m*u[i]+p*u[j]-a*(p-m))
    const pressure=.25*g*(R*R-L*L)
    if(i===0)inflow=mass;
    dh[i]-=mass; dh[j]=mass
    dq[i]-=adv+pressure; dq[j]=adv-pressure
  }
  for(let i=1;i<=n;++i) {
    h[i]+=ratio*dh[i]
    if(!(h[i]>=0)) throw Error('Invalid depth')
    q[i]=h[i]>dry ? q[i]+ratio*dq[i] : 0
  }
  return inflow;
}

function solveSwash(c,n=800){
  const {sample,components,ramp,X,L}=typeof module==='undefined'?window.swashInputs:require('./physics');
  if(c.angle||c.reef)throw Error("Beach flow requires 0° approach and zero reef relief.");
  const dx=L/n,g=c.g,dry=.0002,edge=.002;
  const [b,h,q,u,dh,dq]=Array.from({length:6},()=>new Float64Array(n+2));
  for(let i=1;i<=n;i++){
    b[i]=sample(j=>c.bed[j],X+(i-.5)*dx);
    h[i]=Math.max(0,c.tide-b[i]);
  }
  b[0]=b[1];b[n+1]=b[n];
  const depth=h[1],speed0=Math.sqrt(g*depth),parts=components(c);
  if(depth<.02||b[n]<=c.tide)throw Error("Keep the inlet submerged and raise the right end above the tide.");
  const volume=()=>h.subarray(1,n+1).reduce((a,v)=>a+v,0)*dx;
  const frames=[],velocity=[],shore=[],traces=c.gauges.map(()=>[]);
  let t=0,budget=volume(),maxResidual=0;
  for(let tick=0;tick<=c.duration*c.rate;tick++){
    const target=tick/c.rate;
    while(t<target){
      let eta=0;
      for(const [T,H,phase] of parts)eta+=H/2*Math.cos(2*Math.PI*t/T-phase);
      const incident=depth+ramp(c,t)*eta;
      if(incident<=dry||h[1]<=dry)throw Error("Reduce wave height or deepen the inlet.");
      // Prescribe the incident characteristic and retain outgoing backwash.
      const plus=4*Math.sqrt(g*incident)-2*speed0;
      const minus=q[1]/h[1]-2*Math.sqrt(g*h[1]);
      if(plus<=minus)throw Error("Inlet dried out. Reduce forcing.");
      h[0]=(plus-minus)**2/(16*g);
      u[0]=(plus+minus)/2;
      let speed=Math.abs(u[0])+Math.sqrt(g*h[0]);
      for(let i=1;i<=n;i++){
        u[i]=h[i]>dry?q[i]/h[i]:0;
        speed=Math.max(speed,Math.abs(u[i])+Math.sqrt(g*h[i]));
      }
      h[n+1]=h[n];u[n+1]=-u[n];
      const dt=Math.min(target-t,.45*dx/speed);
      budget+=dt*advanceWater(b,h,q,u,dh,dq,n,g,dry,dt/dx);
      // Semi-implicit quadratic bed drag.
      for(let i=1;i<=n;i++)if(h[i]>dry)q[i]/=1+.004*dt*Math.abs(q[i])/(h[i]*h[i]);
      t+=dt;
    }
    maxResidual=Math.max(maxResidual,Math.abs(volume()-budget));
    const surface=new Float64Array(401),flow=new Float64Array(401);
    for(let j=0;j<=400;j++){
      const k=.5+j*n/400,i=Math.floor(k),f=k-i;
      const l=Math.max(1,i),r=Math.min(n,i+1);
      const d=(1-f)*h[l]+f*h[r];
      // Interpolate water levels across wet cells so a bed kink cannot tilt still water.
      // At the shoreline keep the depth rule to avoid averaging in exposed land.
      const floor=c.bed[j]-c.tide;
      const level=h[l]>dry&&h[r]>dry
        ? (1-f)*(b[l]+h[l]-c.tide)+f*(b[r]+h[r]-c.tide)
        : floor+d;
      const wet=level-floor>dry;
      surface[j]=wet?level:floor;
      flow[j]=wet?((1-f)*q[l]+f*q[r])/d:0;
    }
    let m=1;
    while(m<n&&h[m+1]>edge)m++;
    if(m===n)throw Error("Water reached the end wall. Raise the beach or lower the forcing.");
    shore.push(X+dx*(m-.5+(h[m]-edge)/(h[m]-h[m+1])));
    frames.push(surface);velocity.push(flow);
    traces.forEach((a,j)=>{
      const x=c.gauges[j],v=sample(i=>surface[i],x);
      a.push(v+c.tide-sample(i=>c.bed[i],x)>dry?v:null);
    });
  }
  return {frames,velocity,shore,traces,maxResidual};
}
if(typeof module!=='undefined')module.exports={advanceWater,solveSwash};
else window.swashInputs={sample,components,ramp,X,L};

