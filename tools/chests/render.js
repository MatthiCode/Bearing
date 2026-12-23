// Rend chaque coffre : une bande d'images (couvercle de fermé à ouvert), au double de la taille finale.
const fs=require('fs'),{chromium}=require('playwright'),{A}=require('./shapes.js');
const ANG=[0,.06,.12,.19,.3,.5,.76,1.04,1.32,1.58,1.78,1.88,1.82,1.75];
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});fs.mkdirSync(__dirname+'/out',{recursive:true});
await Promise.all(['commun','rare','epique'].map(async r=>{const p=await b.newPage();p.on('pageerror',e=>console.log(r,e.message));await p.setContent('<body></body>');await p.addScriptTag({path:__dirname+'/model.min.js'});
const l=await p.evaluate(([r,A,N])=>{init(r,A,1040,1040);view({x:0,y:3,d:112});return N.map((a,i)=>snap(a,Math.min(1,a/1.2)))},[r,A,ANG]);l.forEach((u,i)=>fs.writeFileSync(`${__dirname}/out/${r}-${i}.png`,Buffer.from(u.split(',')[1],'base64')))}));await b.close()})()
