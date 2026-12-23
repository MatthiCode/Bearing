// Bearing — modèle 3D des coffres (three.js, seulement pour fabriquer les images de chests/ ; l'app n'en dépend pas).
import * as T from 'three';
import {SVGLoader} from 'three/examples/jsm/loaders/SVGLoader.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {Brush,Evaluator,SUBTRACTION,INTERSECTION} from 'three-bvh-csg';
const PAL={commun:{b:'#2f74ea',l:'#4c90f8',m:'#e3ebfa',k:'#ffb21f',ink:'#14357f',in:'#1a45a3'},rare:{b:'#7c3be0',l:'#9a62f4',m:'#ffc742',k:'#ff70cc',ink:'#3a0f7c',in:'#4c1c98'},epique:{b:'#e2540c',l:'#f47a18',m:'#ffcf4d',k:'#fff4d6',ink:'#6e1c08',in:'#a83c08'}};
const mat=(c,o={})=>new T.MeshPhysicalMaterial({color:c,roughness:.78,...o});
// Tracé SVG → contour lissé (coins arrondis), échantillonné régulièrement
const outline=(d,sig=.5,N=260)=>{const sh=new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths[0].subPaths[0];let P=sh.getSpacedPoints(N);if(P[0].distanceTo(P[P.length-1])<1e-3)P.pop();
 const n=P.length,step=sh.getLength()/N,k=Math.ceil(sig*3/step),w=[];for(let i=-k;i<=k;i++)w.push(Math.exp(-((i*step/sig)**2)/2));const S=w.reduce((a,b)=>a+b);
 const Q=P.map((_,i)=>{let x=0,y=0;w.forEach((q,j)=>{const p=P[(i+j-k+n*9)%n];x+=p.x*q;y+=p.y*q});return new T.Vector2(x/S,y/S)});return new T.Shape(Q)};
