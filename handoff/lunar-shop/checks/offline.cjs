'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'04-offline.json'),'utf8'));
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
  async function load(snapshot, now) {
    const page=await browser.newPage({offline:true,viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    try {
      await page.clock.setFixedTime(new Date(now));
      await page.addInitScript(s=>localStorage.setItem('lunar-shop:standard:v1:slot:1',JSON.stringify(s)),snapshot);
      await page.goto(pathToFileURL(path.resolve('prototype.html')).href);
      await page.getByRole('button',{name:'Продолжить',exact:true}).first().click();
      await page.waitForFunction(()=>activeSlot&&!slotOpening);
      const state=await page.evaluate(()=>[stock,tea,finishedBrews.reduce((n,x)=>n+x.quantity,0),brewQueue.length,...beds.slice(0,2).map(b=>b.state)]);
      assert.deepEqual(state,[15,0,2,0,'ready','ready']);
      assert.deepEqual(errors,[]);
      return await page.evaluate(()=>JSON.parse(localStorage.getItem('lunar-shop:standard:v1:slot:1')));
    } finally {await page.close();}
  }
  try {
    const now=fixture.savedAt+10800000;
    let saved=await load(fixture,now);
    await load(saved,now);
    console.log('PASS offline garden cap, ready beds, queued brews, no duplicate harvest');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
