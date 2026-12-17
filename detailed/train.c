// WaveSim continuously forced wave tank, SI. Compile with Basilisk qcc (GPLv3).
#include "grid/multigrid.h"
#include "embed.h"
#include "navier-stokes/centered.h"
#include "two-phase.h"
#include "navier-stokes/conserving.h"
#include "reduced.h"
#include "tension.h"

double bed[401],height0,period0,swl,phase0,duration,grav,inlet=0.,celerity;
int cells;
double terrain(double xp){
  double a=clamp((xp+2.813)*400./14.972,0.,400.);
  int j=min(399,(int)a);
  return bed[j]+(bed[j+1]-bed[j])*(a-j);
}
int main(){
  if(scanf("%d %lf %lf %lf %lf %lf %lf",&cells,&height0,&period0,&swl,&phase0,&duration,&grav)!=7)return 2;
  if(cells!=256 && cells!=512 && cells!=1024)return 2;
  double low=0.;
  for(int j=0;j<=400;j++){
    if(scanf("%lf",&bed[j])!=1)return 2;
    low=min(low,bed[j]);
  }
  double d=swl-bed[0],omega=2.*pi/period0;
  if(d<=0)return 2;
  double lo=0,hi=omega*omega/grav+omega/sqrt(grav*d);
  for(int j=0;j<55;j++){
    double k=(lo+hi)/2.;
    if(grav*k*tanh(k*d)<sq(omega))lo=k;else hi=k;
  }
  celerity=omega/hi;
  dimensions(nx=8,ny=1);size(14.972);
  origin(-2.813,low-.071);
  init_grid(cells);
  rho1=998.2;rho2=1.2;
  mu1=.001;mu2=1.81e-5;
  G.y=-grav;Z.y=swl;
  f.sigma=.072;
  DT=.008;
  TOLERANCE=1e-4;
  run();
}
u.n[embed]=dirichlet(0.);
u.t[embed]=dirichlet(0.);
p[top]=dirichlet(0.);
pf[top]=dirichlet(0.);
u.n[top]=neumann(0.);
u.n[left]=dirichlet(inlet);
u.t[left]=dirichlet(0.);
f[left]=neumann(0.);
event init(t=0){
  solid(cs,fs,y-terrain(x));fractions_cleanup(cs,fs);
  fraction(f,swl-y);
}
// A characteristic paddle. Estimate the reflected component from the
// excess water column at the inlet and let it leave through the source.
event paddle(i++){
  double h=0.;
  foreach_boundary(left,reduction(+:h))
    h+=f[]*cs[]*Delta;
  double ramp=.5-.5*cos(pi*min(1.,t/period0));
  double target=height0*ramp*cos(2.*pi*t/period0+phase0);
  double d=swl-bed[0];
  inlet=celerity*(target-(h-d))/max(h,.5*d);
}
event output_frames(t=0;t+=1./30.;t<duration+.00001){
  // One byte per vertical cell, bottom first. Keep the quantized fraction
  // at transition cells so the renderer can reconstruct wet intervals.
  static unsigned char phase[1024][128];
  double mass=0,div=0,speed=0;
  foreach(reduction(+:mass) reduction(max:div) reduction(max:speed)){
    int col=(int)((x-X0)/Delta),row=(int)((y-Y0)/Delta);
    phase[col][row]=cs[]>0 ? (unsigned char)(clamp(f[],0.,1.)*255.+.5) : 0;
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
  // Run-length encode the phase field in column-major order.
  printf("@ %.9f",Y0);
  int previous=-1,count=0;
  for(int j=0;j<cells;j++)for(int k=0;k<cells/8;k++){
    int value=phase[j][k];
    if(value!=previous){
      if(count)printf(" %d",count*256+previous);
      count=0;
      previous=value;
    }
    count++;
  }
  printf(" %d\n",count*256+previous);
  printf("# %.6f\n",t);fflush(stdout);
  fprintf(stderr,"%d %.5g %.9g %.5g %.5g %.5g\n",i,t,mass,div,speed,dt);
}
event finish(t=duration+.0001){return 1;}



