// The table: a few thousand pins, each with a height and a colour, over a real wave simulation.
const $=i=>document.getElementById(i),cv=$('table'),still=matchMedia('(prefers-reduced-motion:reduce)').matches,TAU=Math.PI*2
const clamp=(x,a,b)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,sm=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)},hex=h=>[1,3,5].map(i=>(parseInt(h.slice(i,i+2),16)/255)**2.2)
const gl=cv.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'})
if(!gl)document.documentElement.classList.add('flat')
const PIN=['#ff4b26','#ffd21f','#ff7fc4','#24e0c0','#ffffff','#ff9a1a'],PC=PIN.map(hex),NAME=['Red','Yellow','Pink','Aqua','White','Orange']
const HOT=PC[0],SUNNY=PC[1],WHITE=[.93,.94,1],BLUE=hex('#1b34ff')
let W=1,H=1,N=1,M=1,oz=0,port=false,vis=100,cam,vp,ray,Q=Math.min(devicePixelRatio||1,innerWidth<800?2:1.3),mine=0
// ---- grid state
let h,vh,u,uv,T,Tr,Tg,Tb,Tm,Te,cr,cg,cb,cm,ce,damp,tex,gw,gh,ga,gb,gp,texS,texG
function alloc(){const n=N*M,f=()=>new Float32Array(n);h=f();vh=f();u=f();uv=f();T=f();Tr=f();Tg=f();Tb=f();Tm=f();Te=f();cr=f();cg=f();cb=f();cm=f();ce=f();damp=f();tex=new Float32Array(n*4);gw=N+1>>1;gh=M+1>>1;ga=new Float32Array(gw*gh*3);gb=new Float32Array(gw*gh*3);gp=new Uint8Array(gw*gh*4)}
// ---- camera
const PITCH=56*Math.PI/180,FY=27*Math.PI/180
function camera(sx,sy){const D=vis/(2*Math.tan(FY/2)*W/H),a=PITCH+sy,sa=Math.sin(a),ca=Math.cos(a),b=sx,sb=Math.sin(b),cb=Math.cos(b)
 const f=[-sb*ca,-sa,-cb*ca],r=[cb,0,-sb],U=[r[1]*f[2]-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]-r[1]*f[0]],c=f.map(x=>-x*D),k=1/Math.tan(FY/2),n=D*.45,z=D*2.2,A=(z+n)/(n-z),B=2*z*n/(n-z),dt=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],p=k*H/W
 vp=new Float32Array([r[0]*p,U[0]*k,-f[0]*A,f[0],r[1]*p,U[1]*k,-f[1]*A,f[1],r[2]*p,U[2]*k,-f[2]*A,f[2],-dt(r,c)*p,-dt(U,c)*k,dt(f,c)*A+B,-dt(f,c)]);cam=c
 ray=(x,y,Y=0)=>{const nx=(x/W*2-1)/p,ny=(1-y/H*2)/k,d=[0,1,2].map(i=>f[i]+r[i]*nx+U[i]*ny),t=(Y-c[1])/d[1];return[c[0]+d[0]*t,c[2]+d[2]*t]}}
const cell=(x,y,Y)=>{const p=ray(x,y,Y);return[p[0]+N/2-.5,p[1]-oz-.5]}
// ---- programs
const VS=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
layout(location=0) in vec4 a;uniform mat4 V;uniform vec3 cam;uniform ivec2 G;uniform float oz;uniform sampler2D S;
out vec3 p;out vec2 q;flat out vec3 c;flat out float top;flat out vec3 n;
void main(){int i=gl_InstanceID;ivec2 g=ivec2(i%G.x,G.y-1-i/G.x);vec4 d=texelFetch(S,g,0);vec2 o=vec2(float(g.x)-float(G.x)*.5+.5,float(g.y)+oz+.5);
 float s=cam.x>o.x?1.:-1.,w=.445;vec3 v=a.xyz;top=d.r;c=d.gba;n=vec3(0.,1.,0.);
 if(a.w>1.5){v.x=s*.5;n=vec3(s,0.,0.);}else if(a.w>.5)n=vec3(0.,0.,1.);
 q=a.w>1.5?vec2(a.z*2.,a.y):a.w>.5?vec2(a.x*2.,a.y):a.xz*2.;p=vec3(o.x+v.x*2.*w,mix(-7.,d.r,a.y),o.y+v.z*2.*w);gl_Position=V*vec4(p,1.);}`
const FS=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
in vec3 p;in vec2 q;flat in vec3 c;flat in float top;flat in vec3 n;uniform vec3 cam,L,sun,sky,fog;uniform ivec2 G;uniform float oz,far,glow,spc;uniform int K;uniform sampler2D S,E;out vec4 o;
float at(vec2 x){return texelFetch(S,clamp(ivec2(floor(vec2(x.x+float(G.x)*.5,x.y-oz))),ivec2(0),G-1),0).r;}
void main(){vec2 x=p.xz;float m=max(1.,max(c.r,max(c.g,c.b)));vec3 al=c/m,em=c-al;float up=n.y,ao=1.,sh=1.;vec3 N=n;
 float a=at(x+vec2(1.,0.)),b=at(x-vec2(1.,0.)),d=at(x+vec2(0.,1.)),e=at(x-vec2(0.,1.));
 if(up>.5){vec2 k=abs(q);vec2 l=smoothstep(.74,1.,k)*sign(q);N=normalize(vec3(l.x*.9,1.,l.y*.9));
  ao-=.17*(clamp(a-p.y,0.,3.)*(.5+.5*q.x)+clamp(b-p.y,0.,3.)*(.5-.5*q.x)+clamp(d-p.y,0.,3.)*(.5+.5*q.y)+clamp(e-p.y,0.,3.)*(.5-.5*q.y));}
 else{float g=n.z>.5?d:(n.x>0.?a:b);ao=.16+.84*smoothstep(-.2,3.4,p.y-g);al*=.86;}
 float nl=dot(N,L);if(nl>0.){vec2 s=L.xz/max(length(L.xz),.001);float r=L.y/max(length(L.xz),.001),t=.62;for(int i=0;i<K;i++){float y=at(x+s*t);sh=min(sh,1.-clamp((y-(p.y+r*t))*2.2/(1.+t*.10),0.,1.));t+=.78+float(i)*.045;}}else sh=0.;
 vec3 v=normalize(cam-p),w=normalize(vec3(b-a,2.6,e-d)),hf=normalize(L+v);float gl=up>.5?pow(max(dot(w,hf),0.),70.)*sh:0.;
 vec3 col=al*(sky*ao*(.62+.38*N.y)+sun*max(nl,0.)*sh)+em*(up>.5?1.35:.8)+mix(sun,vec3(.8,1.1,1.5)*max(sun.g,.35),.72)*gl*spc;vec3 gw=texture(E,vec2(x.x+float(G.x)*.5,x.y-oz)/vec2(G)).rgb;col+=(al*.85+.05)*gw*gw*glow*(up>.5?ao:.55*ao);
 float z=distance(cam,p);col=mix(col,fog,smoothstep(far,far*1.32,z));
 col=max(col,0.);col=col*(1.+col*.12)/(1.+col*.42);o=vec4(pow(col,vec3(1./2.2)),1.);}`
