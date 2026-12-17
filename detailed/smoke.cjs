const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wave-vof-'));
const file=path.join(__dirname,'test-'+process.pid+'.html');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
fs.writeFileSync(file,html.replace('<script src="replay.js">',`<script>
let checked=0;
window.addEventListener('clipready',()=>{
 const gl=el('view').getContext('webgl2');
 for(const frame of [0,49,54,66,51]){
  el('seek').value=frame;el('seek').oninput({target:el('seek')});
  el('side').click();
  if(gl.getError()||index!==Math.min(frame,clip.frames.length-1))throw Error('Replay failed');
 }
 if(++checked===4)document.title='PASS';
 else{el('case').selectedIndex=checked;load()}
});
</script><script src="replay.js">`));
try{
 const r=spawnSync(process.env.EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
 ['--headless=new','--user-data-dir='+dir,'--no-first-run','--window-size=1120,760','--dump-dom','--virtual-time-budget=3500',require('node:url').pathToFileURL(file).href],
 {windowsHide:true,encoding:'utf8',timeout:30000});
 if(!r.stdout?.includes('<title>PASS</title>'))throw Error(r.error||r.stderr?.slice(-600)||'Replay check failed');
 console.log('PASS · 4 clips, both views, forward and reverse seek');
}finally{fs.unlinkSync(file)}
