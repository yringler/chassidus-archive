import json,glob,html,re,collections,urllib.parse,os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from shards import write_shards,write_small_json
base=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')+'/'
# Inputs are gitignored captures (see raw/README.md for how to recapture them):
#   raw/rest-media/p*.json, raw/ajax/enum_oz_presenter.json         (2026-12-09 survey)
#   work/raw/ajax/parts.json        O1  scripts/pw_parts.js          (optional: falls back to the heuristic)
#   work/raw/http_head.jsonl        O4  scripts/http_head.py         (optional: columns stay empty)
#   work/raw/hidden_media.jsonl     O3  scripts/hidden_media.py      (optional: no hidden_media/)
#   work/raw/ajax/term_counts.json  O2  scripts/pw_term_counts.js    (optional: no term_counts/)
def load(f):
    with open(f,encoding='utf-8') as fh: return json.load(fh)
def load_jsonl(f):
    out={}
    if os.path.exists(f):
        with open(f,encoding='utf-8') as fh:
            for line in fh:
                try: r=json.loads(line)
                except ValueError: continue
                out[r['k']]=r
    return out
pages=sorted(glob.glob(base+'raw/rest-media/p*.json'),key=lambda s:int(re.findall(r'p(\d+)',s)[-1]))
if not pages: sys.exit('no raw/rest-media/p*.json: run scripts/walk_media.sh first (see raw/README.md)')
media=[]
page_of={}
for f in pages:
    pg=load(f)
    for x in pg: page_of.setdefault(x['id'],int(re.findall(r'p(\d+)',f)[-1]))
    media+=pg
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
# The language walk (scripts/pw_enum.js oz_lang) finds 15 more classes: those with no oz_presenter term
lf=base+'raw/ajax/enum_oz_lang.json'
if os.path.exists(lf):
    for pid,rec in load(lf).items():
        for iid,it in rec['items'].items():
            E.setdefault(int(iid),it)
# O1: the site's own parts list per multi-part class, in the site's display order
P={}
pf=base+'work/raw/ajax/parts.json'
if os.path.exists(pf):
    for sid,rec in load(pf).items():
        if rec.get('done') and rec.get('order'): P[int(sid)]=[int(x) for x in rec['order']]  # an empty answer falls back to the heuristic
part_of={}
for sid,ids in P.items():
    for n,i in enumerate(ids,2): part_of.setdefault(i,(sid,n))
HEAD=load_jsonl(base+'work/raw/http_head.jsonl')
def names(d):
    return ' | '.join(list(v.values())[0] for v in (d or {}).values()) if isinstance(d,dict) else ''
def ids_of(d):
    return sorted(int(k) for k in d) if isinstance(d,dict) and d else []
def norm_src(s):
    s=s or ''
    if s.startswith('//'): s='https:'+s
    elif not s.startswith('http'): s='https://'+s
    s=s.replace('http://','https://',1)
    return urllib.parse.unquote(s)
PSRC={}
if os.path.exists(pf):
    for sid,rec in load(pf).items():
        for k,v in (rec.get('items') or {}).items():
            if isinstance(v,dict) and v.get('src'): PSRC[int(k)]=norm_src(v['src'])
HEX32=re.compile(r'^[0-9a-f]{32}$')
def http_cols(i):
    r=HEAD.get(i)
    c=dict(size_http='',etag='',md5='',last_modified='',length_s_probe='',duration_method='')
    if not r: return c
    b=r.get('body') or {}
    size=None
    cr=b.get('content-range') or ''
    if r['status']==206 and '/' in cr and cr.rsplit('/',1)[1].isdigit(): size=int(cr.rsplit('/',1)[1])
    elif r['status']==200 and (b.get('content-length') or '').isdigit(): size=int(b['content-length'])
    et=(b.get('etag') or '').strip('"')
    c.update(size_http=size if size is not None else '',etag=et,md5=et if HEX32.match(et) else '',last_modified=b.get('last-modified') or '')
    pr=r.get('probe')
    if pr:
        c['length_s_probe']=pr['length_s'] if pr.get('length_s') is not None else ''
        c['duration_method']=pr.get('duration_method') or ''
    return c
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
        host=host,url=src,parent_post=x.get('post') or '',author=x.get('author'),
        part_no='',head_method='none',**http_cols(x['id']),head_id=''))
# link parts to their class: O1 parts list first, then single-part heads, then the old heuristic
def stem(u):
    fn=u.rsplit('/',1)[-1]
    fn=re.sub(r'\.mp3$','',fn,flags=re.I)
    return u.rsplit('/',1)[0]+'/'+re.sub(r'-\d+$','',fn)
def tstem(t):
    return re.sub(r'\s*[-–—]\s*חלק\s+\S+\s*$','',t).strip()
byid={r['id']:r for r in rows}
heads=[r for r in rows if r['id'] in E]
META=['presenter','lang','litwork','topic','subject','courtesy','pdf']
for h in heads:
    h['head_id']=h['id'];h['part_no']=1
    n=int(h['parts'] or 1)
    h['head_method']='single' if n<=1 else ('parts_api' if h['id'] in P else 'heuristic')
for i,(sid,n) in part_of.items():
    r=byid.get(i)
    if r is None or i in E or sid not in byid: continue
    h=byid[sid]
    for f in META: r[f]=h[f]
    r['head_id']=sid;r['part_no']=n;r['head_method']='parts_api'
