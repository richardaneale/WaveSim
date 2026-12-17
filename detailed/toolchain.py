import tarfile,os,pathlib,subprocess,hashlib,concurrent.futures,re
os.chdir(pathlib.Path(__file__).parent)
root=pathlib.Path(os.environ['LOCALAPPDATA'])/'WaveSim'/'msys'
root.mkdir(parents=True,exist_ok=True)
if hashlib.sha256(pathlib.Path('msys.db').read_bytes()).hexdigest()!='6ac8b39ad1a1719748af31c6a7c5964933575a5020e2493c7f912b73093446f1':raise RuntimeError('Unexpected MSYS package index')
db={}
with tarfile.open('msys.db') as tar:
 for m in tar:
  if m.name.endswith('/desc'):
   fields={a.splitlines()[0].strip('%'):a.splitlines()[1:] for a in tar.extractfile(m).read().decode().strip().split('\n\n') if len(a.splitlines())>=2}
   db[fields['NAME'][0]]=fields
names=set()
def add(name):
 if name in names or name not in db:return
 names.add(name)
 for dep in db[name].get('DEPENDS',[]):add(re.split('[<=>]',dep)[0])
for n in 'bash gcc make gawk coreutils sed grep diffutils findutils flex msys2-runtime msys2-runtime-devel binutils'.split():add(n)
print(len(names),sum(int(db[n]['CSIZE'][0]) for n in names)/1e6,sorted(names),flush=True)
def get(n):
 d=db[n]
 f=d['FILENAME'][0]
 dest=root.parent/f
 if not dest.exists():subprocess.run(['curl.exe','-fsSL','--retry','2','https://repo.msys2.org/msys/x86_64/'+f,'-o',dest],check=True)
 if hashlib.sha256(dest.read_bytes()).hexdigest()!=d['SHA256SUM'][0]:raise Exception(f)
 return dest
with concurrent.futures.ThreadPoolExecutor(6) as pool:
 for dest in pool.map(get,sorted(names)):
  subprocess.run(['tar','-xf',dest,'-C',root,'--exclude=.*'],check=True)

