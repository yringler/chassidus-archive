const { chromium } = require('playwright');
const fs=require('fs');
fs.mkdirSync(__dirname+'/../raw/ajax',{recursive:true});  // gitignored working dir
(async()=>{
  const b=await chromium.launch();
  const ctx=await b.newContext({userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'});
  const p=await ctx.newPage();
  const log=[];
  p.on('request',r=>{ if(r.resourceType()==='xhr'||r.resourceType()==='fetch'||r.url().includes('admin-ajax')) log.push({t:'req',m:r.method(),u:r.url(),post:r.postData()}); });
  p.on('response',async r=>{ if(r.url().includes('admin-ajax')){ let body=''; try{body=await r.text();}catch(e){} log.push({t:'resp',u:r.url(),s:r.status(),h:r.headers()['content-type'],len:body.length}); fs.writeFileSync(__dirname+'/../raw/ajax/pw_resp_'+log.length+'.json',body);} });
  await p.goto('https://otzerhachassidus.com/play/',{waitUntil:'domcontentloaded',timeout:90000});
  await p.waitForTimeout(4000);
  console.log('title',await p.title());
  // click English language filter
  const a=p.locator('.accordion[data-tax="oz_lang"] a[data-catid="650"]');
  console.log('lang links',await a.count());
  await a.first().evaluate(e=>e.click());
  await p.waitForTimeout(12000);
  console.log('rows',await p.locator('.music-table tbody tr').count(), await p.locator('#results-count').innerText().catch(()=>''));
  fs.writeFileSync(__dirname+'/../raw/ajax/pw_log.json',JSON.stringify(log,null,1));
  console.log(JSON.stringify(log).slice(0,2000));
  await b.close();
})();
