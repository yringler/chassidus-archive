import json,glob,csv,html,re,collections,urllib.parse,os
base=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')+'/'
media=[]
for f in sorted(glob.glob(base+'raw/rest-media/p*.json'),key=lambda s:int(re.findall(r'p(\d+)',s)[-1])):
    media+=json.load(open(f))
seen=set();M=[]
for x in media:
    if x['id'] in seen: continue
    seen.add(x['id']);M.append(x)
# enumeration (shiur metadata keyed by attachment id)
E={}
ef=base+'raw/ajax/enum_oz_presenter.json'
if os.path.exists(ef):
    for pid,rec in json.load(open(ef)).items():
        for iid,it in rec['items'].items():
            E[int(iid)]=it
def names(d):
    return ' | '.join(list(v.values())[0] for v in (d or {}).values()) if isinstance(d,dict) else ''
def norm_src(s):
    s=s or ''
    if s.startswith('//'): s='https:'+s
    elif not s.startswith('http'): s='https://'+s
    s=s.replace('http://','https://',1)
    return urllib.parse.unquote(s)
rows=[]
for x in M:
    md=x.get('media_details') or {}
    src=norm_src(x.get('source_url'))
    host=urllib.parse.urlparse(src).netloc
    e=E.get(x['id'],{})
    rows.append(dict(id=x['id'],date=x['date'],modified=x['modified'],mime=x['mime_type'],
        title=html.unescape(x['title']['rendered']),
        display_title=e.get('display_title',''),
        presenter=names(e.get('oz_presenter')),lang=names(e.get('oz_lang')),
        litwork=names(e.get('oz_litwork')),topic=names(e.get('oz_topic')),subject=names(e.get('oz_subject')),
        parts=e.get('parts',''),pdf=e.get('attachment',''),courtesy=(e.get('courtesy') or {}).get('courtesy','') if isinstance(e.get('courtesy'),dict) else '',
        length_s=md.get('length',''),length=md.get('length_formatted',''),filesize=md.get('filesize',''),
        bitrate_kbps=round(md['bitrate']/1000) if md.get('bitrate') else '',sample_rate=md.get('sample_rate',''),
        channels=md.get('channels',''),dataformat=md.get('dataformat',''),
        host=host,url=src,parent_post=x.get('post') or '',author=x.get('author')))
# propagate head metadata to its parts
def stem(u):
    fn=u.rsplit('/',1)[-1]
    fn=re.sub(r'\.mp3$','',fn,flags=re.I)
    return u.rsplit('/',1)[0]+'/'+re.sub(r'-\d+$','',fn)
def tstem(t):
    return re.sub(r'\s*[-\u2013\u2014]\s*חלק\s+\S+\s*$','',t).strip()
byid={r['id']:r for r in rows}
heads=[r for r in rows if r['presenter']]
for r in rows: r['head_id']=r['id'] if r['presenter'] else ''
order=sorted(byid)
idx={i:k for k,i in enumerate(order)}
for h in heads:
    n=int(h['parts'] or 1)
    if n<=1: continue
    st=stem(h['url']); ts=tstem(h['title'])
    k=idx[h['id']]; got=0
    for j in order[k+1:k+1+n*4]:
        r=byid[j]
        if r['presenter'] or not r['mime'].startswith('audio'): continue
        if stem(r['url'])==st or tstem(r['title'])==ts:
            for f in ['presenter','lang','litwork','topic','subject','courtesy','pdf']: r[f]=h[f]
            r['head_id']=h['id']; got+=1
            if got>=n-1: break
json.dump(rows,open(base+'data/catalog/media.json','w'),ensure_ascii=False,indent=0)
with open(base+'data/catalog/media.csv','w',newline='',encoding='utf-8-sig') as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0].keys()));w.writeheader();w.writerows(rows)
print('rows',len(rows))

# shiurim (grouped) catalog from the site's own query API
sh=[]
for pid,rec in json.load(open(ef)).items():
    for iid,it in rec['items'].items():
        sh.append(dict(shiur_id=int(iid),display_title=it.get('display_title'),presenter=names(it.get('oz_presenter')),lang=names(it.get('oz_lang')),
            subject=names(it.get('oz_subject')),litwork=names(it.get('oz_litwork')),topic=names(it.get('oz_topic')),parts=it.get('parts',1),
            first_part_length=it.get('length'),courtesy=(it.get('courtesy') or {}).get('courtesy','') if isinstance(it.get('courtesy'),dict) else '',
            courtesy_url=(it.get('courtesy') or {}).get('url','') if isinstance(it.get('courtesy'),dict) else '',
            pdf=it.get('attachment',''),first_part_url=norm_src(it.get('src'))))
sh.sort(key=lambda x:x['shiur_id'])
json.dump(sh,open(base+'data/catalog/shiurim.json','w'),ensure_ascii=False,indent=0)
with open(base+'data/catalog/shiurim.csv','w',newline='',encoding='utf-8-sig') as f:
    w=csv.DictWriter(f,fieldnames=list(sh[0].keys()));w.writeheader();w.writerows(sh)
print('shiurim',len(sh))
