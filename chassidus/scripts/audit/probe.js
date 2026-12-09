const ids=[];const N=+process.argv[2],MAX=+process.argv[3];while(ids.length<N){const x=1+Math.floor(Math.random()*MAX);if(!ids.includes(x))ids.push(x)}
ids.sort((a,b)=>a-b);
(async()=>{const out=[];for(const i of ids){const r=await fetch('https://json.heichalapp.com/items/'+i);let j=null;if(r.status==200){j=await r.json()}out.push({id:i,status:r.status,linkType:j?.linkType,hasFile:!!j?.filePath,author:j?.author?.id,lang:null,dur:j?.duration});await new Promise(r=>setTimeout(r,450))}
require('fs').writeFileSync('data/probe_'+process.argv[4]+'.json',JSON.stringify(out));
const ok=out.filter(o=>o.status==200);console.log('sampled',out.length,'ok',ok.length,'withFile',ok.filter(o=>o.hasFile).length,'links',ok.filter(o=>o.linkType).length);
const buckets={};for(const o of out){const b=Math.floor(o.id/5000)*5000;buckets[b]=buckets[b]||[0,0];buckets[b][1]++;if(o.status==200)buckets[b][0]++}console.log(buckets)})();
