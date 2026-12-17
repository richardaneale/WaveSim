const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wavesim-train-'));
const html=fs.readFileSync('index.html','utf8').replace('</html>',`<script>
(async()=>{
 const expect=(condition,why)=>{if(!condition)throw Error(why)};
 const input={...preset('Surf'),cells:256};
 const folded=[-2.813,.10,4,.1,1,.25,1,.25,3,.25,1,.35,1,.35,3,.35,1,.5];
 const batch=[folded,folded,folded,folded];
 window.trainDemo={case:input,frames:batch,start:1/30};
 await loadDemo();
 expect(run?.demo&&frame()===1,'demo load');
 expect(Math.abs(crossing(folded,2)-.1)<1e-8&&crossing(folded,5)===null&&crossing(folded,2,true)===1,'lowest crossing');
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
  if(!calls++)return Response.json({frames:batch,done:false,total:601});
  return new Promise(resolve=>release=()=>resolve(Response.json({frames:batch,done:true,total:601})));
 };
 setMesh(1024);
 expect(!$('fineCost').hidden,'fine mesh cost');
 const job=startTrain();
 while(!release)await new Promise(resolve=>setTimeout(resolve,100));
 expect(run?.clip?.frames.length===4&&trainJob,'progressive run');
 $('save').click();expect(JSON.parse(saved).cells===1024,'mesh save');
 $('cancel').click();release();await job;
 expect(!trainJob&&deleted&&run.clip.frames.length===4,'cancel');
 await loadDemo();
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

