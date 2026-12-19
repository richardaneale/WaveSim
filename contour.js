'use strict';
// March over the recorded cell centres, including transitions into the solid
// (encoded as zero). No implied water or air beyond the outer samples.
// Endpoints are ordered so that higher water fraction lies on the left.
function contourSegments(field,n,dx,x0,base){
 const rows=n/8,segments=[];
 if(!Number.isInteger(rows)||field.length!==n*rows)throw Error('Unexpected phase field size');
 for(let i=0;i<n-1;i++){
  const x=x0+(i+.5)*dx;
  for(let j=0;j<rows-1;j++){
   const k=i*rows+j;
   const a=field[k]-127.5,b=field[k+rows]-127.5,c=field[k+rows+1]-127.5,d=field[k+1]-127.5;
   if((a>0)===(b>0)&&(a>0)===(c>0)&&(a>0)===(d>0))continue;
   const z=base+(j+.5)*dx,edges=[];
   // Walk counterclockwise from bottom left. Interpolate in the same
   // direction on both sides of shared edges to avoid rounding seams.
   if(a*b<0)edges.push([x+dx*a/(a-b),z,a]);
   if(b*c<0)edges.push([x0+(i+1.5)*dx,z+dx*b/(b-c),b]);
   if(c*d<0)edges.push([x+dx*d/(d-c),base+(j+1.5)*dx,c]);
   if(d*a<0)edges.push([x,z+dx*a/(a-d),d]);
   // For an alternating saddle, the bilinear determinant identifies the
   // connected diagonal. At an exact tie keep the two wet corners apart.
   if(edges.length===4&&(a*c<b*d||(a*c===b*d&&a>0)))edges.push(edges.shift());
   for(let e=0;e<edges.length;e+=2){
    const p=edges[e],q=edges[e+1];
    segments.push(p[2]>0?[p[0],p[1],q[0],q[1]]:[q[0],q[1],p[0],p[1]]);
   }
  }
 }
 return segments;
}
if(typeof module!=='undefined')module.exports={contourSegments};
