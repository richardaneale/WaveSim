// WaveSim closed flume, SI. Compile with Basilisk qcc (GPLv3).
#include "grid/multigrid.h"
#include "embed.h"
#include "navier-stokes/centered.h"
#include "two-phase.h"
#include "navier-stokes/conserving.h"
#include "reduced.h"
#include "tension.h"

double depth0=.40, amplitude=.24, centre=1.45, toe=2.55, slope=.18, duration=2.1;
int cells=256;
double pulse(double xp){
  return amplitude/sq(cosh(sqrt(3.*amplitude/(4.*cube(depth0)))*(xp-centre)));
}
int main(int argc,char **argv){
  if(argc>1) cells=atoi(argv[1]);
  if(argc>2) amplitude=atof(argv[2]);
  if(argc>3) duration=atof(argv[3]);
  if(argc>4) slope=atof(argv[4]);
  dimensions(nx=4,ny=1); size(6.);
  init_grid(cells);
  rho1=998.2;rho2=1.2;
  mu1=.001;mu2=1.81e-5;
  G.y=-9.81; Z.y=depth0;
  f.sigma=.072;
  DT=.002;
  TOLERANCE=1e-5;
  run();
}
u.n[embed]=dirichlet(0.);
u.t[embed]=dirichlet(0.);
p[top]=dirichlet(0.);
pf[top]=dirichlet(0.);
u.n[top]=neumann(0.);
event init(t=0){
  solid(cs,fs,y-(x-toe)*slope); fractions_cleanup(cs,fs);
  fraction(f,depth0+pulse(x)-y);
  foreach(){
    double a=pulse(x),c=sqrt(9.81*(depth0+amplitude));
    u.x[]=f[]*c*a/(depth0+a);
    u.y[]=-f[]*y*c*depth0*(pulse(x+Delta/2)-pulse(x-Delta/2))/(Delta*sq(depth0+a));
  }
}
event output_frames(t=0;t+=1./60.;t<=duration){
  double mass=0,div=0,speed=0;
  foreach(reduction(+:mass) reduction(max:div) reduction(max:speed)){
    if(cs[]>0) mass+=f[]*sq(Delta);
    speed=max(speed,norm(u));
    div=max(div,fabs(uf.x[1]-uf.x[]+uf.y[0,1]-uf.y[])/Delta);
    if(cs[]>0 && f[]>1.e-6&&f[]<1.-1.e-6){
      coord n=interface_normal(point,f),v[2];
      double alpha=plane_alpha(f[],n);
      if(facets(n,alpha,v)==2)
        printf("%.6f %.6f %.6f %.6f %.4f %.4f\n",x+Delta*v[0].x,y+Delta*v[0].y,x+Delta*v[1].x,y+Delta*v[1].y,u.x[],u.y[]);
    }
  }
  printf("# %.6f\n",t);fflush(stdout);
  fprintf(stderr,"%d %.5g %.9g %.5g %.5g %.5g\n",i,t,mass,div,speed,dt);
}
event finish(t=duration){return 1;}