let P,un={}
function setup(){P=gl.createProgram();for(const[k,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){const x=gl.createShader(k);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));gl.attachShader(P,x)}gl.linkProgram(P);if(!gl.getProgramParameter(P,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(P));un={}
 for(const n of['V','cam','G','oz','S','L','sun','sky','fog','far','K','E','glow','spc'])un[n]=gl.getUniformLocation(P,n)
 const h=.5,f=[[-h,1,-h,0],[h,1,-h,0],[h,1,h,0],[-h,1,-h,0],[h,1,h,0],[-h,1,h,0],[-h,0,h,1],[h,0,h,1],[h,1,h,1],[-h,0,h,1],[h,1,h,1],[-h,1,h,1],[h,0,-h,2],[h,0,h,2],[h,1,h,2],[h,0,-h,2],[h,1,h,2],[h,1,-h,2]].flat()
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(f),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0)
 const mk=(u,f)=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+u);gl.bindTexture(gl.TEXTURE_2D,t);for(const k of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,f);for(const k of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);return t};texS=mk(0,gl.NEAREST);texG=mk(1,gl.LINEAR)
 gl.enable(gl.DEPTH_TEST);gl.useProgram(P)}
// ---- drawing on the pins
const pen=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
function mask(draw){const k=4;pen.canvas.width=N*k;pen.canvas.height=M*k;pen.setTransform(k,0,0,k,0,0);pen.fillStyle=pen.strokeStyle='#fff';draw(pen);const d=pen.getImageData(0,0,N*k,M*k).data,o=new Float32Array(N*M);for(let y=0;y<M*k;y++)for(let x=0;x<N*k;x++)o[(y/k|0)*N+(x/k|0)]+=d[(y*N*k+x)*4+3];for(let i=0;i<o.length;i++){const a=o[i]/(255*k*k);o[i]=a>.52?1:0}return o}
function loopPath(cx,cz,w,hh){const p=[];for(let i=0;i<320;i++){const t=i/320*TAU,d=1+Math.sin(t)**2;p.push([cx+w*Math.cos(t)/d,cz+hh*2.83*Math.sin(t)*Math.cos(t)/d])}return p}
// letters are strokes on the grid; the two Os are one loop
function word(lines,cx,cz,wide,tall){const LW={T:.62,I:0,D:.62,E:.52,L:.5,'8':1.62,P:.58},K=.19,G=.20,per=l=>[...l].reduce((a,c)=>a+LW[c]+K,0)+G*(l.length-1),U=Math.min(tall,...lines.map(l=>wide/per(l))),hh=tall,s=U*K,gap=U*G,w=l=>U*per(l),scale=1,loops=[];const m=mask(g=>{g.lineWidth=s;g.lineJoin='round';lines.forEach((l,li)=>{let x=cx-w(l)*scale/2+s*scale/2;const top=cz-(lines.length*hh+(lines.length-1)*s*1.5)/2+li*(hh+s*1.5)+s/2,b=top+hh-s,mid=(top+b)/2
  for(const c of l){const k=LW[c]*U,r=x+k,p=(...a)=>{g.beginPath();a.forEach(([i,j],n)=>n?g.lineTo(i,j):g.moveTo(i,j));g.stroke()};const e=s/2
   if(c==='T'){p([x-e,top],[r+e,top]);p([(x+r)/2,top],[(x+r)/2,b+e])}if(c==='I')p([x,top-e],[x,b+e]);if(c==='E'){p([x,top-e],[x,b+e]);p([x,top],[r+e,top]);p([x,mid],[r,mid]);p([x,b],[r+e,b])}if(c==='L'){p([x,top-e],[x,b+e]);p([x,b],[r+e,b])}
   if(c==='D'){const q=(b-top)/2;g.beginPath();g.moveTo(x-e,top);g.lineTo(r-q*.8,top);g.bezierCurveTo(r+e*.1,top,r,top+q*.35,r,mid);g.bezierCurveTo(r,b-q*.35,r+e*.1,b,r-q*.8,b);g.lineTo(x-e,b);g.stroke();p([x,top-e],[x,b+e])}
   if(c==='P'){const y2=top+(b-top)*.58,q=(y2-top)/2;p([x,top-e],[x,b+e]);g.beginPath();g.moveTo(x-e,top);g.lineTo(r-q,top);g.arc(r-q,top+q,q,-Math.PI/2,Math.PI/2);g.lineTo(x,y2);g.stroke()}
   if(c==='8'){const L=loopPath((x+r)/2,mid,k/2,(b-top)/2);loops.push(L);g.beginPath();L.forEach(([i,j],n)=>n?g.lineTo(i,j):g.moveTo(i,j));g.closePath();g.stroke()}
   x=r+(s+gap)*scale}})});return{m,loops:loops.map(L=>track(L,m,s))}}
