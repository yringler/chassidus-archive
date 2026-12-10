import os,json,random,subprocess,time,urllib.parse,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from shards import read_shards
base=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')+'/'
r=read_shards(base+'data/catalog/media')
aud=[x for x in r if x['mime'].startswith('audio') or x['mime'].startswith('video')]
random.seed(7)
pick=[]
for y in ['2013','2014','2015','2017','2018','2019','2020','2021','2022','2024','2025']:
    c=[x for x in aud if x['date'][:4]==y and x['filesize']!='']
    pick+=random.sample(c,min(1,len(c)))
pick+=random.sample([x for x in aud if x['filesize']==''],6)
pick+=random.sample([x for x in aud if x['url'].lower().endswith('.wav')],2)
pick+=random.sample([x for x in aud if x['url'].lower().endswith('.m4a')],2)
pick+=[x for x in r if x['mime']=='video/mp4']
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
out=json.load(open(base+'data/hosting/head_sample.json'))
done={o['id'] for o in out}
for x in pick:
    if x['id'] in done: continue
    p=urllib.parse.urlparse(x['url'])
    url=p._replace(path=urllib.parse.quote(p.path)).geturl()
    res=subprocess.run(['curl','-sS','-I','-A',UA,'--max-time','40',url],capture_output=True,text=True).stdout
    h={};status=''
    for line in res.splitlines():
        if line.startswith('HTTP/') and 'Connection Established' not in line: status=line.strip()
        if ':' in line:
            k,v=line.split(':',1);h[k.strip().lower()]=v.strip()
    o=dict(id=x['id'],date=x['date'],url=x['url'],status=status,content_length=h.get('content-length'),content_type=h.get('content-type'),
           last_modified=h.get('last-modified'),accept_ranges=h.get('accept-ranges'),etag=h.get('etag'),server=h.get('server'),
           wp_filesize=x['filesize'],length=x['length'],bitrate=x['bitrate_kbps'],presenter=x['presenter'])
    out.append(o);print(o['id'],o['date'][:10],status,o['content_length'],o['content_type'],o['last_modified'],o['wp_filesize'],o['length'],o['bitrate'],x['url'][-40:],flush=True)
    json.dump(out,open(base+'data/hosting/head_sample.json','w'),ensure_ascii=False,indent=1)
    time.sleep(1.2)
