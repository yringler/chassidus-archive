const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1400,height:900}});const reqs=[];p.on('request',r=>{if(/heichalapp|api\.chassidus/.test(r.url())&&!/images/.test(r.url()))reqs.push(r.method()+' '+r.url())});
for(const u of ['https://chassidus-content.com/yi','https://chassidus-content.com/en/category/2','https://chassidus-content.com/yi/authors']){await p.goto(u,{waitUntil:'networkidle'});await p.waitForTimeout(2000);const ins=await p.$$eval('input',a=>a.map(i=>i.placeholder+'|'+i.type));console.log(u,'inputs:',ins);}
reqs.length=0;const inp=await p.$('input');if(inp){await inp.fill('כהן');await p.waitForTimeout(2500);console.log('after typing, requests:',reqs);console.log((await p.innerText('body')).slice(0,300))}
await b.close()})();