function track(L,m,s){const o=[];let a=1e9,b=-1,c=1e9,d=-1;for(const[x,y]of L){a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y)}for(let j=Math.max(0,c-s|0);j<=Math.min(M-1,d+s);j++)for(let i=Math.max(0,a-s|0);i<=Math.min(N-1,b+s);i++)if(m[j*N+i]){const f=(k0,k1)=>{let D=1e9,K=0;for(let k=k0;k<k1;k++){const e=(L[k][0]-i-.5)**2+(L[k][1]-j-.5)**2;if(e<D){D=e;K=k}}return D<s*s*.5?K/320:-1};const e=f(0,160),g=f(160,320);if(e>=0||g>=0)o.push([j*N+i,e,g])}return{o,L}}
const FONT={A:'7E1111117E',B:'7F49494936',C:'3E41414122',D:'7F4141413E',E:'7F49494941',F:'7F09090901',G:'3E4149497A',H:'7F0808087F',I:'00417F4100',J:'2040413F01',K:'7F08142241',L:'7F40404040',M:'7F020C027F',N:'7F0408107F',O:'3E4141413E',P:'7F09090906',Q:'3E4151215E',R:'7F09192946',S:'4649494931',T:'01017F0101',U:'3F4040403F',V:'1F2040201F',W:'3F4038403F',X:'6314081463',Y:'0708700807',Z:'6151494543',0:'3E5149453E',1:'00427F4000',2:'4261514946',3:'2141454B31',4:'1814127F10',5:'2745454539',6:'3C4A494930',7:'0171090503',8:'3649494936',9:'064949291E','!':'00005F0000','?':'0201510906','.':'0060600000',',':'0050300000',"'":'0005030000','-':'0808080808','&':'3649552250','+':'08083E0808',':':'0036360000','/':'2010080402','#':'147F147F14'}
function spell(t,cx,cz,cols,rows,max=3){t=t.toUpperCase().replace(/[^A-Z0-9 !?.,'\-&+:/#]/g,'');const m=new Float32Array(N*M);if(!t.trim())return m;let best;for(let k=max;k>=1&&!best;k--){const per=Math.floor((cols+k)/(6*k)),ls=[''];for(let w of t.trim().split(/\s+/)){while(w.length>per&&k===1){if(ls.at(-1))ls.push('');ls[ls.length-1]=w.slice(0,per);ls.push('');w=w.slice(per)}const l=ls.at(-1);if(!l)ls[ls.length-1]=w;else if((l+' '+w).length<=per)ls[ls.length-1]=l+' '+w;else ls.push(w)}if(ls.every(l=>l.length<=per)&&ls.length*9.5*k*(k>1?1.3:1)<=rows||k===1)best=[k,ls.filter(Boolean)]}
 const[k,ls]=best;ls.forEach((l,li)=>{const V=k>1?1.3:1,x0=Math.round(cx-(l.length*6-1)*k/2),z0=Math.round(cz-(ls.length*9.5-2.5)*k*V/2+li*9.5*k*V);[...l].forEach((c,ci)=>{const f=FONT[c];if(f)for(let a=0;a<5;a++){const v=parseInt(f.slice(a*2,a*2+2),16);for(let b=0;b<7;b++)if(v>>b&1)for(let p=0;p<k;p++)for(let j=z0+Math.round(b*k*V);j<z0+Math.round((b+1)*k*V);j++){const i=x0+(ci*6+a)*k+p;if(i>=0&&j>=0&&i<N&&j<M)m[j*N+i]=1}}})});m.k=k;return m}
const put=(i,j,y,c,a=1,e=0)=>{if(i<0||j<0||i>=N||j>=M)return;const k=j*N+i;if(y<=T[k]&&Tm[k])return;T[k]=y;Tr[k]=c[0];Tg[k]=c[1];Tb[k]=c[2];Tm[k]=a;Te[k]=e;damp[k]=1}
const box=(x,z,w,d,y,c,e=0)=>{for(let j=Math.round(z-d/2);j<Math.round(z+d/2);j++)for(let i=Math.round(x-w/2);i<Math.round(x+w/2);i++)put(i,j,y,c,1,e)}
const post=(x,z,s,y,c,e=0)=>{for(let j=Math.floor(z-s);j<=z+s;j++)for(let i=Math.floor(x-s);i<=x+s;i++){const a=clamp(s*.5+.5-Math.max(Math.abs(i-x),Math.abs(j-z)),0,1);if(a>.08)put(i,j,y*a,c,1,e*a)}}
const stamp=(m,y,c,e=0)=>{for(let k=0;k<m.length;k++)if(m[k]){T[k]=y;Tr[k]=c[0];Tg[k]=c[1];Tb[k]=c[2];Tm[k]=1;Te[k]=e;damp[k]=1}}
function pulse(tr,t,y,c){const head=(t*.21)%1;for(const[k,a,b]of tr.o){let g=0;for(const w of[a,b])if(w>=0){const d=(head-w+1)%1;g=Math.max(g,d<.34?(1-d/.34)**1.6:d>.985?(d-.985)/.015:0)}if(g>0){T[k]=y+g*2.6;Tr[k]=mix(Tr[k],c[0],Math.min(1,g*1.6));Tg[k]=mix(Tg[k],c[1],Math.min(1,g*1.6));Tb[k]=mix(Tb[k],c[2],Math.min(1,g*1.6));Te[k]=g*.75}}return tr.L[Math.floor(head*320)]}
// ---- scenes
let A={},scene=0,since=0,idea='',ideaMask,lift=-1
const folk=Array.from({length:100},(_,i)=>{const r=s=>{const x=Math.sin(i*127.1+s*311.7)*43758.5;return x-Math.floor(x)};return{a:r(1),b:r(2),c:r(3),d:r(4),p:i%PC.length}})
const col=(f,i)=>i===0?PC[mine]:PC[f.p]
function rbox(x,y,z,a,b,c,r){x=Math.abs(x)-a+r;y=Math.abs(y)-b+r;z=Math.abs(z)-c+r;return Math.hypot(Math.max(x,0),Math.max(y,0),Math.max(z,0))+Math.min(Math.max(x,y,z),0)-r}
const SHAPE=[(x,y,z)=>rbox(x,y,z,.6,.6,.6,.06),(x,y,z)=>{const r=Math.hypot(x,z),t=Math.sin(Math.atan2(z,x)*8),d=Math.max(r-(.8+.11*clamp(t*2.4,-1,1)),.34-r);return Math.max(d*.8,Math.abs(y)-.24)},(x,y,z)=>Math.hypot(Math.hypot(x,z)-.66,y)-.27,(x,y,z)=>Math.min(rbox(x,y,z,.92,.23,.23,.06),rbox(x,y,z,.23,.92,.23,.06),rbox(x,y,z,.23,.23,.92,.06))],SC=[SUNNY,HOT,PC[2],WHITE]
const SCENES=[
 t=>{const a=A.word;stamp(a.m,4.6,WHITE);for(const l of a.loops)wake(pulse(l,t,4.6,HOT),t)},
 t=>{const{x,z,s}=A.friday,q=since;for(let k=0;k<25;k++){const up=sm(2.2+k*.05,3.1+k*.05,q);if(up>0)box(x+(k%5-2)*10.4*s,z+((k/5|0)-2)*9.4*s,Math.max(5,7*s),Math.max(5,7*s),up*1.7,WHITE)}
  folk.forEach((f,i)=>{const k=i%25,m=i/25|0,g=sm(.7+f.c*1.3,1.9+f.c*1.5,q),wx=(f.a-.5)*58*s+Math.sin(t*(.4+f.d*.6)+i)*3.2,wz=(f.b-.5)*54*s+Math.cos(t*(.5+f.c*.6)+i*2)*3.2,o=Math.max(1.15,1.7*s);post(mix(x+wx,x-.5+(k%5-2)*10.4*s+(m%2?o:-o),g),mix(z+wz,z-.5+((k/5|0)-2)*9.4*s+(m>1?o:-o),g),s>.8?1.9:1.2,mix(4.2,5.2+Math.max(0,Math.sin(t*2.2+k*1.7+m*1.57))*1.5,g),mixc(col(f,i),PC[k%6],i?g:0),.12)})},
 t=>{const{x,z,s}=A.saturday,R=17*s,c=since*.42,n=Math.floor(c),m=sm(.76,1,c-n),a=SHAPE[n%4],b=SHAPE[(n+1)%4],k=mixc(SC[n%4],SC[(n+1)%4],m),p=t*.62,q=t*.41,cp=Math.cos(p),sp=Math.sin(p),cq=Math.cos(q),sq=Math.sin(q)
  for(let j=Math.max(0,Math.floor(z-R*1.1));j<=Math.min(M-1,z+R*1.1);j++)for(let i=Math.max(0,Math.floor(x-R*1.1));i<=Math.min(N-1,x+R*1.1);i++){const X=(i-x)/R,Z=(j-z)/R;if(X*X+Z*Z>1.15)continue;let y=1.06;for(let e=0;e<16;e++){const x1=cp*X+sp*y,y1=-sp*X+cp*y,y2=cq*y1-sq*Z,z2=sq*y1+cq*Z,d=m<=0?a(x1,y2,z2):m>=1?b(x1,y2,z2):mix(a(x1,y2,z2),b(x1,y2,z2),m);if(d<.02){const v=.30+.85*clamp((y+.5)/1.3,0,1);put(i,j,(y+.62)*R*.56,[k[0]*v,k[1]*v,k[2]*v],1,.34*v);break}y-=Math.max(d*.92,.02);if(y<-.6)break}}
  const g=sm(0,1,since)*(1+Math.sin(t*3)*.0);for(let w=0;w<64;w++){const an=w/64*TAU,on=((an/TAU-t*.16)%1+1)%1;post(x+Math.cos(an)*R*1.42,z+Math.sin(an)*R*1.32,1,g*(1.2+3*Math.max(0,1-on*4)),mixc(BLUE,PC[3],Math.max(0,1-on*2.2)),Math.max(0,1-on*3)*.8)}},
 t=>{const{x,z,s}=A.sunday,g=sm(0,.9,since),n=[13,17,20,23,27];box(x,z-15*s,27*s,9*s,2.2*g,WHITE);for(let i=0;i<9;i++){const y=(6+4.5*Math.abs(Math.sin(t*1.7+i*.8)*Math.cos(t*.9+i*1.9)))*g;box(x+(i-4)*3*s,z-19*s,Math.max(1,3*s),Math.max(1.6,2.5*s),y+2,PC[[0,5,1,3,2,3,1,5,0][i]],.55)}
  post(x+Math.sin(t*.8)*5*s,z-13*s,s>.8?1.9:1.3,6.5*g,HOT,.3);let i=0;n.forEach((c,r)=>{for(let k=0;k<c;k++,i++){const an=Math.PI*(.06+.88*(k+.5)/c),q=(9+r*4.6)*s*1.02,w=Math.max(0,Math.sin(an*2+r*.35-t*2.4))**5;post(x+Math.cos(an)*q*1.12,z-11*s+Math.sin(an)*q,s>.8?1.75:1.05,(2.4+r*.55+w*4.4)*g,col(folk[i],i),.08+w*.35)}})},
 ()=>{const m=ideaMask||A.ask;stamp(m,.9+m.k*.85,ideaMask?SUNNY:WHITE,ideaMask?.12:0)},
 t=>{const{x,z,s}=A.partners;[[1,14,HOT],[3,8,SUNNY],[4,5,PC[3]]].forEach(([n,y,c],r)=>{for(let i=0;i<n;i++){const o=lift===r,b=Math.sin(t*1.5+i*1.3+r)*.35;box(x+(i-(n-1)/2)*13*s,z+(r-1)*14*s,9.6*s,9*s,(y*.8+b+(o?4:0))*sm(r*.15,.8+r*.15,since),c,o?.35:0)}})},
 t=>{stamp(A.q,5+Math.sin(t*1.4)*.6,WHITE);const m=A.dot,y=6.2+Math.sin(t*2.8)*1.7;stamp(m,y,HOT,.55)},
 t=>{stamp(A.big.m,5,WHITE);for(const l of A.big.loops)wake(pulse(l,t*1.1,5,HOT),t)}]
const mixc=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
function wake([x,z]){if(!still)push(x,z,1.6,.05)}
function push(x,z,r,f){for(let j=Math.max(0,Math.floor(z-r*2));j<=Math.min(M-1,z+r*2);j++)for(let i=Math.max(0,Math.floor(x-r*2));i<=Math.min(N-1,x+r*2);i++)uv[j*N+i]-=f*Math.exp(-((i-x)**2+(j-z)**2)/(r*r))}
// ---- the light runs from Friday afternoon, through the night, to Sunday
const LIGHT=[[-.72,.62,-.30, 1.45,1.35,1.30, .17,.23,.58, .004,.010,.12, 3.4],[-.86,.42,.20, 2.35,1.05,.58, .15,.18,.55, .008,.009,.12, 2.6],[.45,.62,-.62, .10,.17,.44, .022,.032,.105, .001,.002,.014, 6.5],[.80,.46,.12, 2.20,1.75,1.25, .28,.38,.78, .010,.026,.20, 2.2],[-.55,.70,-.42, 1.15,1.15,1.25, .13,.17,.46, .004,.012,.12, 3],[-.60,.68,-.25, 1.60,1.50,1.42, .20,.27,.62, .005,.013,.13, 2.8],[.66,.60,-.25, 1.50,1.42,1.38, .18,.24,.58, .004,.012,.12, 3],[-.80,.50,-.30, .55,.55,1.05, .10,.13,.36, .003,.005,.05, 4.2]]
let lit=LIGHT[0].slice()
const RAMP=[[-2.4,hex('#050c5e')],[-.6,hex('#1026e0')],[.7,hex('#2f55ff')],[1.8,hex('#6fb4ff')],[3.2,hex('#e8f4ff')]]
const ramp=new Float32Array(257*3);for(let i=0;i<257;i++){const y=i/256*6-2.6;let k=0;while(k<3&&y>RAMP[k+1][0])k++;const c=mixc(RAMP[k][1],RAMP[k+1][1],clamp((y-RAMP[k][0])/(RAMP[k+1][0]-RAMP[k][0]),0,1));ramp.set(c,i*3)}
// ---- one step of the machine
let SX,CX,SZ,CZ
function swell(t,amp){const w=[[.052,-.168,1.15,.92],[-.083,-.118,.86,.52],[.19,-.21,1.7,.26]];SX=w.map(([a,,o])=>Float32Array.from({length:N},(_,i)=>Math.sin(a*i+o*t)));CX=w.map(([a,,o])=>Float32Array.from({length:N},(_,i)=>Math.cos(a*i+o*t)));SZ=w.map(([,b,,m])=>Float32Array.from({length:M},(_,j)=>Math.sin(b*j)*m*amp));CZ=w.map(([,b,,m])=>Float32Array.from({length:M},(_,j)=>Math.cos(b*j)*m*amp))}
function wave(){for(let j=0;j<M;j++)for(let i=0,k=j*N;i<N;i++,k++){const a=(u[i?k-1:k]+u[i<N-1?k+1:k]+u[j?k-N:k]+u[j<M-1?k+N:k])*.25;uv[k]=(uv[k]+(a-u[k])*.62)*.984}let q=0;for(let k=0;k<u.length;k++)q+=u[k]=(u[k]+uv[k])*.997;q=q/u.length*.12;for(let k=0;k<u.length;k++)u[k]-=q}
let rate=[],flip=false
function paint(snap,t){for(let i=0;i<N;i++)rate[i]=still?1:clamp((since*1.9-(flip?1-i/N:i/N))*7,0,1);const s0=SX[0],s1=SX[1],s2=SX[2],c0=CX[0],c1=CX[1],c2=CX[2]
 for(let j=0,k=0;j<M;j++){const a0=CZ[0][j],a1=CZ[1][j],a2=CZ[2][j],b0=SZ[0][j],b1=SZ[1][j],b2=SZ[2][j];for(let i=0;i<N;i++,k++){const on=rate[i];if(snap){h[k]=T[k];cm[k]=Tm[k];ce[k]=Te[k];cr[k]=Tr[k];cg[k]=Tg[k];cb[k]=Tb[k]}else{const d=T[k]-h[k];vh[k]=(vh[k]+d*.075*on)*.72;uv[k]-=vh[k]*.018;h[k]+=vh[k];cm[k]+=(Tm[k]-cm[k])*.17*on;ce[k]+=(Te[k]-ce[k])*.2*on;if(Tm[k]&&on>.02){const q=cm[k]<.1?1:.22;cr[k]+=(Tr[k]-cr[k])*q;cg[k]+=(Tg[k]-cg[k])*q;cb[k]+=(Tb[k]-cb[k])*q}}
   const m=cm[k],s=s0[i]*a0+c0[i]*b0+s1[i]*a1+c1[i]*b1+s2[i]*a2+c2[i]*b2,sw=(s+(s>0?s*s*.42:0)-.12)*(1-m*.93),y=sw+u[k]*(1-m*.6)+h[k],r=clamp(((sw+u[k]*1.3+2.6)/6*256)|0,0,256)*3,n=1-m,e=1+ce[k]*2.6,q=k*4;tex[q]=y;tex[q+1]=(ramp[r]*n+cr[k]*m)*e;tex[q+2]=(ramp[r+1]*n+cg[k]*m)*e;tex[q+3]=(ramp[r+2]*n+cb[k]*m)*e}}}
function spill(){ga.fill(0);for(let j=0,k=0;j<M;j++)for(let i=0;i<N;i++,k++){const e=ce[k]*cm[k];if(e>.02){const q=((j>>1)*gw+(i>>1))*3;ga[q]+=cr[k]*e;ga[q+1]+=cg[k]*e;ga[q+2]+=cb[k]*e}}
 const blur=(a,b,n,m,st,ln,R)=>{const w=1/(2*R+1);for(let l=0;l<m;l++)for(let c=0;c<3;c++){const o=l*ln+c;let q=0;for(let i=0;i<=R&&i<n;i++)q+=a[o+i*st];for(let i=0;i<n;i++){b[o+i*st]=q*w;if(i+R+1<n)q+=a[o+(i+R+1)*st];if(i-R>=0)q-=a[o+(i-R)*st]}}}
 for(const R of[3,4]){blur(ga,gb,gw,gh,3,gw*3,R);blur(gb,ga,gh,gw,gw*3,3,R)}
 for(let i=0;i<gw*gh;i++){const q=i*3,o=i*4;for(let c=0;c<3;c++)gp[o+c]=Math.min(255,Math.sqrt(ga[q+c])*200);gp[o+3]=255}}
// ---- layout
function size(){W=cv.clientWidth||innerWidth;H=cv.clientHeight||innerHeight;port=W<800;vis=clamp(W/(port?9.2:11.4),44,126);sizeGL();camera(0,0);let x0=0,z0=1e9,z1=-1e9;for(const x of[-.05,1.05])for(const y of[-.04,1.04]){const p=ray(x*W,y*H);x0=Math.max(x0,Math.abs(p[0]));z0=Math.min(z0,p[1]);z1=Math.max(z1,p[1])}
 N=Math.ceil(x0)*2+4;M=Math.ceil(z1-z0)+11;oz=Math.floor(z0)-3;alloc();gl.activeTexture(gl.TEXTURE1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gw,gh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.activeTexture(gl.TEXTURE0);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,N,M,0,gl.RGBA,gl.FLOAT,null)
 const at=(x,y,r)=>{const[a,b]=cell(x*W,y*H,2.5);const e=cell(W,y*H)[0]-cell(0,y*H)[0];return{x:a,z:b,w:e,s:Math.min(port?.74:1.05,e*r/62)}}
 const top=port?.40:.40,wa=at(.5,top,1);A={word:port?word(['TIDE','L8P'],wa.x,wa.z,wa.w*.87,Math.min(23,wa.w*.44)):word(['TIDEL8P'],wa.x,wa.z,wa.w*.88,wa.w*.178),friday:at(port?.5:.71,port?.31:.53,port?.94:.5),saturday:at(port?.5:.29,port?.31:.53,port?.98:.56),sunday:at(port?.5:.71,port?.32:.54,port?.86:.5),partners:at(port?.5:.79,port?.30:.55,port?.9:.42)}
 const f=at(port?.5:.25,port?.3:.52,1),k=port?.72:1.12;A.q=mask(g=>{g.lineWidth=5.6*k;g.beginPath();g.arc(f.x,f.z-9*k,8*k,-Math.PI*1.02,Math.PI*.22);g.bezierCurveTo(f.x+3*k,f.z+.2*k,f.x,f.z+1*k,f.x,f.z+8*k);g.stroke()});A.dot=mask(g=>g.fillRect(f.x-3*k,f.z+12*k,6*k,6*k));const b=at(.5,port?.36:.38,1);A.big=word(['8'],b.x,b.z,b.w*.8,port?20:30);const i=at(.5,port?.36:.42,1);A.idea=i;A.ask=spell('WHAT WOULD YOU BUILD?',i.x,i.z,i.w*.9,port?48:44,2);say()}
function sizeGL(){const w=Math.round(W*Q),q=Math.round(H*Q);if(cv.width!==w||cv.height!==q){cv.width=w;cv.height=q}gl.viewport(0,0,w,q)}
function say(){const i=A.idea;ideaMask=idea.trim()?spell(idea,i.x,i.z,i.w*.9,port?48:44,3):null}
// ---- run
const sec=['top','friday','saturday','sunday','idea','partners','faq','end'].map($),ticks=$('ticks');for(let i=0;i<48;i++)ticks.append(document.createElement('i'))
let shown=-1,first=true,px=0,py=0,ex=0,ey=0,ptr=null
function place(){const m=innerHeight*(port?.62:.55);let s=0;sec.forEach((e,i)=>{if(e.getBoundingClientRect().top<m)s=i});if(s!==scene){scene=s;since=0;flip=!flip}
 const y=scrollY,a=[0,...[1,2,3].map(i=>sec[i].offsetTop-innerHeight*.1),sec[4].offsetTop-innerHeight*.5],b=[48,42,24,3,0];let g=0;for(let i=0;i<4;i++)if(y>=a[i])g=mix(b[i],b[i+1],clamp((y-a[i])/(a[i+1]-a[i]),0,1));if(y<=0)g=48;const min=Math.round(g*60);if(min!==shown){shown=min;$('clock').textContent=String(min/60|0).padStart(2,'0')+':'+String(min%60).padStart(2,'0');const n=48-Math.ceil(g);[...ticks.children].forEach((e,i)=>e.classList.toggle('on',i<n))}}
let amp=.8,time=still?1.4:0,last=0,raf=0,acc=0,slow=0,cnt=0,moved=0,trial=0,q0=Q
// trust the canvas itself for its size: some apps open the page short and grow it without a resize event
const off=()=>{const w=cv.clientWidth,q=cv.clientHeight;return w>0&&q>0&&(w!==W||Math.abs(q-H)>1)}
function refit(now){if(off()){W=cv.clientWidth;H=cv.clientHeight;port=W<800;vis=clamp(W/(port?9.2:11.4),44,126);sizeGL();moved=now}else if(moved&&now-moved>110){moved=0;size();step(0,true)}}
function draw(){const L=lit,l=Math.hypot(L[0],L[1],L[2]);gl.clearColor(L[9]**.45,L[10]**.45,L[11]**.45,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.activeTexture(gl.TEXTURE1);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gw,gh,gl.RGBA,gl.UNSIGNED_BYTE,gp);gl.activeTexture(gl.TEXTURE0);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,N,M,gl.RGBA,gl.FLOAT,tex);gl.uniform1i(un.E,1);gl.uniform1f(un.glow,lit[12]);gl.uniform1f(un.spc,port?.12:.34);gl.uniformMatrix4fv(un.V,false,vp);gl.uniform3fv(un.cam,cam);gl.uniform2i(un.G,N,M);gl.uniform1f(un.oz,oz);gl.uniform1i(un.S,0);gl.uniform3f(un.L,L[0]/l,L[1]/l,L[2]/l);gl.uniform3f(un.sun,L[3],L[4],L[5]);gl.uniform3f(un.sky,L[6],L[7],L[8]);gl.uniform3f(un.fog,L[9],L[10],L[11]);const D=Math.hypot(...cam);gl.uniform1f(un.far,D*(port?1.12:1.10));gl.uniform1i(un.K,Q<1?7:11);gl.drawArraysInstanced(gl.TRIANGLES,0,18,N*M)}
function step(dt,snap){time+=dt;since+=dt;T.fill(0);Tm.fill(0);Te.fill(0);damp.fill(0);SCENES[scene](time)
 if(ptr&&!still){const c=cell(ptr.x,ptr.y,1.2);push(c[0],c[1],2.3,ptr.f);ptr.f*=.86;if(ptr.f<.01)ptr=null}
 if(!still)wave();const g=LIGHT[scene];for(let i=0;i<13;i++)lit[i]=snap?g[i]:lit[i]+(g[i]-lit[i])*.045;amp+=((port?.72:.86)*(port?[.86,.72,.8,.7,.34,.7,.66,.9]:[1,.8,.8,.75,.42,.8,.7,1])[scene]-amp)*(snap?1:.05);swell(time,amp);if(!still&&since<.62&&since>.02){const x=(flip?1-since*1.9:since*1.9)*N|0;if(x>=0&&x<N)for(let j=0;j<M;j++){uv[j*N+x]+=.12;if(x>2)uv[j*N+x-3]-=.12}}paint(snap,time);spill()}
function frame(now){raf=0;const ms=now-last;last=now;refit(now);place();acc=Math.min(acc+Math.min(ms,60)/1000,.05);let n=0;while(acc>=1/60-.0005&&n<3){step(1/60,false);acc-=1/60;n++}
 ex+=(px-ex)*.05;ey+=(py-ey)*.05;camera(ex*.10,ey*.035);draw()
 // keep it smooth: if frames run long, draw fewer pixels
 if(ms<200&&cnt<1e6){slow=slow?slow*.95+ms*.05:ms;if(++cnt>70){
  if(trial&&slow>trial*.88){Q=q0;cnt=1e9;sizeGL()} // fewer pixels didn't help: the phone is capping the rate, so keep it sharp
  else if(slow>21&&Q>.8){if(!trial)q0=Q;trial=slow;Q=Math.max(.8,Q*.72);cnt=20;slow=0;sizeGL()}else{trial=0;cnt=20}}}
 if(!document.hidden)raf=requestAnimationFrame(frame)}
const go=()=>{if(!gl)return;if(still){if(off())size();place();since=9;step(0,true);camera(0,0);draw()}else if(!raf){last=performance.now();raf=requestAnimationFrame(frame)}}
if(gl){try{setup();size();place();since=9;step(1/60,true);camera(0,0);draw();if(!still){h.fill(0);cm.fill(0);ce.fill(0);since=0;flip=false}first=false;go()}catch(e){console.error(e);document.documentElement.classList.add('flat')}
 new ResizeObserver(go).observe(cv);addEventListener('resize',go);document.addEventListener('visibilitychange',go);if(still)addEventListener('scroll',go,{passive:true})
 addEventListener('pointermove',e=>{px=e.clientX/W-.5;py=e.clientY/H-.5;if(e.target.closest?.('.plate,header,dialog'))return;ptr={x:e.clientX,y:e.clientY,f:Math.max(ptr?.f||0,clamp(Math.hypot(e.movementX,e.movementY)*.016,0,.24))}},{passive:true})
 addEventListener('pointerdown',e=>{if(!e.target.closest?.('.plate,header,dialog'))ptr={x:e.clientX,y:e.clientY,f:.62}},{passive:true})
 cv.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(raf);raf=1});cv.addEventListener('webglcontextrestored',()=>{raf=0;setup();size();go()})}
