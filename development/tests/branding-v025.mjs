import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';
const out=resolve(process.argv[2]);await mkdir(out,{recursive:true});
const dir=await mkdtemp(join(tmpdir(),'dice-branding-')),svc=createDice({database:join(dir,'brand.sqlite'),uiVersion:'v024'});
let browser;
try{
 const base=await svc.start(),errors=[];
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US'});page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
 for(const name of ['dice-logo.svg','dice-logo-dark.svg','dice-icon.svg']){
  const response=await page.request.get(base+'/ui/v018/'+name);
  assert.equal(response.status(),200);assert.match(response.headers()['content-type'],/^image\/svg\+xml/);
  assert.deepEqual(await response.body(),await readFile(new URL('../apps/web/v018/'+name,import.meta.url)));
 }
 const visibleImage=async sel=>{const loc=page.locator(sel);await loc.waitFor();assert.ok(await loc.evaluate(e=>e.complete&&e.naturalWidth>0&&e.getBoundingClientRect().width>0))};
 await visibleImage('#login .dice-logo-light');await page.screenshot({path:join(out,'login-light.png')});
 await page.locator('#login-theme').selectOption('dark');await visibleImage('#login .dice-logo-dark');assert.equal(await page.locator('#login .dice-logo-light').isVisible(),false);await page.screenshot({path:join(out,'login-dark.png')});
 await page.locator('#login-theme').selectOption('light');await page.getByRole('button',{name:'Continue as Minh'}).click();await page.locator('#app').waitFor();
 await visibleImage('.dice-rail-brand .dice-logo-light');await page.screenshot({path:join(out,'messenger-light.png')});
 await page.goto(base+'/admin');await visibleImage('.top .brand img');await page.screenshot({path:join(out,'admin-light.png')});
 const mobile=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
 await mobile.goto(base);await mobile.locator('#login .dice-logo-light').waitFor();assert.ok(await mobile.locator('#login .dice-logo-light').evaluate(e=>e.complete&&e.naturalWidth>0));await mobile.screenshot({path:join(out,'mobile-login.png')});await mobile.close();
 // Raster app icons from exactly the same SVG master, not a different design.
 const iconPage=await browser.newPage({viewport:{width:1024,height:1024}});
 const master=await readFile(new URL('../apps/web/v018/dice-icon.svg',import.meta.url),'utf8');
 const desktopAssets=resolve('apps/desktop/assets');await mkdir(desktopAssets,{recursive:true});
 const iconset=join(out,'dice.iconset');await mkdir(iconset,{recursive:true});
 for(const size of [16,24,32,48,64,128,180,256,512,1024]){
  const result=await iconPage.evaluate(async ({master,size})=>{
   const img=new Image(),url=URL.createObjectURL(new Blob([master.replace('<svg ','<svg width="192" height="192" ')],{type:'image/svg+xml'}));
   try{
    img.src=url;await img.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,size,size);
    const sample=(x,y)=>Array.from(ctx.getImageData(Math.min(size-1,Math.floor(x/192*size)),Math.min(size-1,Math.floor(y/192*size)),1,1).data);
    const tests=[[[60,60],[2,199,244]],[[145,52],[36,202,122]],[[60,132],[254,195,4]],[[145,145],[252,37,104]],[[121,76],[3,31,71]],[[121,116],[3,31,71]]];
    if(size>=48)for(const [xy,rgb] of tests){const actual=sample(...xy);if(actual[3]!==255||rgb.some((v,i)=>Math.abs(v-actual[i])>8))throw Error('Icon sample mismatch '+JSON.stringify({size,xy,actual,rgb}))}
    if(size>=48&&sample(0,0)[3]!==0)throw Error('Icon corner is not transparent');
    return canvas.toDataURL('image/png').split(',')[1];
   }finally{URL.revokeObjectURL(url)}
  },{master,size});
  const png=Buffer.from(result,'base64');const path=join(out,'icon-'+size+'.png');await writeFile(path,png);
  if(size===180)await writeFile(resolve('apps/web/v018/dice-touch-icon.png'),png);
  if([16,32,128,256,512].includes(size))await writeFile(join(iconset,'icon_'+size+'x'+size+'.png'),png);
  if([32,64,256,512,1024].includes(size)){const half=size/2;await writeFile(join(iconset,'icon_'+half+'x'+half+'@2x.png'),png)}
 }
 assert.deepEqual(errors,[]);await writeFile(join(out,'branding-report.json'),JSON.stringify({status:'pass',loginLight:true,loginDark:true,rail:true,admin:true,mobileLogin:true,svgHttp:true,iconSizes:10,browserErrors:0},null,2)+'\n');
 console.log('PASS light/dark login, messenger navigation, admin, mobile login, SVG HTTP, icon raster assets');
}finally{await browser?.close();await svc.close();await rm(dir,{recursive:true,force:true})}
