const { chromium } = require('playwright');
const fs=require('fs');
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext(); const p=await ctx.newPage();
 const log=[];
 p.on('request',r=>{ if(/\.(png|jpg|jpeg|svg|woff2?|ttf|css)(\?|$)/.test(r.url())) return; log.push({t:Date.now(),type:'req',method:r.method(),url:r.url(),rtype:r.resourceType(),headers:r.headers(),post:r.postData()?.slice(0,500)});});
 p.on('response',async r=>{ const u=r.url(); if(/\.(png|jpg|jpeg|svg|woff2?|ttf|css)(\?|$)/.test(u)) return; let body=null; const ct=r.headers()['content-type']||''; if(/json|text\/plain/.test(ct)){try{body=(await r.text()).slice(0,3000)}catch(e){}} log.push({t:Date.now(),type:'res',status:r.status(),url:u,headers:r.headers(),body});});
 const urls=process.argv.slice(2);
 for(const u of urls){ console.log('GOTO',u); await p.goto(u,{waitUntil:'networkidle',timeout:60000}).catch(e=>console.log(e.message)); await p.waitForTimeout(3000); console.log('URL now',p.url()); fs.writeFileSync('shot_'+urls.indexOf(u)+'.txt',(await p.innerText('body').catch(()=>'')).slice(0,3000)); await p.screenshot({path:'shot_'+urls.indexOf(u)+'.png'});
  const links=await p.$$eval('a',as=>as.map(a=>a.href)).catch(()=>[]); fs.writeFileSync('links_'+urls.indexOf(u)+'.txt',[...new Set(links)].join('\n'));}
 fs.writeFileSync(process.env.OUT||'net1.json',JSON.stringify(log,null,1)); await b.close();
})();
