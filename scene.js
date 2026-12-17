// Native WebGL, metres, z up. Only the optics are illustrative.
// Every row samples the same profile function used by the section.
(() => {
  const nx = 401, ny = 97, dx = 14.972 / (nx - 1), dy = 8 / (ny - 1)
  const vertex = `
    attribute vec3 point, normal;
    uniform vec3 eye, right, up, forward;
    uniform float aspect;
    varying vec3 pos, norm;
    void main() {
      pos = point;
      norm = normal;
      vec3 v = point - eye;
      float w = dot(forward, v);
      gl_Position = vec4(2.25 * dot(right,v)/aspect, 2.25 * dot(up,v), 1.0005*w - .05, w);
    }`
  const fragment = `
    precision highp float;
    uniform vec3 eye;
    uniform int material;
    uniform float clock;
    uniform sampler2D ground;
    uniform vec2 levels;
    varying vec3 pos, norm;
    const vec3 sun = vec3(-.48,.80,.36);
    float height(vec2 p) {
      vec2 uv = ((p+vec2(2.813,4.))/vec2(14.972,8.) * vec2(400.,96.) + .5)/vec2(401.,97.);
      return mix(levels.x, levels.y, texture2D(ground,uv).r);
    }
    float hash(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    vec3 sand(vec2 p) {
      float ripple=sin(39.*p.x+2.*sin(5.*p.y+3.*p.x)+.4*sin(16.*p.y));
      float grain=hash(floor(p*230.));
      return vec3(.72,.55,.32)*(.88+.1*ripple+.16*grain);
    }
    vec3 sky(vec3 ray) {
      float l = max(0.,dot(ray,sun));
      return mix(vec3(.85,.94,.98),vec3(.16,.42,.69),sqrt(clamp(ray.z,0.,1.)))
        + vec3(1.,.94,.78)*(.3*pow(l,12.)+2.*pow(l,200.)+5.*pow(l,1500.));
    }
    void main() {
      vec3 n=normalize(norm);
      vec3 view=normalize(eye-pos);
      vec3 col;
      if (material==0) {
        col=sand(pos.xy)*(.51+.68*max(0.,dot(n,sun)));
      } else {
        // Refract into water. Iterate a local plane intersection against
        // a quantised bed texture. Geometry itself remains full precision.
        vec3 d=refract(-view,n,1./1.333);
        float dist=0.;
        for (int j=0;j<4;j++) {
          dist=max(0.,pos.z-height(pos.xy+dist*d.xy))/max(.18,-d.z);
        }
        vec3 transmission=exp(-vec3(5.8,2.55,1.9)*dist);
        vec3 scatter=vec3(.006,.156,.196);
        col=mix(scatter,sand(pos.xy+dist*d.xy)*vec3(.82,1.,1.1),transmission);
        float fresnel=.0204+.9796*pow(1.-clamp(dot(view,n),0.,1.),5.);
        col=mix(col,sky(reflect(-view,n)),fresnel);
        if(material==1 && norm.z>1.001){
          float bubbles=hash(floor(pos.xy*75.+vec2(-clock*6.,0.)));
          float patchiness=.72+.16*sin(19.*pos.y+clock*3.)+.12*sin(34.*pos.x+6.*pos.y);
          col=mix(col,vec3(.94,.99,1.),clamp((norm.z-1.)*patchiness*(.52+bubbles),0.,.98));
        }
        if(material==2) col=mix(vec3(.012,.14,.17),col,.22);
      }
      gl_FragColor=vec4(pow(max(col,vec3(0.)),vec3(.45455)),1.);
    }`

  function create(canvas) {
    const gl = canvas.getContext('webgl', {alpha:false, antialias:true})
    if (!gl) {
      const ctx = canvas.getContext('2d')
      ctx.fillStyle='#deedff'
      ctx.fillText('WebGL unavailable. Use the cross-section.', 12, 24)
      return () => {}
    }
    const program = gl.createProgram()
    for (const [type, src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    const uniform = name => gl.getUniformLocation(program,name)
    const point = gl.getAttribLocation(program,'point')
    const normal = gl.getAttribLocation(program,'normal')
    gl.enableVertexAttribArray(point)
    gl.enableVertexAttribArray(normal)
    gl.enable(gl.DEPTH_TEST)
    gl.clearColor(.039,.097,.14,1)
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D,tex)
    for (const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)

    const indices = []
    for(let j=1;j<ny;j++) for(let i=1;i<nx;i++) {
      const k=j*nx+i
      indices.push(k-nx-1,k-nx,k, k,k-1,k-nx-1)
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW)
    const terrain = gl.createBuffer(), surface = gl.createBuffer(), sides = gl.createBuffer()
    const mesh = new Float32Array(6*nx*ny)
    const walls = new Float32Array(6*6*2*(nx+ny-2))
    function bind(buffer) {
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
      gl.vertexAttribPointer(point,3,gl.FLOAT,false,24,0)
      gl.vertexAttribPointer(normal,3,gl.FLOAT,false,24,12)
    }
    const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
    let heading, pitch, range, x, y, drag
    function reset() { heading=-1.04; pitch=.34; range=11.6; x=5.5; y=0 }
    reset()
    canvas.style.touchAction='none'
    canvas.addEventListener('dblclick', reset)
    canvas.addEventListener('pointerdown', e=>{
      canvas.setPointerCapture(e.pointerId)
      drag=[e.clientX,e.clientY]
    })
    canvas.addEventListener('lostpointercapture',()=>{drag=null})
    canvas.addEventListener('pointermove', e=>{
      if(!drag || !canvas.hasPointerCapture(e.pointerId)) return
      const u=e.clientX-drag[0], v=e.clientY-drag[1]
      drag=[e.clientX,e.clientY]
      if(e.shiftKey) {
        const s=range/canvas.clientHeight
        x=clamp(x+s*(u*Math.sin(heading)-v*Math.cos(heading)),-2.8,12)
        y=clamp(y-s*(u*Math.cos(heading)+v*Math.sin(heading)),-4,4)
      } else {
        heading-=u*.007
        pitch=clamp(pitch+v*.006,.09,1.55)
      }
    })
    canvas.addEventListener('wheel',e=>{
      e.preventDefault()
      range=clamp(range*Math.exp(.001*e.deltaY),.6,34)
    },{passive:false})

    let last, rows
    function upload(buffer,tide,time,water,run) {
      const frame=Math.round(time*100), flow=run?.velocity?.[frame]
      const foam=new Float32Array(nx)
      if(flow) for(let i=1;i<nx-1;i++){
        const compression=(flow[i-1]-flow[i+1])/(2*dx)
        const depth=tide+run.frames[frame][i]-rows[0].bed[i]
        if(depth>.0002)foam[i]=Math.min(1.35,Math.max(0,(compression-.65)*.4)+
          Math.max(0,flow[i]) * Math.exp(-depth/.02)*2)
      }
      const stride=6*nx
      for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) {
        const a=6*(j*nx+i), bed=rows[j].bed[i]
        mesh[a]=-2.813+i*dx
        mesh[a+1]=j*dy-4
        const top=flow?tide+run.frames[frame][i]:water?tide+rows[j].eta(i,time):bed
        mesh[a+2]=flow&&top-bed<.00021?bed-.001:top
      }
      for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) {
        const a=6*(j*nx+i)+2
        mesh[a+1]=(mesh[i?a-6:a]-mesh[i<nx-1?a+6:a])/((i && i<nx-1?2:1)*dx)
        mesh[a+2]=(mesh[j?a-stride:a]-mesh[j<ny-1?a+stride:a])/((j && j<ny-1?2:1)*dy)
        // Uniform scaling preserves the normal direction and carries visual foam intensity.
        const scale=1+foam[i]
        mesh[a+1]*=scale; mesh[a+2]*=scale; mesh[a+3]=scale
      }
      bind(buffer)
      gl.bufferData(gl.ARRAY_BUFFER,mesh,water?gl.DYNAMIC_DRAW:gl.STATIC_DRAW)
    }
    function wallGeometry() {
      let a=0
      function edge(start,step,count,u,v) {
        for(let k=start;k<start+step*(count-1);k+=step) {
          function add(p,bottom) {
            const b=rows[Math.floor(p/nx)].bed[p%nx]
            walls[a++]=mesh[p*6]
            walls[a++]=mesh[p*6+1]
            walls[a++]=bottom?b:Math.max(b,mesh[p*6+2])
            walls[a++]=u
            walls[a++]=v
            walls[a++]=0
          }
          add(k,true); add(k,false); add(k+step,true)
          add(k+step,true); add(k,false); add(k+step,false)
        }
      }
      edge(0,1,nx,0,-1)
      edge(nx*(ny-1),1,nx,0,1)
      edge(0,nx,ny,-1,0)
      edge(nx-1,nx,ny,1,0)
    }
    return (c,t,run)=>{
      const scale=Math.min(2,window.devicePixelRatio||1)
      const w=Math.round(canvas.clientWidth*scale), h=Math.round(canvas.clientHeight*scale)
      if(!w || !h) return
      if(canvas.width!==w || canvas.height!==h) {canvas.width=w;canvas.height=h}
      gl.viewport(0,0,w,h)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      const a=Math.cos(heading), b=Math.sin(heading), p=Math.cos(pitch), q=Math.sin(pitch)
      gl.uniform3f(uniform('eye'),x+range*a*p,y+range*b*p,c.tide+range*q)
      gl.uniform3f(uniform('right'),-b,a,0)
      gl.uniform3f(uniform('up'),-a*q,-b*q,p)
      gl.uniform3f(uniform('forward'),-a*p,-b*p,-q)
      gl.uniform1f(uniform('aspect'),w/h)
      if(c!==last) {
        const step=c.mode==='Spectrum'?3:1
        rows=[]
        for(let j=0;j<ny;j+=step) rows[j]=window.profile(c,j*dy-4)
        for(let j=1;j<ny;j++) {
          if(rows[j]) continue
          const f=(j%step)/step, lo=rows[j-j%step], hi=rows[j-j%step+step]
          rows[j]={bed:lo.bed.map((z,i)=>z*(1-f)+hi.bed[i]*f),
            eta:(i,t)=>lo.eta(i,t)*(1-f)+hi.eta(i,t)*f}
        }
        upload(terrain,c.tide,t,false)
        const heights=Float32Array.from({length:nx*ny},(_,i)=>mesh[i*6+2])
        const low=Math.min(...heights), high=Math.max(...heights)
        gl.uniform2f(uniform('levels'),low,high)
        const pixels=Uint8Array.from(heights,z=>Math.round(255*(z-low)/(high-low||1)))
        gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,nx,ny,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,pixels)
        last=c
      }
      gl.uniform1i(uniform('material'),0)
      bind(terrain)
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)
      gl.uniform1f(uniform('clock'),t)
      upload(surface,c.tide,t,true,run)
      gl.uniform1i(uniform('material'),1)
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)
      wallGeometry()
      bind(sides)
      gl.bufferData(gl.ARRAY_BUFFER,walls,gl.DYNAMIC_DRAW)
      gl.uniform1i(uniform('material'),2)
      gl.drawArrays(gl.TRIANGLES,0,walls.length/6)
    }
  }
  const views=new WeakMap()
  window.drawScene=(canvas,c,t,run)=>{
    if(!views.has(canvas)) {
      views.set(canvas,create(canvas))
      canvas.addEventListener('webglcontextlost',e=>e.preventDefault())
      canvas.addEventListener('webglcontextrestored',()=>views.set(canvas,create(canvas)))
    }
    views.get(canvas)(c,t,run)
  }
})()

