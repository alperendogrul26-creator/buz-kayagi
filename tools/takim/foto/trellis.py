# resimden 3B model (TRELLIS, MIT; topluluk Space'i): python trellis.py <resim> <çıktı.glb> [tohum]
import sys, shutil
from gradio_client import Client, handle_file
c=Client("https://trellis-community-trellis.hf.space/",verbose=False); c.predict(api_name="/start_session")
p=c.predict(image=handle_file(sys.argv[1]),api_name="/preprocess_image"); print('ön işlem',p if isinstance(p,str) else p.get('path'))
r=c.predict(image=handle_file(p if isinstance(p,str) else p['path']),multiimages=[],seed=int(sys.argv[3]) if len(sys.argv)>3 else 1,ss_guidance_strength=7.5,ss_sampling_steps=12,slat_guidance_strength=3.0,slat_sampling_steps=12,multiimage_algo="stochastic",mesh_simplify=0.90,texture_size=2048,api_name="/generate_and_extract_glb")
print(r); shutil.copy(r[2] if isinstance(r[2],str) else r[1],sys.argv[2])
