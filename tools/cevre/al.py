import json,urllib.request,sys,os
from concurrent.futures import ThreadPoolExecutor as T
def g(u): return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=60).read()
def bir(a):
    f=json.loads(g('https://api.polyhaven.com/files/'+a)); 
    lod=f['gltf'].get('2k') or f['gltf']['1k']; r=lod['gltf']; d='/tmp/ph/'+a; os.makedirs(d,exist_ok=True)
    L=[(r['url'],a+'.gltf')]+[(v['url'],k) for k,v in r['include'].items()]
    s=0
    for u,k in L:
        p=d+'/'+k; os.makedirs(os.path.dirname(p),exist_ok=True)
        if not os.path.exists(p): open(p,'wb').write(g(u))
        s+=os.path.getsize(p)
    return a,round(s/1e6,1),[k for _,k in L]
for r in T(4).map(bir,sys.argv[1:]): print(r)
