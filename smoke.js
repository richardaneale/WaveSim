const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wavesim-'));
const html=fs.readFileSync('index.html','utf8').replace('</html>',`<script>
try{
 if(!run?.shore)throw Error('No beach flow');
 seek(1300);section(1300);plot(1300);drawScene($('sea'),c,13,run);
 if($('sea').getContext('webgl').getError())throw Error('Beach GL error');
 apply(preset('WC1'));
 const initial=JSON.stringify(c);
 if(!ref)throw Error('Missing reference');
 $('tank').click();
 if(!run||!playing)throw Error('Tank failed');
 seek(900);section(900);plot(900);
 $('tool').value='Raise';original=c.bed;brush({offsetX:350});
 if(ref||run||initial===JSON.stringify(c))throw Error('Stale comparison');
 apply(JSON.parse(initial));
 if(!ref)throw Error('Reload missing reference');
 for(const name of ['Reef','Sandbar','Flat','Beach','WC3','WC4','WC1']){
  apply(preset(name));section(900);plot(900);
  if(!trace.every(Number.isFinite))throw Error(name);
 }
 drawScene($('sea'),c,9);
 const begin=performance.now(); for(let i=0;i<30;i++)drawScene(sea,c,9+i/100); const gl=sea.getContext('webgl'); gl.finish(); const ext=gl.getExtension('WEBGL_debug_renderer_info'); document.title='PASS '+Math.round(30000/(performance.now()-begin))+' fps '+(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown');
 apply(preset('Beach'),'swash');seek(1300);section(1300);plot(1300);drawScene($('sea'),c,13,run);
}catch(e){document.title='FAIL '+e.stack}
</script></html>`);
const filename='wave-test-'+process.pid+'.html';
fs.writeFileSync(filename,html);
try {
 const result=spawnSync(process.env.EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
 ['--headless=new','--user-data-dir='+dir,'--no-first-run','--window-size=1400,1050','--dump-dom','--screenshot='+path.join(dir,'view.png'),require('node:url').pathToFileURL(path.resolve(filename)).href],
 {encoding:'utf8',windowsHide:true,timeout:30000});
 console.log(dir,result.stdout?.match(/<title>[^<]+/g),result.error);
 if(!result.stdout?.includes('<title>PASS ')){console.log(result.stderr?.slice(-500));process.exitCode=1}
}finally{fs.unlinkSync(filename)}

