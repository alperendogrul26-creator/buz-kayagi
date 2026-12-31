# Yazıdan (ve istenirse örnek resimden) resim: FLUX.2-klein-4B (Apache 2.0), işlemcide. resim.py <istekler.json> <klasor> [boy]
import sys, os, json, time, torch
from PIL import Image
K = os.path.expanduser('~/w/tr/m/klein'); torch.set_grad_enabled(False); torch.set_num_threads(4)
from diffusers import Flux2KleinPipeline
I = json.load(open(sys.argv[1])); O = sys.argv[2]; os.makedirs(O, exist_ok=True); S = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
I = [i for i in I if not os.path.exists(f"{O}/{i['ad']}.png")]
if not I: sys.exit()
t0 = time.time()
p = Flux2KleinPipeline.from_pretrained(K, transformer=None, vae=None, torch_dtype=torch.bfloat16)
E = [p.encode_prompt(i['yazi'], device='cpu')[0].clone() for i in I]; del p
import gc; gc.collect(); print(f'yazılar {time.time()-t0:.0f} sn', flush=True)
p = Flux2KleinPipeline.from_pretrained(K, text_encoder=None, tokenizer=None, torch_dtype=torch.bfloat16); p.set_progress_bar_config(disable=True)
for i, e in zip(I, E):
    t1 = time.time(); im = [Image.open(q).convert('RGB') for q in i.get('ornek', [])] or None
    r = p(image=im, prompt_embeds=e, height=i.get('h', S), width=i.get('w', S), num_inference_steps=i.get('adim', 4), guidance_scale=1.0, generator=torch.Generator().manual_seed(i.get('tohum', 1))).images[0]
    r.save(f"{O}/{i['ad']}.png"); print(i['ad'], f'{time.time()-t1:.0f} sn', flush=True)
