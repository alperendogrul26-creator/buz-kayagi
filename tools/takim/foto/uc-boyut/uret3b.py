# Resimden 3B model: TRELLIS-image-large (MIT, microsoft) ekran kartı olmadan, işlemcide.
# uret3b.py <resim.png> <cikti.glb> [tohum] [adim]   resim: beyaz zemin ya da saydam
import sys, os, types, json, time, importlib
K = os.path.expanduser('~/w/tr'); sys.path[:0] = [K+'/sahte', K+'/TRELLIS']
os.environ.update(ATTN_BACKEND='sdpa'); os.environ['SPARSE_ATTN_BACKEND'] = 'flash_attn'
import torch, numpy as np, torch.nn.functional as F
from PIL import Image
for ad, yol in (('trellis','trellis'),):
    m = types.ModuleType(ad); m.__path__ = [K+'/TRELLIS/'+yol]; sys.modules[ad] = m
r = types.ModuleType('trellis.representations'); r.__path__ = []
class Bos: pass
r.MeshExtractResult = r.Gaussian = r.Strivec = r.Octree = Bos
rm = types.ModuleType('trellis.representations.mesh')
class S2M:
    def __init__(s, res=64, use_color=True, device='cpu'): s.res = res; s.feats_channels = 8+24+21+48
rm.SparseFeatures2Mesh = S2M; rm.MeshExtractResult = Bos; sys.modules['trellis.representations'] = r; sys.modules['trellis.representations.mesh'] = rm
from trellis.modules import sparse as sp
torch.set_grad_enabled(False); torch.set_num_threads(4); M = K+'/m'
def yukle(ad, tip):
    from safetensors.torch import load_file
    c = json.load(open(f'{M}/t/{ad}.json')); a = c['args']; a['use_fp16'] = False
    mod = importlib.import_module('trellis.models'); 
    with torch.device('meta'): pass
    m = getattr(mod, c['name'])(**a); sd = load_file(f'{M}/t/{ad}.safetensors')
    m.load_state_dict({k: v.float() for k, v in sd.items()}); m.eval()
    if tip is not None:
        from trellis.modules.utils import FP16_MODULES
        def cev(l):
            if isinstance(l, FP16_MODULES):
                for p in l.parameters(): p.data = p.data.to(tip)
        for ad2 in ('blocks','input_blocks','out_blocks','upsample'):
            if hasattr(m, ad2): getattr(m, ad2).apply(cev)
        m.dtype = tip
    return m
def hazirla(yol):
    im = Image.open(yol)
    if im.mode != 'RGBA' or np.asarray(im)[...,3].min() > 250:
        from scipy import ndimage as nd
        a = np.asarray(im.convert('RGB')).astype(np.float32); acik = a.min(2) > 243; e, n = nd.label(acik)
        kenar = np.unique(np.concatenate([e[0], e[-1], e[:,0], e[:,-1]])); dis = np.isin(e, kenar[kenar > 0])
        # içerideki büyük beyaz delikler (kayış halkası gibi) de zemindir
        say = np.bincount(e.ravel()); dis |= np.isin(e, np.nonzero(say > a.shape[0]*a.shape[1]*.002)[0][1:]) & (a.min(2) > 251)
        al = nd.gaussian_filter((~nd.binary_dilation(dis, iterations=1)).astype(np.float32), .7)
        im = Image.fromarray(np.dstack([a, al*255]).astype(np.uint8), 'RGBA')
    o = np.asarray(im); y, x = np.nonzero(o[...,3] > 204); b = x.min(), y.min(), x.max(), y.max()
    s = int(max(b[2]-b[0], b[3]-b[1])*1.2)//2; cx, cy = (b[0]+b[2])//2, (b[1]+b[3])//2
    im = im.crop((cx-s, cy-s, cx+s, cy+s)).resize((518,518), Image.LANCZOS); o = np.asarray(im).astype(np.float32)/255
    return o[...,:3]*o[...,3:]
