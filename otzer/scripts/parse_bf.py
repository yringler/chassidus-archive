import re,json,sys
def parse(path):
    h=open(path,encoding='utf-8').read()
    i=h.find('var browseFilter = ')
    if i<0: return None
    s=h[i+len('var browseFilter = '):]
    obj,end=json.JSONDecoder().raw_decode(s)
    return obj
if __name__=='__main__':
    o=parse(sys.argv[1])
    print({k:(v if not isinstance(v,(dict,list)) else len(v)) for k,v in o.items()})
    k=next(iter(o['data']));print(json.dumps(o['data'][k],ensure_ascii=False,indent=1))
