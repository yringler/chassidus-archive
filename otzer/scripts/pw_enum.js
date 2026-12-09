// Enumerate oz_play_query results per presenter via a real browser session (same requests as clicking "load more").
const { chromium } = require('playwright');
const fs=require('fs');
const base=require('path').join(__dirname,'..')+'/';
const F=JSON.parse(fs.readFileSync(base+'data/taxonomy/terms.json'));
const tax=process.argv[2]||'oz_presenter';
const outf=base+'raw/ajax/enum_'+tax+'.json';  // gitignored working file, read by build_catalog.py
fs.mkdirSync(base+'raw/ajax',{recursive:true});
let out=fs.existsSync(outf)?JSON.parse(fs.readFileSync(outf)):{};
(async()=>{
  const b=await chromium.launch();
  const ctx=await b.newContext({userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'});
  const p=await ctx.newPage();
  await p.goto('https://otzerhachassidus.com/play/',{waitUntil:'domcontentloaded',timeout:120000});
  await p.waitForTimeout(3000);
  for(const t of F[tax]){
    if(out[t.id] && out[t.id].done) continue;
    const rec={id:t.id,name:t.name,count:null,items:{},order:[]};
    for(let pg=1;pg<200;pg++){
      const r=await p.evaluate(async([tax,id,pg])=>{
        const fd=new URLSearchParams();fd.append('action','oz_play_query');fd.append('p',pg);fd.append(`filters[${tax}][]`,id);
        const res=await fetch('/wp-admin/admin-ajax.php',{method:'POST',body:fd,credentials:'include'});
        return await res.text();
      },[tax,t.id,pg]);
      let j; try{j=JSON.parse(r);}catch(e){console.log('parse fail',t.id,pg,r.slice(0,200));break;}
      rec.count=j.results_count;
      const ord=j.order||[];
      if(ord.length===0) break;
      ord.forEach(i=>{rec.order.push(i); if(j.results[i]) rec.items[i]=j.results[i];});
      await new Promise(r=>setTimeout(r,1500));
      if(rec.order.length>=rec.count) break;
    }
    rec.done=true; out[t.id]=rec;
    fs.writeFileSync(outf,JSON.stringify(out));
    console.log(t.id,t.name,rec.count,rec.order.length,Object.keys(rec.items).length);
  }
  await b.close();
})();
