import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
mkdirSync('screens',{recursive:true});
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4173'],{stdio:'inherit'});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
 const url='http://127.0.0.1:4173/';
 for(let n=0;n<50;n++){try{await fetch(url);break}catch{await new Promise(r=>setTimeout(r,200))}}
 for(const [width,height] of [[1280,800],[800,360],[1440,900]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width!==1440,serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
  page.on('requestfailed',r=>errors.push(r.url()));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  await page.goto(url);
  const start=page.locator('[data-start]');
  await start.waitFor({timeout:60000});
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'screens/home-'+width+'.png'});
  await start.click();
  await page.waitForSelector('body[data-state=playing]');
  await page.waitForTimeout(700);
  await page.screenshot({path:'screens/play-'+width+'.png'});
  assert(await page.evaluate(()=>!!document.querySelector('canvas').getContext('webgl2')));
  const track=page.locator('[aria-label="Thanh kéo lực đánh cơ"]');
  const box=await track.boundingBox();
  assert(box && box.y+box.height<=height+1 && box.width>=25,JSON.stringify(box));
  await page.getByLabel('Tạm dừng trận đấu',{exact:true}).click();
  await page.waitForSelector('body[data-state=paused]');
  await page.getByLabel('Tiếp tục trận đấu',{exact:true}).click();
  await page.getByLabel('Thể loại và cấu hình trận đấu',{exact:true}).click();
  await page.screenshot({path:'screens/config-'+width+'.png'});
  await page.getByLabel('Đóng cấu hình trận đấu',{exact:true}).click();
  if(width===1280){
   await page.evaluate(()=>{const gl=document.querySelector('canvas').getContext('webgl2');const ext=gl.getExtension('WEBGL_lose_context');ext.loseContext();setTimeout(()=>ext.restoreContext(),500)});
   await page.waitForSelector('body[data-state=paused]');
   await page.waitForSelector('[role=alert]',{state:'detached'});
   await page.getByLabel('Tiếp tục trận đấu',{exact:true}).click();
   await page.waitForTimeout(600);
   await page.screenshot({path:'screens/restored.png'});
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
} finally {await browser.close();server.kill()}
