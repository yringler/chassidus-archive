import json,glob,html,re,collections,urllib.parse,os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from shards import write_shards,write_small_json
base=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')+'/'
# Inputs are the gitignored captures in raw/ (see raw/README.md for how to recapture them).
def load(f):
    with open(f,encoding='utf-8') as fh: return json.load(fh)
pages=sorted(glob.glob(base+'raw/rest-media/p*.json'),key=lambda s:int(re.findall(r'p(\d+)',s)[-1]))
if not pages: sys.exit('no raw/rest-media/p*.json: run scripts/walk_media.sh first (see raw/README.md)')
media=[]
for f in pages:
    media+=load(f)
seen=set();M=[]
for x in media:
    if x['id'] in seen: continue
    seen.add(x['id']);M.append(x)
# enumeration (shiur metadata keyed by attachment id)
E={}
ef=base+'raw/ajax/enum_oz_presenter.json'
if not os.path.exists(ef): sys.exit('no raw/ajax/enum_oz_presenter.json: run scripts/pw_enum.js first (see raw/README.md)')
enum=load(ef)
for pid,rec in enum.items():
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
rows.sort(key=lambda r:r['id'])
cat=base+'data/catalog/'
m=write_shards(cat+'media',rows,'id')
print('media',m['rows'],'rows',len(m['shards']),'shards')

# shiurim (grouped) catalog from the site's own query API
sh=[]
for pid,rec in enum.items():
    for iid,it in rec['items'].items():
        sh.append(dict(shiur_id=int(iid),display_title=it.get('display_title'),presenter=names(it.get('oz_presenter')),lang=names(it.get('oz_lang')),
            subject=names(it.get('oz_subject')),litwork=names(it.get('oz_litwork')),topic=names(it.get('oz_topic')),parts=it.get('parts',1),
            first_part_length=it.get('length'),courtesy=(it.get('courtesy') or {}).get('courtesy','') if isinstance(it.get('courtesy'),dict) else '',
            courtesy_url=(it.get('courtesy') or {}).get('url','') if isinstance(it.get('courtesy'),dict) else '',
            pdf=it.get('attachment',''),first_part_url=norm_src(it.get('src'))))
sh.sort(key=lambda x:x['shiur_id'])
m=write_shards(cat+'shiurim',sh,'shiur_id')
print('shiurim',m['rows'],'rows',len(m['shards']),'shards')

# shiurim/by_presenter.json: {presenter: {count, shiur_ids}}, most classes first
bp=collections.defaultdict(list)
for x in sh: bp[x['presenter']].append(x['shiur_id'])
write_small_json(cat+'shiurim/by_presenter.json',{p:{'count':len(ids),'shiur_ids':ids} for p,ids in sorted(bp.items(),key=lambda kv:(-len(kv[1]),kv[0]))})

# by_presenter.csv: per-speaker totals over audio/video files (presenter '' -> '(unassigned)'), most files first
g=collections.Counter(x['presenter'] for x in sh)
a=collections.Counter();secs=collections.Counter();byt=collections.Counter()
for x in rows:
    if not (x['mime'].startswith('audio') or x['mime'].startswith('video')): continue
    p=x['presenter'] or '(unassigned)';a[p]+=1
    if x['length_s']!='': secs[p]+=x['length_s']
    if x['filesize']!='': byt[p]+=x['filesize']
with open(cat+'by_presenter.csv','w',encoding='utf-8-sig',newline='\n') as f:
    f.write('presenter,shiurim_groups,audio_files,hours_known,GB_known\n')
    for p,n in a.most_common():
        f.write(f'"{p}",{g[p]},{n},{secs[p]/3600:.1f},{byt[p]/1e9:.2f}\n')
