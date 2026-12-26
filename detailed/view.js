// A vertical PLIC slice repeated along y. Reconstructed elevations, overhangs
// and cavities come from the run. Froth and droplets are visual subgrid cues.
(() => {
  'use strict'
  const views = new WeakMap(), caches = new WeakMap()
  const clamp = (v, a=0, b=1) => Math.max(a, Math.min(b, v))
  const random = n => {
    n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
    n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  // Decode the water field once per frame. A disconnected surface facet
  // cannot remove the water below it: each cell has its own occupancy.
  function waterSpans(c,packed,columns,bed,step){
    const {cells:n,dx}=c, rows=n/8, base=packed[0]
    const field=new Uint8Array(n*rows)
    let pos=0
    for(let j=1;j<packed.length;j++){
      const word=packed[j],end=pos+(word>>>8)
      field.fill(word&255,pos,end)
      pos=end
    }
    if(pos!==field.length)throw Error('Incomplete water field')
    const spans=[]
    for(let j=0;j<columns.length;j++){
      const x=c.x0+(j+.5)*step,bottom=bed(x)
      const at=clamp((x-c.x0)/dx-.5,0,n-1)
      const i=Math.floor(at),l=i*rows,r=Math.min(n-1,i+1)*rows
      const weight=at-i
      // Match contour heights to nearby PLIC edges, while retaining the
      // number and order of wet intervals from the water field.
      function snap(z){
        let dist=.5*dx,answer=z
        for(const edge of columns[j]){
          if(Math.abs(edge-z)<dist){dist=Math.abs(edge-z);answer=edge}
        }
        return answer
      }
      let prev=0,low=0
      for(let k=0;k<=rows;k++){
        const f=k===rows?0:field[l+k]*(1-weight)+field[r+k]*weight
        if((prev>=127.5)!==(f>=127.5)){
          const z=base+(k-.5+(127.5-prev)/(f-prev))*dx
          // Never move a transition across a sampled wet or dry cell centre.
          const edge=clamp(snap(z),base+(k-.499)*dx,base+(k+.499)*dx)
          if(f>=127.5){
            low=z-bottom<dx ? bottom : Math.max(bottom,edge)
          }else{
            const top=edge
            if(top>low){
              spans.push([x,low,top,top])
            }
          }
        }
        prev=f
      }
    }
    // Filter the colour reference only. A small bubble directly over a
    // column should not brighten a stripe all the way down to the floor.
    const lights=new Float64Array(columns.length).fill(NaN)
    for(const s of spans){
      const j=Math.floor((s[0]-c.x0)/step)
      if(Number.isNaN(lights[j]))lights[j]=s[2]
    }
    for(const s of spans){
      const j=Math.floor((s[0]-c.x0)/step)
      let sum=0,weight=0
      for(let k=-6;k<=6;k++){
        const h=lights[j+k]
        if(!Number.isFinite(h)||Math.abs(h-s[2])>4*dx)continue
        const w=7-Math.abs(k)
        sum+=w*h
        weight+=w
      }
      if(weight)s[3]=sum/weight
    }
    return spans
  }
  function prepare(c) {
    const span = c.x1-c.x0, dx = c.dx, width = c.cells ? 4.2 : span*.72
    const bed = x => {
      let l=0,r=c.bed.length-1
      while(r-l>1){
        const m=(l+r)>>1
        if(c.bed[m][0]<x)l=m
        else r=m
      }
      const [a,b]=c.bed[l], [d,e]=c.bed[r]
      return b+(e-b)*clamp((x-a)/(d-a||1))
    }
    const history = [], recent = new Map(), cell = 2*dx, pitch = Math.ceil(span/cell)+16
    const key = (x,z) => Math.floor((x-c.x0)/cell)+pitch*Math.floor((z-c.z0)/cell)
    let previous = new Map()
    // Only the advected foam and emitted parcels need the previous frame.
    // Store that history separately so a seek can skip all intermediate meshes.
    function generate(f,historyOnly=false) {
      const src=c.frames[f], lines=[], saved=history[f]
      const count = Math.min(4096, (c.cells||Math.ceil(span/dx))*3)
      const columns = Array.from({length:count},()=>[])
      const step = span/count
      function project({a,b,d,e}){
        if(a>d){[a,d]=[d,a];[b,e]=[e,b]}
        for(let j=Math.max(0,Math.ceil((a-c.x0)/step-.5));j<count;j++){
          const xx=c.x0+(j+.5)*step
          if(xx>=d)break
          columns[j].push(b+(xx-a)*(e-b)/(d-a))
        }
      }
      for(let i=0;i<src.length;i+=6){
        let a=src[i],b=src[i+1],d=src[i+2],e=src[i+3],u=src[i+4],w=src[i+5]
        if(d<a){[a,d]=[d,a];[b,e]=[e,b]}
        const x=(a+d)/2,z=(b+e)/2,len=Math.hypot(d-a,e-b)
        if(!len || z<bed(x)-dx) continue
        const s={a,b,d,e,x,z,u,w,nx:(b-e)/len,nz:(d-a)/len}
        lines.push(s)
        if(saved)s.foam=saved.foam[lines.length-1]
        else project(s)
      }
      if(!saved){
        recordFoam(f,lines,columns,step)
        if(historyOnly)return
      }
      return reconstruct(lines,columns,step,project,f,count)
    }
    function recordFoam(f,lines,columns,step){
      const count=columns.length,advected=new Map(),emit=[]
      // Propagate surface whiteness using last frame's projected parcels.
      // Build frames in order even for reverse playback and random access.
      for(const s of lines){
        const {x,z,u,w}=s
        const j=clamp(Math.floor((x-c.x0)/step),0,count-1)
        const crossings=columns[j]
        const overturn=crossings.length>=3 && Math.max(...crossings)-Math.min(...crossings)>dx*2
        const hit=clamp((-w-.4)*.72)*clamp(Math.abs(u)*.8+Math.abs(s.nx))
        const bore=clamp((Math.abs(s.nx)-.32)*2)*clamp((Math.hypot(u,w)-.4)*.85)
        const burst=clamp(hit+bore*.7+(overturn?.22:0))
        let foam=burst
        const k=key(x,z)
        for(let h=-1;h<=1;h++)for(let v=-1;v<=1;v++){
          const old=previous.get(k+h+v*pitch)
          if(old)foam=Math.max(foam,old.foam*Math.exp(-1.5/c.fps-Math.hypot(old.x-x,old.z-z)*.065/dx))
        }
        s.foam=foam
        const xx=x+u/c.fps, zz=z+w/c.fps, bucket=key(xx,zz)
        if(foam>.015 && foam>(advected.get(bucket)?.foam||0))advected.set(bucket,{x:xx,z:zz,foam})
        if(burst<.17)continue
        const rate=burst*(1300+2800*hit+1400*overturn)*dx/c.fps
        let seed=f*65537+emit.length*197+Math.round((x+z)*5001)
        for(let m=rate+random(seed++);m>=1;m--){
          const speed=.35+.65*Math.hypot(u,w)
          emit.push([x,(random(seed++)-.5)*width,z,
            u*.72+speed*(random(seed++)-.5),speed*(random(seed++)-.5),
            Math.max(0,w)*.45+speed*(.15+.77*random(seed++)),.0006+.004*random(seed++)**2])
        }
      }
      previous=advected
      history.push({foam:Float64Array.from(lines,s=>s.foam),emit})
    }
    function reconstruct(lines,columns,step,project,f,count){
      // Stitch small reconstruction gaps without collapsing vertical crossings.
      const ends=new Map(), pairs=[]
      for(const s of lines)for(const [a,b] of [['a','b'],['d','e']]){
        const k=key(s[a],s[b]),end={s,a,b}
        for(let h=-1;h<=1;h++)for(let v=-1;v<=1;v++){
          for(const other of ends.get(k+h+v*pitch)||[]){
            if(other.s===s)continue
            const dist=Math.hypot(s[a]-other.s[other.a],s[b]-other.s[other.b])
            if(dist<.58*dx)pairs.push({end,other,dist})
          }
        }
        if(!ends.has(k))ends.set(k,[])
        ends.get(k).push(end)
      }
      // Resolve the nearest matches first so tiny face fragments don't steal a neighbour.
      for(const {end,other} of pairs.sort((a,b)=>a.dist-b.dist)){
        if(end.linked||other.linked)continue
        end.linked=other.linked=true
        const {s,a,b}=end,o=other.s
        s[a]=o[other.a]=(s[a]+o[other.a])*.5
        s[b]=o[other.b]=(s[b]+o[other.b])*.5
        const sign=s.nx*o.nx+s.nz*o.nz<0?-1:1
        s[a+'N']=o[other.a+'N']=[s.nx+o.nx*sign,s.nz+o.nz*sign,(o.foam+s.foam)*.5]
      }
      columns.forEach(column=>column.length=0)
      lines.forEach(project)
      if(c.phase?.[f]){
        const spans=waterSpans(c,c.phase[f],columns,bed,step)
        return {lines,spans,step}
      }
      // Legacy single-pulse clips only store segments.
      // A downward ray starts in air. An odd number of crossings ends in
      // water at the bed. Small mismatches between adjacent PLIC facets can
      // flip this parity for a few columns, exposing the bed through a slit.
      for(const zs of columns)zs.sort((a,b)=>b-a)
      const spans=[]
      const columnX=j=>c.x0+(j+.5)*step
      const tide=c.tide??.4
      for(let j=0;j<count;j++){
        const x=columnX(j),bottom=bed(x),zs=columns[j]
        let joinBottom=false
        if(zs.length%2===0 && bottom<tide){
          // Only bridge short runs bounded by water on both sides. Recover
          // the bottom interval independently of any sheet suspended above.
          let l=j-1,r=j+1
          const limit=Math.ceil(3*dx/step)
          while(l>=0 && j-l<=limit && columns[l].length%2===0)l--
          while(r<count && r-j<=limit && columns[r].length%2===0)r++
          if(l>=0 && r<count && r-l-1<=limit){
            const left=columns[l].at(-1),right=columns[r].at(-1)
            if(left>bed(columnX(l)) && right>bed(columnX(r))){
              const estimate=left+(right-left)*(j-l)/(r-l)
              const lowest=zs.at(-1)??Infinity
              if(lowest<estimate+dx*.5)joinBottom=true
              else if(estimate>bottom)spans.push([x,bottom,estimate,zs[0]??estimate])
            }
          }
        }
        for(let k=0;k<zs.length;k+=2){
          const top=zs[k],low=joinBottom&&k===zs.length-2?bottom:Math.max(bottom,zs[k+1]??bottom)
          if(top>low)spans.push([x,low,top,zs[0]])
        }
      }
      return {lines,spans,step}
    }
    // Cache only display geometry at WebGL precision. Keep the column index
    // instead of rounding x, so diagnostics still sample exact solver centres.
    const packed=new Map()
    let bytes=0,nextSection=0,full=false
    const budget=64*1024*1024
    function store(f,{lines,spans,step}){
      const values=new Float32Array(lines.length*11+spans.length*4)
      let i=0
      for(const s of lines){
        values[i++]=s.a;values[i++]=s.b;values[i++]=s.d;values[i++]=s.e;values[i++]=s.foam
        values.set(s.aN||[s.nx,s.nz,s.foam],i);i+=3
        values.set(s.dN||[s.nx,s.nz,s.foam],i);i+=3
      }
      for(const [x,low,top,light] of spans){
        values[i++]=Math.floor((x-c.x0)/step)
        values[i++]=low;values[i++]=top;values[i++]=light
      }
      const entry={values,step,count:lines.length}
      packed.set(f,entry)
      bytes+=values.byteLength
      while(bytes>budget){
        full=true
        const first=packed.keys().next().value
        bytes-=packed.get(first).values.byteLength
        packed.delete(first)
      }
      return entry
    }
    function restore({values:v,step,count}){
      const lines=[],spans=[]
      let i=0
      for(;i<count*11;i+=11){
        lines.push({a:v[i],b:v[i+1],d:v[i+2],e:v[i+3],foam:v[i+4],
          aN:[v[i+5],v[i+6],v[i+7]],dN:[v[i+8],v[i+9],v[i+10]]})
      }
      for(;i<v.length;i+=4)spans.push([c.x0+(v[i]+.5)*step,v[i+1],v[i+2],v[i+3]])
      return {lines,spans,step}
    }
    function advance(limit,deadline){
      while(history.length<limit){
        generate(history.length,true)
        if(performance.now()>=deadline)break
      }
      return history.length
    }
    // Idle work never evicts frames just to fill the cache.
    function warm(deadline){
      while(!full&&nextSection<history.length&&performance.now()<deadline){
        const f=nextSection++
        if(!packed.has(f))store(f,generate(f))
      }
      return full||nextSection===c.frames.length
    }
    return {span,width,bed,advance,warm,get(f){
      if(recent.has(f))return recent.get(f)
      while(history.length<f)generate(history.length,true)
      // Use the same representation on first display, idle warm-up and seek.
      const section=restore(packed.get(f)||store(f,generate(f)))
      const drops=[]
      for(let j=Math.max(0,f-Math.ceil(.7*c.fps));j<=f;j++){
        const t=(f-j)/c.fps
        for(const [a,b,d,u,v,w,r] of history[j].emit){
          const x=a+u*t,z=d+w*t-4.905*t*t
          if(z>bed(x)&&z>d-.04)drops.push([x,b+v*t,z,r])
        }
      }
      section.drops=drops
      // Share geometry between the section, diagnostics and camera, with
      // bounded storage even on a long or high-resolution recording.
      if(recent.size>=4)recent.delete(recent.keys().next().value)
      recent.set(f,section)
      return section
    }}
  }
  const vertex=`#version 300 es
    in vec3 p, n;
    in float layer;
    uniform vec3 eye, right, up, forward;
    uniform vec2 size;
    uniform float zoom;
    uniform bool side;
    out vec3 pos, normal;
    flat out int mode;
    void main(){
      pos=p;normal=n;mode=int(layer);
      vec3 v=p-eye;
      float w=side?zoom:dot(v,forward);
      gl_Position=vec4(2.3*dot(v,right)*size.y/size.x,2.3*dot(v,up),side?0.:1.0002*w-.015,w);
      if(mode==0)gl_Position=vec4(p.xy,.99999,1.);
      if(mode==4)gl_PointSize=clamp(n.x*size.y*2.3/w,1.55,14.);
    }`
  const fragment=`#version 300 es
    precision highp float;
    uniform vec3 eye, right, up, forward;
    uniform vec2 size;
    uniform float time;
    uniform bool side;
    in vec3 pos, normal;
    flat in int mode;
    out vec4 color;
    float hash(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.1137,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    vec3 sky(vec3 r){
      float light=max(0.,dot(r,normalize(vec3(-.42,.84,.34))));
      return mix(vec3(.84,.94,1.),vec3(.08,.32,.57),pow(clamp(r.z,0.,1.),.46))+
        vec3(1.,.89,.7)*(.3*pow(light,8.)+2.5*pow(light,380.));
    }
    void main(){
      vec3 col;
      if(mode==0){
        vec2 k=(gl_FragCoord.xy-.5*size)*2./size.y;
        col=mix(vec3(.062,.16,.24),vec3(.29,.50,.66),gl_FragCoord.y/size.y);
      }else if(mode==1){
        vec2 q=pos.xy+vec2(0.,pos.z);
        float grain=hash(floor(q*430.));
        col=vec3(.72,.52,.3)*(.76+.16*grain+.1*noise(q*8.)+.05*sin(66.*q.x+4.*sin(q.y*4.)));
      }else if(mode==3){
        col=mix(vec3(.005,.075,.13),vec3(.03,.55,.56),exp(-5.*max(0.,normal.x-pos.z)));
      }else if(mode==4){
        float r=length(gl_PointCoord-.5);
        if(r>.5)discard;
        col=vec3(1.)-vec3(.36,.21,.14)*r;
      }else{
        vec2 p=pos.xy+vec2(.45*pos.z-.23*time,0.);
        vec3 v=normalize(eye-pos);
        vec3 n=normalize(vec3(normal.x,0.,normal.y));
        if(dot(v,n)<0.)n=-n;
        n=normalize(n+vec3(.042*(noise(p*25.)-.5),.068*(noise(p*47.+.2*time)-.5),0.));
        vec3 refl=reflect(-v,n);
        float fres=.02+.98*pow(1.-clamp(dot(n,v),0.,1.),5.);
        vec3 trans=mix(vec3(.004,.105,.16),vec3(.01,.48,.44),max(0.,n.z)*.78);
        col=mix(trans,sky(refl),fres)+.16*sky(refl);
        float froth=normal.z*(.62+.62*noise(p*15.)+.48*noise(p*72.)+.24*hash(floor(p*300.)));
        col=mix(col,vec3(.88,.98,1.)*(.78+.25*noise(p*75.)),smoothstep(.14,.82,froth));
        if(side)col=mix(vec3(.025,.48,.57),vec3(1.),normal.z);
      }
      color=vec4(pow(max(col,vec3(0.)),vec3(.4545)),1.);
    }`
  function webgl(gl) {
    const program=gl.createProgram()
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type)
      gl.shaderSource(shader,src);gl.compileShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program,shader)
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    const loc=k=>gl.getUniformLocation(program,k)
    function mesh(){
      const vao=gl.createVertexArray(),buffer=gl.createBuffer()
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
      for(const [k,n,offset] of [['p',3,0],['n',3,12],['layer',1,24]]){
        const i=gl.getAttribLocation(program,k)
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i,n,gl.FLOAT,false,28,offset)
      }
      return {vao,buffer}
    }
    const fixed=mesh(),fluid=mesh()
    let fixedBed=null,fixedCount=0,data=new Float32Array(0),used=0
    function vertexAt(x,y,z,nx,ny,nz,layer){
      data[used++]=x;data[used++]=y;data[used++]=z
      data[used++]=nx;data[used++]=ny;data[used++]=nz;data[used++]=layer
    }
    // After writing corners A, B, C, repeat A and C before corner D.
    function repeatDiagonal(){
      data.copyWithin(used,used-21,used-14)
      data.copyWithin(used+7,used-7,used)
      used+=14
    }
    function staticMesh(c,Y){
      const v=[]
      const quad=(a,b,d,e)=>v.push(...a,...b,...d,...a,...d,...e)
      for(const [x,y] of [[-1,-1],[3,-1],[-1,3]])v.push(x,y,0,0,0,1,0)
      const sand=(x,y,z)=>[x,y,z,0,1,0,1]
      for(let i=1;i<c.bed.length;i++){
        const [x,z]=c.bed[i-1],[u,w]=c.bed[i]
        quad(sand(x,-Y,z),sand(u,-Y,w),sand(u,Y,w),sand(x,Y,z))
        quad(sand(x,-Y,z),sand(u,-Y,w),sand(u,-Y,c.z0-.07),sand(x,-Y,c.z0-.07))
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,fixed.buffer)
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW)
      fixedBed=c.bed
      fixedCount=v.length/7
    }
    return (c,f,side,D,A,cam,W,H)=>{
      const {lines,spans,step,drops}=A, Y=D.width/2
      const a=side?0:cam.az,b=side?0:cam.el, zoom=side?Math.max(D.span*H/W,c.z1-c.z0)*1.25:cam.r
      const sin=Math.sin,cos=Math.cos
      const forward=[sin(a)*cos(b),cos(a)*cos(b),-sin(b)]
      const target=side?[(c.x0+c.x1)/2,0,(c.z0+c.z1)/2]:cam.center
      gl.viewport(0,0,W,H)
      gl.uniform3fv(loc('eye'),target.map((v,i)=>v-zoom*forward[i]))
      gl.uniform3fv(loc('forward'),forward)
      gl.uniform3f(loc('right'),cos(a),-sin(a),0)
      gl.uniform3f(loc('up'),sin(a)*sin(b),cos(a)*sin(b),cos(b))
      gl.uniform2f(loc('size'),W,H)
      gl.uniform1f(loc('zoom'),zoom)
      gl.uniform1i(loc('side'),+side)
      gl.uniform1f(loc('time'),f/c.fps)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      if(side)gl.disable(gl.DEPTH_TEST);else gl.enable(gl.DEPTH_TEST)
      gl.bindVertexArray(fixed.vao)
      if(fixedBed!==c.bed)staticMesh(c,Y)
      gl.drawArrays(gl.TRIANGLES,0,fixedCount)
      gl.bindVertexArray(fluid.vao)
      gl.bindBuffer(gl.ARRAY_BUFFER,fluid.buffer)
      const count=6*(spans.length+lines.length),needed=7*(count+drops.length)
      if(!needed)return
      if(needed>data.length){
        let capacity=data.length||1024
        while(capacity<needed)capacity*=2
        data=new Float32Array(capacity)
        gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW)
      }
      used=0
      for(const [x,low,top,surface] of spans){
        const l=x-step*.501,r=x+step*.501
        vertexAt(l,-Y,top,surface,0,0,3)
        vertexAt(r,-Y,top,surface,0,0,3)
        vertexAt(r,-Y,low,surface,0,0,3)
        repeatDiagonal()
        vertexAt(l,-Y,low,surface,0,0,3)
      }
      const delta=side?zoom/H:0
      for(const s of lines){
        const a=s.aN,b=s.dN
        const ax=a?a[0]:s.nx,ay=a?a[1]:s.nz,af=a?a[2]:s.foam
        const bx=b?b[0]:s.nx,by=b?b[1]:s.nz,bf=b?b[2]:s.foam
        vertexAt(s.a,-Y,s.b-delta,ax,ay,af,2)
        vertexAt(s.d,-Y,s.e-delta,bx,by,bf,2)
        vertexAt(s.d,Y,s.e+delta,bx,by,bf,2)
        repeatDiagonal()
        vertexAt(s.a,Y,s.b+delta,ax,ay,af,2)
      }
      for(const [x,y,z,r] of drops)vertexAt(x,y,z,r,0,0,4)
      gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,used)
      gl.drawArrays(gl.TRIANGLES,0,count)
      gl.drawArrays(gl.POINTS,count,drops.length)
    }
  }
  function fallback(ctx){
    return (c,f,side,D,A,cam,W,H)=>{
      const scale=Math.min(W/D.span,H/(c.z1-c.z0))
      ctx.setTransform(1,0,0,1,0,0)
      ctx.fillStyle='#dceef6';ctx.fillRect(0,0,W,H)
      ctx.setTransform(scale,0,0,-scale,(W-D.span*scale)/2-c.x0*scale,(H+(c.z0+c.z1)*scale)/2)
      ctx.fillStyle='#d0af7e';ctx.beginPath()
      for(const [x,z] of c.bed)ctx.lineTo(x,z)
      ctx.lineTo(c.x1,c.z0);ctx.lineTo(c.x0,c.z0);ctx.fill()
      ctx.fillStyle='#08798a'
      for(const [x,l,h] of A.spans)ctx.fillRect(x-A.step/2,l,A.step+1/scale,h-l)
      ctx.lineWidth=2/scale
      for(const s of A.lines){
        ctx.strokeStyle=s.foam>.24?'white':'#29c4b8'
        ctx.beginPath();ctx.moveTo(s.a,s.b);ctx.lineTo(s.d,s.e);ctx.stroke()
      }
      ctx.fillStyle='white'
      for(const [x,,z,r] of A.drops){ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);ctx.fill()}
    }
  }
  function create(canvas){
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:false})
    let render=gl?webgl(gl):fallback(canvas.getContext('2d'))
    let c,D,f,side,A,drag
    const cam={}
    function reset(){
      cam.r=D.span*.65;cam.az=-.24;cam.el=.13
      cam.center=[c.x0+D.span*.625,0,c.z0+.33*(c.z1-c.z0)]
      if(c.cells){
        const shore=c.bed.find(([x,z])=>z>=(c.tide||0))
        cam.center=[shore?Math.max(c.x0+1,shore[0]-1.95):c.x0+.46*D.span,0,(c.tide||0)+.04]
        cam.r=4.25
        cam.el=.16
      }
    }
    function draw(){
      const ratio=Math.min(2,window.devicePixelRatio||1)
      const W=Math.round(canvas.clientWidth*ratio),H=Math.round(canvas.clientHeight*ratio)
      if(!W||!H)return
      if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
      render(c,f,side,D,A,cam,W,H)
    }
    canvas.addEventListener('webglcontextlost',e=>e.preventDefault())
    canvas.addEventListener('webglcontextrestored',()=>{render=webgl(gl);draw()})
    canvas.style.touchAction='none'
    canvas.addEventListener('dblclick',()=>{reset();draw()})
    canvas.addEventListener('pointerdown',e=>{
      canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]
    })
    canvas.addEventListener('lostpointercapture',()=>{drag=null})
    canvas.addEventListener('pointermove',e=>{
      if(!drag||side||!canvas.hasPointerCapture(e.pointerId))return
      const x=e.clientX-drag[0],y=e.clientY-drag[1]
      drag=[e.clientX,e.clientY]
      if(e.shiftKey){
        const k=cam.r/(1.15*canvas.clientHeight)
        cam.center[0]=clamp(cam.center[0]-x*k,c.x0,c.x1)
        cam.center[2]=clamp(cam.center[2]+y*k,c.z0,c.z1)
      }else{
        cam.az=clamp(cam.az+x*.006,-1.1,1.1)
        cam.el=clamp(cam.el+y*.006,.01,1.5)
      }
      draw()
    })
    canvas.addEventListener('wheel',e=>{
      if(side)return
      e.preventDefault()
      cam.r=clamp(cam.r*Math.exp(e.deltaY*.001),D.span*.075,D.span*3)
      draw()
    },{passive:false})
    return (clip,index,cut)=>{
      if(clip!==c){
        c=clip
        D=geometry(c);reset()
      }
      f=clamp(Math.round(index),0,c.frames.length-1);side=cut
      A=D.get(f);draw()
    }
  }
  function geometry(c){
    if(!caches.has(c))caches.set(c,prepare(c))
    return caches.get(c)
  }
  window.warmBreaker=(clip,deadline)=>geometry(clip).warm(deadline)
  window.prepareBreaker=(clip,limit,deadline)=>geometry(clip).advance(Math.min(limit,clip.frames.length),deadline)
  window.breakerSection=(clip,index)=>geometry(clip).get(index)
  window.paintBreaker=(canvas,clip,frameIndex,side=false)=>{
    if(!views.has(canvas))views.set(canvas,create(canvas))
    views.get(canvas)(clip,frameIndex,side)
  }
})()