order=sorted(byid)
idx={i:k for k,i in enumerate(order)}
for h in heads:
    n=int(h['parts'] or 1)
    if n<=1 or h['id'] in P: continue
    st=stem(h['url']); ts=tstem(h['title'])
    k=idx[h['id']]; got=0
    for j in order[k+1:k+1+n*4]:
        r=byid[j]
        if r['id'] in E or r['head_id']!='' or not r['mime'].startswith('audio'): continue
        if stem(r['url'])==st or tstem(r['title'])==ts:
            for f in META: r[f]=h[f]
            r['head_id']=h['id']; r['head_method']='heuristic'; got+=1
            if got>=n-1: break
rows.sort(key=lambda r:r['id'])
cat=base+'data/catalog/'
m=write_shards(cat+'media',rows,'id')
print('media',m['rows'],'rows',len(m['shards']),'shards')

# media_id3/: the ID3 tags WordPress copied into media_details (third-party text, as found; some
# comments are mis-encoded). A sibling of media/ because the extra columns would push media/ shards
# past the 256 KB cap. Only rows with at least one non-empty tag.
ID3=['artist','album','title','composer','comment','publisher','encoded_by','copyright_message','url_artist']
def id3_val(md,k):
    v=md.get(k) if isinstance(md,dict) else None
    return v.strip()[:300] if isinstance(v,str) else ''
id3=[]
for x in M:
    md=x.get('media_details') or {}
    r=dict(id=x['id'],**{'id3_'+k:id3_val(md,k) for k in ID3})
    if any(r['id3_'+k] for k in ID3): id3.append(r)
id3.sort(key=lambda r:r['id'])
m=write_shards(cat+'media_id3',id3,'id')
print('media_id3',m['rows'],'rows',len(m['shards']),'shards')

# hidden attachments (O3): ids the REST listing drops (401 on /wp-json/wp/v2/media/{id})
HID=load_jsonl(base+'work/raw/hidden_media.jsonl')
hidden=[]
for k,r in HID.items():
    if not k.startswith('rest:') or r['status'] not in (200,401): continue  # 200: public now, but missing from the listing
    i=int(k[5:]); sid,n=part_of.get(i,(None,None))
    if i in P: sid,n=i,1
    loc=((HID.get(f'att:{i}') or {}).get('body') or {}).get('location')
    hidden.append(dict(id=i,rest_status=r['status'],shiur_id=sid if sid is not None else '',part_no=n if n is not None else '',
        url=PSRC.get(i) or (norm_src(loc) if loc else ''),url_source='parts_api' if i in PSRC else ('attachment_redirect' if loc else ''),page=r.get('page','')))
hidden.sort(key=lambda r:r['id'])
if hidden:
    m=write_shards(cat+'hidden_media',hidden,'id')
    print('hidden_media',m['rows'],'rows',len(m['shards']),'shards')

# shiurim (grouped) catalog from the site's own query API
sh=[]
for i,it in E.items():
        hm=byid.get(i,{})
        pids=[i]+P.get(i,[]) if i in P else ([i] if int(it.get('parts') or 1)<=1 else [i]+sorted(r['id'] for r in rows if r['head_id']==i and r['id']!=i))
        sh.append(dict(shiur_id=i,display_title=it.get('display_title'),presenter=names(it.get('oz_presenter')),lang=names(it.get('oz_lang')),
            subject=names(it.get('oz_subject')),litwork=names(it.get('oz_litwork')),topic=names(it.get('oz_topic')),parts=it.get('parts',1),
            first_part_length=it.get('length'),courtesy=(it.get('courtesy') or {}).get('courtesy','') if isinstance(it.get('courtesy'),dict) else '',
            courtesy_url=(it.get('courtesy') or {}).get('url','') if isinstance(it.get('courtesy'),dict) else '',
            pdf=it.get('attachment',''),first_part_url=norm_src(it.get('src')),
            presenter_ids=ids_of(it.get('oz_presenter')),lang_ids=ids_of(it.get('oz_lang')),subject_ids=ids_of(it.get('oz_subject')),
            litwork_ids=ids_of(it.get('oz_litwork')),topic_ids=ids_of(it.get('oz_topic')),
            date=hm.get('date',''),modified=hm.get('modified',''),
            parts_source='parts_api' if i in P else ('single' if int(it.get('parts') or 1)<=1 else 'heuristic'),
            part_ids=pids))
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

# taxonomy/term_counts/ (O2): the site's results_count per term vs the classes in this catalog
tcf=base+'work/raw/ajax/term_counts.json'
if os.path.exists(tcf):
    TC=load(tcf)
    cc=collections.Counter()
    for x in sh:
        for col in ('presenter_ids','lang_ids','subject_ids','litwork_ids','topic_ids'):
            for t in x[col]: cc[t]+=1
    tr=[dict(id=v['id'],tax=v['tax'],name=v['name'],results_count=v['results_count'],catalog_count=cc.get(v['id'],0)) for v in TC.values()]
    tr.sort(key=lambda r:r['id'])
    m=write_shards(base+'data/taxonomy/term_counts',tr,'id')
    print('term_counts',m['rows'],'rows',len(m['shards']),'shards')