def ornekle(model, x, kos, bos, adim, cfg, seyrek=False):
    t = np.linspace(1, 0, adim+1); t = 3*t/(1+2*t)
    for i in range(adim):
        t0 = time.time(); T = torch.tensor([1000*t[i]], dtype=torch.float32); v = model(x, T, kos)
        if t[i] >= .5: u = model(x, T, bos); v = v*(1+cfg) - u*cfg
        x = x - v*float(t[i]-t[i+1])
        if i in (0, adim//2, adim-1): print(f'  adım {i+1}/{adim} {time.time()-t0:.1f} sn', flush=True)
    return x
def main():
    res, cik = sys.argv[1], sys.argv[2]; toh = int(sys.argv[3]) if len(sys.argv) > 3 else 1; adim = int(sys.argv[4]) if len(sys.argv) > 4 else 12
    t0 = time.time(); g = hazirla(res); Image.fromarray((g*255).astype(np.uint8)).save(cik+'.girdi.png')
    from transformers import Dinov2WithRegistersModel
    d = Dinov2WithRegistersModel.from_pretrained(M+'/dino', dtype=torch.float32).eval()
    x = torch.from_numpy(g).permute(2,0,1)[None].float(); x = (x-torch.tensor([.485,.456,.406])[None,:,None,None])/torch.tensor([.229,.224,.225])[None,:,None,None]
    h = d(x, output_hidden_states=True).hidden_states[-1]; kos = F.layer_norm(h, h.shape[-1:]); bos = torch.zeros_like(kos); del d
    print('resim', kos.shape, f'{time.time()-t0:.0f} sn', flush=True)
    b16 = torch.bfloat16; torch.manual_seed(toh)
    m = yukle('ss_flow_img_dit_L_16l8_fp16', b16); z = ornekle(m, torch.randn(1,8,16,16,16), kos, bos, adim, 7.5); del m
    m = yukle('ss_dec_conv3d_16l8_fp16', None); c = torch.argwhere(m(z) > 0)[:, [0,2,3,4]].int(); del m
    print('dolu göz', len(c), f'{time.time()-t0:.0f} sn', flush=True)
    m = yukle('slat_flow_img_dit_L_64l8p2_fp16', b16); s = ornekle(m, sp.SparseTensor(feats=torch.randn(len(c),8), coords=c), kos, bos, adim, 3.0, True); del m
    n = json.load(open(M+'/t/pipeline.json'))['args']['slat_normalization']; s = s*torch.tensor(n['std'])[None] + torch.tensor(n['mean'])[None]
    np.savez(cik+'.npz', c=s.coords.numpy(), f=s.feats.numpy()); coz(s, cik); print(f'bitti {time.time()-t0:.0f} sn')
def coz(s, cik):
    gs = gausslar(s); m = yukle('slat_dec_mesh_swin8_B_64l8m256c_fp16', None); m.to_representation = lambda q: q; q = m(s); del m
    print('yüzey verisi', q.feats.shape, flush=True)
    orgu(q.coords[:,1:].numpy(), q.feats.float().numpy(), cik, gs)
def gausslar(s):
    import importlib as il
    c = json.load(open(M+'/t/gs.json')); a = c['args']; a['use_fp16'] = False; rc = a['representation_config']
    from trellis.models.structured_latent_vae.base import SparseTransformerBase
    from trellis.modules.sparse import SparseLinear
    from safetensors.torch import load_file
    m = SparseTransformerBase(in_channels=8, model_channels=768, num_blocks=12, num_heads=12, mlp_ratio=4, attn_mode='swin', window_size=8, pe_mode='ape', use_fp16=False)
    m.out_layer = SparseLinear(768, 14*32); sd = {k: v.float() for k, v in load_file(M+'/t/gs.safetensors').items()}; ek = {k: sd.pop(k) for k in list(sd) if not (k.startswith(('blocks','input_layer','out_layer','pos')))}
    print('gauss artan', list(ek)); m.load_state_dict(sd, strict=False); h = m(s); h = h.replace(F.layer_norm(h.feats, h.feats.shape[-1:])); h = m.out_layer(h).feats
    off, col, op = h[:, :96].reshape(-1,32,3), h[:, 96:192].reshape(-1,32,3), h[:, -32:].reshape(-1,32)
    p = ek['offset_perturbation'] if 'offset_perturbation' in ek else torch.zeros(32,3)
    x = (s.coords[:,1:].float()+.5)/64; o = torch.tanh(off*rc['lr']['_xyz'] + p[None])/64*.5*rc['voxel_size']; x = (x[:,None]+o).reshape(-1,3)-.5
    ob = np.log(.1/.9); return x.numpy()[:, [0,2,1]]*np.array([-1,1,1]), (col.reshape(-1,3)*.28209479177387814+.5).clamp(0,1).numpy(), torch.sigmoid(op.reshape(-1)+ob).numpy()
def orgu(c, f, cik, gs=None, R=256):
    import trimesh; from skimage.measure import marching_cubes; from scipy.ndimage import map_coordinates
    kose = np.array([[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]]); N = R+1
    v = (c[:,None]+kose[None]).reshape(-1,3); kod = (v[:,0]*N+v[:,1])*N+v[:,2]; say = np.bincount(kod, minlength=N**3); dol = say > 0
    def ser(d, bas=0.):
        o = np.full(N**3, bas, np.float32); t = np.bincount(kod, d.reshape(-1), minlength=N**3); o[dol] = t[dol]/say[dol]; return o.reshape(N,N,N)
    sdf = ser(f[:,:8]-1/R, 1.); V, T, _, _ = marching_cubes(sdf, 0.); P = V/R-.5
    for k in range(3): P[:,k] += map_coordinates(np.tanh(ser(f[:,8:32].reshape(-1,8,3)[...,k])), V.T, order=1)/(2*R)
    ren = f[:,53:101].reshape(-1,8,6); C = np.stack([map_coordinates(ser(ren[...,k]), V.T, order=1) for k in range(3)], 1)
    C = 1/(1+np.exp(-C)) if C.min() < -.2 else C
    P = np.stack([-P[:,0], P[:,2], P[:,1]], 1)   # y yukarı, ön +z
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e = np.vstack([T[:,:2], T[:,1:]]); n, l = connected_components(coo_matrix((np.ones(len(e)), (e[:,0], e[:,1])), shape=(len(P),)*2), directed=False)
    say2 = np.bincount(l[T[:,0]], minlength=n); T = T[say2[l[T[:,0]]] > 1500]; print('parça', n, 'kalan', (say2 > 1500).sum())
    k = np.unique(T); yeni = np.zeros(len(P), int); yeni[k] = np.arange(len(k)); P, C, T = P[k], C[k], yeni[T]
    if gs is not None:
        from scipy.spatial import cKDTree
        gp, gc, go = gs; d, j = cKDTree(gp).query(P, k=12, workers=4); w = go[j]*np.exp(-(d/.0035)**2)+1e-9; C = (gc[j]*w[...,None]).sum(1)/w.sum(1)[:,None]
    m = trimesh.Trimesh(P, T, vertex_colors=(np.clip(C,0,1)*255).astype(np.uint8), process=False)
    if m.volume < 0: m.invert()
    m.export(cik); print('örgü', len(P), len(T), 'renk', C.min(0), C.max(0))
if __name__ == '__main__':
    if sys.argv[1] == 'coz': z = np.load(sys.argv[2]+'.npz'); coz(sp.SparseTensor(feats=torch.from_numpy(z['f']), coords=torch.from_numpy(z['c'])), sys.argv[2])
    else: main()
