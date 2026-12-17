import {advanceWater} from '../swash.js'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const data = JSON.parse(readFileSync(new URL('noaa.json', import.meta.url)))
const g = 9.81, depth = 1, slope = 19.85, dry = 1e-3, cutoff = 1e-3
const scale = Math.sqrt(depth / g)
const bed = x => Math.max(-depth, -x / slope)
const profiles = ['H_over_d,dx_m,cfl,t_star,x_star,lab_eta_star,model_eta_star,model_depth_m']
const fronts = ['H_over_d,dx_m,cfl,t_star,x_star,vertical_runup_star']

function simulate(H, dx, cfl) {
  const start = performance.now()
  const n = Math.round(120 / dx)
  const [b,h,q,u,dh,dq] = Array.from({length:6}, () => new Float64Array(n+2))
  const x = i => (i-.5)*dx-20
  const gamma = Math.sqrt(.75 * H)
  const center = slope + Math.acosh(Math.sqrt(20))/gamma
  for (let i=1; i<=n; ++i) {
    b[i] = bed(x(i))
    const eta = H ? depth*H / Math.cosh(gamma*(x(i)/depth-center))**2 : 0
    h[i] = Math.max(0,eta-b[i])
    q[i] = -Math.sqrt(g*depth*(1+H))*eta*h[i]/(depth+eta)
  }
  b[0]=b[1]
  b[n+1]=b[n]
  const volume = () => h.subarray(1,n+1).reduce((a,v)=>a+v,0)*dx
  const v0 = volume()
  const snapshots = []
  let t=0, maxDt=0, steps=0, maxRun=-Infinity, peakTime, volumeError=0, maxSpeed=0
  const end = H===.3 ? 60 : H ? 70 : 5
  for(let tick=1; tick<=end*10; ++tick) {
    const target = tick/10*scale
    while(t<target) {
      let speed=0
      for(let i=1;i<=n;++i) {
        u[i] = h[i]>dry ? q[i]/h[i] : 0
        speed = Math.max(speed,Math.abs(u[i])+Math.sqrt(g*h[i]))
        maxSpeed = Math.max(maxSpeed,Math.abs(u[i]))
      }
      const dt=Math.min(target-t,cfl*dx/speed)
      maxDt=Math.max(dt,maxDt)
      h[0]=h[1]; h[n+1]=h[n]
      u[0]=-u[1]; u[n+1]=-u[n]
      advanceWater(b,h,q,u,dh,dq,n,g,dry,dt/dx)
      steps++
      t+=dt
    }
    volumeError=Math.max(volumeError,Math.abs(volume()-v0))
    let first=1
    while(first<=n && h[first]<cutoff) ++first
    assert(first>1 && first<=n)
    const shore=x(first-1)+dx*(cutoff-h[first-1])/(h[first]-h[first-1])
    const run=bed(shore)/depth
    if(run>maxRun) {maxRun=run; peakTime=tick/10}
    fronts.push([H,dx,cfl,tick/10,shore/depth,run].join(','))
    const observed=data[H]?.[tick/10]
    if(!observed) continue
    let squared=0, wet=0
    for(const [X,Z] of observed) {
      const index=(X*depth+20)/dx+.5, i=Math.floor(index)
      const local=h[i]+(index-i)*(h[i+1]-h[i])
      const predicted=(local+bed(X*depth))/depth
      if(local>=cutoff) {
        squared+=(predicted-Z)**2
        wet++
      }
      profiles.push([H,dx,cfl,tick/10,X,Z,local>=cutoff?predicted:'',local].join(','))
    }
    assert(wet>0)
    snapshots.push({time:tick/10, wet, total:observed.length, etaRMSE:Math.sqrt(squared/wet),
      firstSampleX:Math.min(...observed.map(p=>p[0])), shoreX:shore/depth})
  }
  assert(volumeError<1e-9)
  if(!H) assert(maxSpeed<1e-10)
  return {H, dx, cfl, steps, maxDt, volumeError, maxSpeed, maxRun, peakTime, snapshots,
    wallSeconds:(performance.now()-start)/1000}
}

const runs=[simulate(0,.05,.45)]
for(const H of [.0185,.3]) {
  for(const dx of [.1,.05,.025]) runs.push(simulate(H,dx,.45))
  runs.push(simulate(H,.05,.225))
}
for(const [name,lines] of Object.entries({'profiles.csv':profiles,'shore.csv':fronts})) {
  writeFileSync(new URL(name,import.meta.url),lines.join('\n')+'\n')
}
writeFileSync(new URL('results.json',import.meta.url),JSON.stringify(runs,null,2))
console.table(runs.map(({snapshots,...r})=>r))




// Connect predicted elevations sampled at the experimental positions.
const svg=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 990" font-family="Segoe UI,sans-serif" fill="#18344a"><rect width="1100" height="990" fill="#f7fafc"/>',
  '<text x="30" y="36" font-size="22">NOAA canonical beach  /  Surface elevation η/d</text>',
  '<text x="700" y="35" fill="#006579">━   Shallow water, Δx/d 0.025</text><text x="945" y="35" fill="#b0481c">●   Measured</text>']
const rows = profiles.slice(1).map(line=>line.split(','))
for(const [column,r] of runs.filter(r=>r.dx===.025).entries()) {
  const x0=60+column*540
  svg.push(`<text x="${x0}" y="75">H/d = ${r.H}  ·  x/d increases offshore</text>`)
  const top=column ? .4 : .08, bottom=column ? -.1 : -.02
  const X=v=>x0+15*(v+8)
  for(const [row,s] of r.snapshots.entries()) {
    const y0=110+row*175
    const Y=v=>y0+110*(top-v)/(top-bottom)
    svg.push(`<text x="${x0}" y="${y0-8}" font-size="13">t* = ${s.time}    ·    wet RMSE ${s.etaRMSE.toFixed(4)}    ·    n = ${s.wet}/${s.total}</text>`)
    for(const z of [top,0,bottom]) {
      svg.push(`<path stroke="#cedbe1" d="M${x0} ${Y(z)}h450"/><text text-anchor="end" font-size="12" x="${x0-5}" y="${Y(z)+5}">${z}</text>`)
    }
    for(const x of [-8,0,10,20]) svg.push(`<text font-size="12" text-anchor="middle" x="${X(x)}" y="${y0+128}">${x}</text>`)
    const points=rows.filter(p=>+p[0]===r.H && +p[1]===r.dx && +p[3]===s.time)
    const line=points.filter(p=>p[6]!=='').map(p=>X(+p[4])+','+Y(+p[6])).join(' ')
    svg.push(`<polyline stroke="#006579" fill="none" stroke-width="2" points="${line}"/>`)
    for(const p of points) svg.push(`<circle fill="#b0481c" r="2" cx="${X(+p[4])}" cy="${Y(+p[5])}"/>`)
  }
}
svg.push('</svg>')
writeFileSync(new URL('comparison.svg',import.meta.url),svg.join('\n'))
