import os,pathlib,sys
tmp=pathlib.Path(os.environ['LOCALAPPDATA'])/'WaveSim/msys/tmp'
def read(file):
 frame=[]
 for line in file.open():
  if line.startswith('# ') and line[2].isdigit():
   yield float(line.split()[1]),frame
   frame=[]
  elif line[0].isdigit() or line[0]=='-':frame.append(list(map(float,line.split())))
def gaps(frame,dx):
 crossings={}
 for x,z,X,Z,u,w in frame:
  for i in range(int(min(x,X)/dx),int(max(x,X)/dx)+1):
   xp=(i+.5)*dx
   if min(x,X)<=xp<max(x,X):
    crossings.setdefault(i,[]).append(z+(Z-z)*(xp-x)/(X-x))
 return [(round((i+.5)*dx,3),[round(v,3) for v in sorted(a)]) for i,a in crossings.items() if len(a)>=3 and (i+.5)*dx<5.6]
if __name__=='__main__':
 for name in sys.argv[1:]:
  print(name)
  for t,f in read(tmp/(name+'.dat')):
   g=gaps(f,6/(512 if 'fine' in name else 256))
   if g:print(t,len(g),g[len(g)//2])