const exGeo=(sh,depth,b,seg=8)=>{const e=new T.ExtrudeGeometry(sh,{depth:depth-2*b,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelOffset:-b,bevelSegments:seg});e.translate(0,0,b);return e};
const mesh=(geo,m)=>{const o=new T.Mesh(geo,m);o.castShadow=o.receiveShadow=true;return o};
const E=new Evaluator();E.attributes=['position','normal'];E.useGroups=true;
const strip=g=>{g=g.clone();g.deleteAttribute('uv');g.clearGroups();return g};
const csg=(a,b,op)=>{const r=E.evaluate(a,b,op);r.castShadow=r.receiveShadow=true;r.updateMatrixWorld();return r};
const br=(geo,m,x=0,y=0,z=0,s=[1,1,1])=>{const b=new Brush(strip(geo),m);b.position.set(x,y,z);b.scale.set(...s);b.updateMatrixWorld();return b};
const flat=r=>{const g=r.geometry;r.updateMatrixWorld();return r};
export function build(rar,A){const c=PAL[rar],a=A[rar],D=14.5,s=a.seam,g=new T.Group(),f=new T.Group();
 const B=mat(c.b),L=mat(c.l),M=mat(c.m,{roughness:.6}),K=mat(c.k,{roughness:.55}),I=mat(c.in),Ink=mat(c.ink);
 // caisse creuse
 const bs=outline(a.boxClean,.55),ls=outline(a.lidClean,.55),bg=exGeo(bs,D,1.5),lg=exGeo(ls,D+.8,1.5);
 const cy=s+4,cav=new RoundedBoxGeometry(18.6,12,D-4,5,1.6);
 let body=csg(br(bg,B),br(cav,I,12,s+.2+4.4,D/2),SUBTRACTION);f.add(body);
 // couvercle creux, pivot à l'arrière
 const piv=new T.Group();piv.position.set(0,s-.1,.6);let lid=csg(br(lg,L,0,0,-.4),br(new RoundedBoxGeometry(17.6,7,D-4.4,5,1.4),I,12,s+.6,D/2),SUBTRACTION);const lh=new T.Group();lh.position.set(0,-(s-.1)+(rar==='commun'?1.05:1.5),-.6);lh.add(lid);piv.add(lh);f.add(piv);
 // coins : la forme gonflée, gardée seulement dans une sphère à chaque angle
 const caps=(geo,z0,pts,to,k,dz)=>{const bb=new T.Box3().setFromBufferAttribute(geo.attributes.position),ce=bb.getCenter(new T.Vector3()),grow=1+k;const gg=strip(geo);gg.translate(-ce.x,-ce.y,-ce.z);gg.scale(grow,grow*1.004,1+k*1.2);gg.translate(ce.x,ce.y,ce.z);
  for(const [x,y,r] of pts)for(const z of [z0,z0+dz]){const o=csg(br(gg,M,0,0,to===lh?-.4:0),br(new T.SphereGeometry(r,40,28),M,x,y,z),INTERSECTION);to.add(o)}};
 if(rar==='rare')caps(bg,0,[[.6,a.bot-.2,6],[23.4,a.bot-.2,6]],f,.028,D);
 if(rar==='epique'){const band=(geo,to,dz)=>{const bb=new T.Box3().setFromBufferAttribute(geo.attributes.position),ce=bb.getCenter(new T.Vector3()),gg=strip(geo);gg.translate(-ce.x,-ce.y,-ce.z);gg.scale(1.01,1.05,1.05);gg.translate(ce.x,ce.y,ce.z);
  for(const x of [3.5,20.5]){let o=csg(br(gg,M,0,0,dz),br(new RoundedBoxGeometry(3.1,60,60,4,.5),M,x,0,0),INTERSECTION);o=csg(br(o.geometry,M),to===f?br(new RoundedBoxGeometry(19.4,12.8,D-3.2,5,1.6),M,12,s+4.6,D/2):br(new RoundedBoxGeometry(18.4,7.8,D-3.6,5,1.4),M,12,s+.6,D/2),SUBTRACTION);to.add(o)}};
  band(bg,f,0);band(lg,lh,-.4)}
 // clous
 const nail=(x,y,z,to,r=.7)=>{const n=mesh(new T.SphereGeometry(r,24,16),mat(rar==='epique'?'#f2a01e':'#fff3c4'));n.scale.z=.6;n.position.set(x,y,z);to.add(n)};
 if(rar==='rare'){nail(3.1,a.bot-3,D+.35,f);nail(20.9,a.bot-3,D+.35,f)}
 if(rar==='epique')for(const x of [3.5,20.5])for(const y of [s+4.6,a.bot-3.2])nail(x,y,D+.42,f,.62)
 // plaque + cadenas
 const front=new T.Group(),pl=mesh(exGeo(outline(a.plate,.4),1.7,.7),M);pl.position.z=D-.2;front.add(pl);
 const lk=mesh(exGeo(outline(a.lock,.3),1.9,.8),K);lk.position.z=D+1.1;front.add(lk);
 const hz=D+2.92,h1=mesh(new T.CylinderGeometry(.92,.92,.3,28),Ink),h2=mesh(new RoundedBoxGeometry(.85,2.5,.3,3,.15),Ink);h1.rotation.x=Math.PI/2;h1.position.set(12,s+1.55,hz);h2.position.set(12,s+2.9,hz);front.add(h1,h2);f.add(front);
 // étoile du légendaire, sur le couvercle
 if(rar==='epique'){const st=new T.Shape();for(let i=0;i<10;i++){const r=i%2?1.75:3.3,t=-Math.PI/2+i*Math.PI/5;st[i?'lineTo':'moveTo'](Math.cos(t)*r,Math.sin(t)*r)}st.closePath();
  let P=st.getSpacedPoints(200);P.pop();const n=P.length;P=P.map((_,i)=>{let x=0,y=0;for(let j=-9;j<=9;j++){const p=P[(i+j+n)%n];x+=p.x;y+=p.y}return new T.Vector2(x/19,y/19)});
  const o=mesh(exGeo(new T.Shape(P),2,.8),mat('#ffd23f',{roughness:.5}));o.position.set(12,-1.6,D/2+2);lh.add(o)}
 // lumière dedans
 const glow=new T.Mesh(new RoundedBoxGeometry(18,.5,D-4.5,3,.2),new T.MeshBasicMaterial({color:'#ffd873',toneMapped:false}));glow.position.set(12,s+3.2,D/2);f.add(glow);
 const pt=new T.PointLight('#ffcf6a',0,60,1.2);pt.position.set(12,s-1,D/2);f.add(pt);
 f.scale.y=-1;f.position.set(-12,a.bot/2+.6,-D/2);g.add(f);
 return {g,set(ang,o){piv.rotation.x=ang;glow.material.color.set(c.in).lerp(new T.Color('#ffeaa6'),Math.min(1,o*1.6));pt.intensity=95*o;}}}
let R,S,C,cur;
window.init=(rar,A,W,H)=>{R=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});R.setSize(W,H);R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;R.toneMapping=T.NoToneMapping;
 S=new T.Scene();S.environment=new T.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04).texture;S.environmentIntensity=.5;S.add(new T.HemisphereLight('#fff','#ffe2c4',.35));
 const k=new T.DirectionalLight('#fff',1.5);k.position.set(-16,34,30);k.castShadow=true;Object.assign(k.shadow.camera,{left:-26,right:26,top:26,bottom:-26});k.shadow.mapSize.set(2048,2048);k.shadow.radius=10;k.shadow.bias=-.0006;k.shadow.normalBias=.08;S.add(k);
 cur=build(rar,A);cur.g.rotation.set(.27,-.42,0,'XYZ');S.add(cur.g);C=new T.PerspectiveCamera(20,W/H,1,400);};
window.view=(v)=>{C.position.set(v.x,v.y,v.d);C.lookAt(v.x,v.y,0)};
window.snap=(ang,o)=>{cur.set(ang,o);R.render(S,C);return R.domElement.toDataURL()};
