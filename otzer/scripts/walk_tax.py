import json,sys,time,subprocess,os,urllib.parse
sys.path.insert(0,os.path.dirname(__file__))
import parse_bf
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
base=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')+'/'
F=json.load(open(base+'data/taxonomy/terms.json'))
taxes=sys.argv[1].split(',')
os.makedirs(base+'raw/tax',exist_ok=True)  # gitignored scratch for the fetched pages
out={}
if os.path.exists(base+'data/taxonomy/term_counts.json'): out=json.load(open(base+'data/taxonomy/term_counts.json'))
for tax in taxes:
    for t in F[tax]:
        key=f"{tax}:{t['id']}"
        if key in out: continue
        slug=t['url'].rstrip('/').split('/')[-1]  # already percent-encoded
        url="https://otzerhachassidus.com/play/?filter%5b"+tax+"%5d%5b%5d="+slug
        fn=base+f"raw/tax/{tax}_{t['id']}.html"
        subprocess.run(['curl','-sS','-A',UA,'--max-time','120','-o',fn,url])
        o=parse_bf.parse(fn)
        rec={'tax':tax,'id':t['id'],'name':t['name'],'results_count':o['results_count'] if o else None,
             'first_ids':o['order'] if o else None}
        if o:
            rec['first_items']={k:{'title':v.get('display_title'),'length':v.get('length'),'parts':v.get('parts'),'src':v.get('src'),
               'presenter':[list(x.values())[0] for x in (v.get('oz_presenter') or {}).values()],
               'subject':[list(x.values())[0] for x in (v.get('oz_subject') or {}).values()],
               'lang':[list(x.values())[0] for x in (v.get('oz_lang') or {}).values()],
               'litwork':[list(x.values())[0] for x in (v.get('oz_litwork') or {}).values()],
               'topic':[list(x.values())[0] for x in (v.get('oz_topic') or {}).values()],
               'courtesy':v.get('courtesy')} for k,v in o['data'].items()}
        out[key]=rec
        json.dump(out,open(base+'data/taxonomy/term_counts.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
        os.remove(fn)
        print(key,t['name'],rec['results_count'],flush=True)
        time.sleep(2)