// ---- page
$('say').oninput=e=>{idea=e.target.value;if(gl){say();const i=A.idea;if(!still)push(i.x,i.z,5,.12);if(still)go()}$('use').textContent=idea.trim()?'Apply with this idea':'Apply to attend'};$('use').textContent='Apply to attend'
document.querySelectorAll('.wide li').forEach(l=>{const k=+l.dataset.k;l.onpointerenter=()=>{lift=k;if(still)go()};l.onpointerleave=()=>{lift=-1;if(still)go()}})
const D=$('form'),F=D.querySelector('form');let role='attend'
$('pins').replaceChildren(...PIN.map((c,i)=>{const b=document.createElement('button');b.type='button';b.style.background=c;b.setAttribute('aria-label',NAME[i]+' pin');b.setAttribute('aria-pressed',i===0);b.onclick=()=>{mine=i;[...$('pins').children].forEach(x=>x.setAttribute('aria-pressed',x===b));if(still)go()};return b}))
document.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>{role=b.dataset.role;const a=role==='attend';$('ft').textContent=a?'Apply to attend':'Help run Tideloop';F.querySelector('h2+p').textContent=a?'Dates and venue are still to come. Apply now and confirm later.':'Tell us who you are and what you’d like to look after.';F.querySelector('fieldset').hidden=!a;if(a&&idea.trim()&&!F.Idea.value)F.Idea.value=idea.trim();D.showModal()})
$('x').onclick=()=>D.close();D.onclick=e=>{if(e.target===D)D.close()}
F.onsubmit=e=>{e.preventDefault();const f=new FormData(F),body=[...f].map(([k,v])=>`${k}: ${v}`).join('\n');location.href=`mailto:hellotideloop@gmail.com?subject=${encodeURIComponent(role==='attend'?'Application to attend Tideloop':'Joining the Tideloop organising team')}&body=${encodeURIComponent(body)}`;$('fnote').textContent='Your email should be open now. Press send there to finish. If it didn’t open, write to hellotideloop@gmail.com.'}
