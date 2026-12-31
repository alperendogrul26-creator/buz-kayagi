// hızlı yakın görüntü: KOK=<public> node bas.cjs PORT cikti.png '<json: [{g:{kask:[id],..},c:{y,h,a,e},o:{}}]>' [boy]
const {chromium}=require('playwright'),fs=require('fs');const [,,PT,OUT,J,S='460']=process.argv,R=process.env.KOK;
(async()=>{const MT={html:'text/html',js:'text/javascript',webp:'image/webp',jpg:'image/jpeg',png:'image/png'};const h=require('http').createServer((q,s)=>{const u=decodeURIComponent(q.url.split('?')[0]),f=u==='/t.html'?'/tmp/k/oy/t.html':R+u;if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.statusCode=404;return s.end()}s.setHeader('content-type',MT[f.split('.').pop()]||'application/octet-stream');s.end(fs.readFileSync(f))}).listen(+PT);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage({viewport:{width:+S,height:+S}});p.on('pageerror',e=>console.log('HATA',String(e.message).slice(0,300),String(e.stack).slice(0,400)));p.on('console',m=>{if(m.type()==='error')console.log('KONSOL',m.text().slice(0,300))});p.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url())});
await p.addInitScript(()=>{let s=7;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647}});await p.goto(`http://localhost:${PT}/t.html?w=${S}&h=${S}`);await p.waitForFunction('window.ok',null,{timeout:60000,polling:100});let i=0;
for(const q of JSON.parse(J)){if(q.g!==undefined||!i)await p.evaluate(async q=>{await giy(q.g,q.o||{magaza:1,yakin:1});poz(q.p||{f:{speed:0}},q.p?70:20)},q);const d=await p.evaluate(c=>{cek(c);return r.domElement.toDataURL('image/png')},q.c||{});fs.writeFileSync(`/tmp/bas_${i++}.png`,Buffer.from(d.split(',')[1],'base64'))}
await b.close();h.close();require('child_process').execSync(`python3 -c "
from PIL import Image
L=[Image.open(f'/tmp/bas_{i}.png').convert('RGB') for i in range(${i})]; n=min(4,len(L)); w,h=L[0].size; o=Image.new('RGB',(w*n,h*((len(L)+n-1)//n)),'white')
for i,x in enumerate(L): o.paste(x,(i%n*w,i//n*h))
o.save('${OUT}')"`);process.exit(0)})()
