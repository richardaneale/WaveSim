const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wavesim-train-'));
const html=fs.readFileSync('index.html','utf8').replace('<script src="app.js">','<script src="detailed/demo.js"></script><script src="app.js">').replace('</html>',`<script>
(async()=>{
 const expect=(condition,why)=>{if(!condition)throw Error(why)};
 const recording=window.trainDemo;
 const input={...preset('Surf'),cells:256};
 const folded=[-2.813,.10,4,.1,1,.25,1,.25,3,.25,1,.35,1,.35,3,.35,1,.5];
 const batch=[folded,folded,folded,folded];
 window.trainDemo={case:input,frames:batch,start:1/30};
 await loadDemo();
 expect(run?.demo&&frame()===1,'demo load');
 expect($('compare').hidden,'no field in legacy clip');
 const buried=[1,-.4,3,-.4,-2,0];
 const hit=crossing([...buried,...folded],2),miss=crossing(buried,2);
 expect(Math.abs(hit.eta-.1)<1e-8&&hit.u===1&&crossing(folded,5).eta===null,'lowest above-bed crossing');
 expect(miss.eta===null&&miss.u===null,'buried velocity and level');
 section(1);plot(1);paintBreaker($('breaker'),run.clip,1);
 expect(!$('breaker').getContext('webgl2').getError(),'renderer');
 let saved;
 download=(name,data)=>saved=data;
 $('csv').click();
 expect(saved.startsWith('model,')&&saved.includes('basilisk,0.033333'),'timestamps');
 $('save').click();
 expect(JSON.parse(saved).solver==='basilisk-v1','save');
 $('tool').value='Raise';original=c.bed;brush({offsetX:220});
 expect(!run&&!trainJob&&c.bed!==original,'edit invalidation');
 let calls=0,deleted=false,release;
 window.fetch=async (path,options)=>{
  if(options?.method==='POST'){expect(JSON.parse(options.body).cells===1024,'mesh request');return Response.json({id:'abcd'})}
  if(options?.method==='DELETE'){deleted=true;return Response.json({})}
  if(!calls++)return Response.json({frames:batch,phase:batch.map(()=>[-.571,1024*128*256]),done:false,total:601});
  return new Promise(resolve=>release=()=>resolve(Response.json({frames:batch,done:true,total:601})));
 };
 setMesh(1024);
 expect(!$('fineCost').hidden,'fine mesh cost');
 const job=startTrain();
 while(!release)await new Promise(resolve=>setTimeout(resolve,100));
 expect(run?.clip?.frames.length===4&&trainJob,'progressive run');
 $('compare').click();comparison.draw(run.clip,frame());
 expect(!$('comparison').hidden&&$('curlFrame').hidden&&$('frameInfo').textContent.includes('1024 × 128'),'live comparison');
 $('save').click();expect(JSON.parse(saved).cells===1024,'mesh save');
 $('cancel').click();release();await job;
 expect(!trainJob&&deleted&&run.clip.frames.length===4,'cancel');
 window.trainDemo=recording;
 await loadDemo();
 expect(Math.abs(run.traces[14][175]-.5109781626)<1e-8,'WG15 skips buried facet');
 c.gauges.forEach((x,j)=>{
  const bed=sample(i=>c.bed[i],x);
  expect(run.traces[j].every((v,f)=>v===null?run.surfaceU[j][f]===null:v+c.tide>bed&&Number.isFinite(run.surfaceU[j][f])),'gauge above bed '+j);
 });
 $('compare').click();
 const checkFrame=(f,flat=false)=>{
  const schedule=window.requestAnimationFrame;
  window.requestAnimationFrame=()=>{};
  try{
   do{draw(performance.now())}while(run.prepared<=f);
  }finally{window.requestAnimationFrame=schedule}
  expect(!$('comparison').hidden&&$('breaker').hidden===flat&&$('frameInfo').textContent.startsWith('Frame '+f+' '),'comparison '+f);
  expect(+$('scrub').value===f,'scrub sync');
 };
 $('slitFrame').click();checkFrame(596);
 expect(run.prepared>596,'seek preparation');
 $('prevFrame').click();checkFrame(595);
 $('nextFrame').click();checkFrame(596);
 $('curlFrame').click();checkFrame(144);
 const raw=$('rawCells');
 raw.onpointermove({offsetX:raw.clientWidth*.3,offsetY:(raw.clientHeight-19)*.65});
 checkFrame(144);
 expect($('cellInfo').textContent.includes('100.0%')&&$('cellInfo').textContent.includes('water'),'wet centre');
 $('analysis').click();checkFrame(144,true);
 for(const id of ['showRaw','showStitched','showContour'])$(id).click();
 expect($('mismatchCount').textContent==='0 flagged in frame','curl alignment');
 const getSection=window.breakerSection;
 try{
  window.breakerSection=(clip,f)=>({...getSection(clip,f),spans:[]});
  comparison.draw(run.clip,144);
  expect(parseInt($('mismatchCount').textContent)>0,'missing water detected');
 }finally{window.breakerSection=getSection}
 const stripe=Uint8Array.from({length:32},(_,i)=>i%2?0:255);
 const contour=contourSegments(stripe,16,1,0,0);
 expect(contour.length===15&&contour.every(([x,z,u,v])=>z===1&&v===1&&x>u),'level contour with water on left');

 const point={type:'pointerdown',offsetX:raw.clientWidth*.64,offsetY:(raw.clientHeight-19)*.5};
 raw.onpointerdown(point);$('zoomIn').click();checkFrame(144,true);
 expect($('zoomLevel').textContent==='2×'&&$('cellInfo').textContent.includes('Pinned'),'zoom pin');
 const pin=$('cellInfo').textContent;
 raw.onpointermove({offsetX:1,offsetY:1});checkFrame(144,true);
 expect($('cellInfo').textContent===pin,'fixed cell');
 $('slitFrame').click();checkFrame(596,true);
 expect($('mismatchCount').textContent==='0 flagged in frame','slit alignment');
 $('zoomLevel').click();$('compare').click();$('curlFrame').click();checkFrame(144);
 for(const id of ['showRaw','showStitched','showContour'])$(id).click();
 $('extent').value='tank';$('extent').onchange();checkFrame(144);
 for(const id of ['rawCells','cutFace']){
  const el=$(id),ctx=el.getContext('2d');
  const pixel=(x,z)=>ctx.getImageData(Math.round(x*el.width),Math.round((1-(z-run.clip.phase[144][0])/(L/8))*(el.height-19*devicePixelRatio)),1,1).data;
  expect(pixel(.15,-.2)[0]<15&&pixel(.15,.7)[0]>230,id+' water and air orientation');
 }
 original=c.bed;brush({offsetX:220});
 expect($('comparison').hidden&&$('compare').hidden,'stale comparison');
 await loadDemo();
 $('extent').value='shore';$('compare').click();$('curlFrame').click();checkFrame(144);
 $('analysis').click();$('showRaw').click();$('showStitched').click();$('showContour').click();checkFrame(144,true);
 // The study operates on a snapshot without replacing the displayed clip.
 const originalRun=run;
 const studies=[];
 window.fetch=async(path,options)=>{
  if(options?.method==='POST'){
   const input=JSON.parse(options.body);
   expect(input.audit===true&&input.bed.every((z,i)=>z===c.bed[i]),'matched study settings');
   studies.push(input.cells);return Response.json({id:'ab12'});
  }
  const n=studies.at(-1);
  const phase=[-.571,(n*n/8)*256];
  return Response.json({frames:Array(601).fill([]),phase:Array(601).fill(phase),done:true,budget:{peak_percent:0}});
 };
 await $('studyStart').onclick();
 expect(studies.join(',')==='256,512,1024'&&run===originalRun,'study sequence');
 expect($('studyStatus').textContent.includes('Study complete')&&$('studyTable').textContent.includes('Missing'),'missing fold');
 $('studyExport').click();
 expect(saved.includes('1024')&&saved.includes('Peak water balance'),'study CSV');
 let stopped=false,reply;
 window.fetch=async(path,options)=>{
  if(options?.method==='POST')return Response.json({id:'deed'});
  if(options?.method==='DELETE'){stopped=true;return Response.json({})}
  return new Promise(resolve=>reply=()=>resolve(Response.json({done:true,frames:[]})));
 };
 const pending=$('studyStart').onclick();
 while(!reply)await new Promise(resolve=>setTimeout(resolve,25));
 $('studyStop').click();reply();await pending;
 expect(stopped&&!$('studyStart').hidden&&$('studyTable').hidden,'cancel study');
 $('studyExample').click();
 expect($('studyTable').rows.length===8&&$('studyStatus').textContent.includes('Recorded'),'example study');
 document.title='PASS';
})().catch(e=>document.title='FAIL '+e.stack);
</script></html>`);
const filename='train-test-'+process.pid+'.html';
fs.writeFileSync(filename,html.replace('<script src="train-ui.js"></script>',()=>'<script>'+fs.readFileSync('train-ui.js','utf8').replace("const offline=location.protocol==='file:'||location.hostname.endsWith('.github.io');",'const offline=false;')+'</script>'));
try{
 const r=spawnSync(process.env.EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
 ['--headless=new','--user-data-dir='+dir,'--no-first-run','--window-size=1400,1050','--dump-dom','--virtual-time-budget=3500','--screenshot='+path.join(dir,'view.png'),require('node:url').pathToFileURL(path.resolve(filename)).href],{encoding:'utf8',windowsHide:true,timeout:30000});
 console.log(dir,r.stdout?.match(/<title>[^<]+/g),r.error);
 if(!r.stdout?.includes('<title>PASS</title>')){console.log(r.stderr?.slice(-350));process.exitCode=1}
}finally{fs.unlinkSync(filename)}

