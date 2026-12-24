import json,numpy as np
def oku(f):
    B=open(f,'rb').read(); jl=int.from_bytes(B[12:16],'little'); J=json.loads(B[20:20+jl]); BN=B[28+jl:]; o={}
    def acc(i): A=J['accessors'][i]; v=J['bufferViews'][A['bufferView']]; dt={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[A['componentType']]; k=dict(SCALAR=1,VEC2=2,VEC3=3,VEC4=4)[A['type']]; return np.frombuffer(BN,dt,A['count']*k,v.get('byteOffset',0)+A.get('byteOffset',0)).reshape(A['count'],k)
    for nd in J['nodes']:
        if 'mesh' in nd: p,=J['meshes'][nd['mesh']]['primitives']; a=p['attributes']; P=acc(a['POSITION']).astype(float); o[nd['name']]=(P,acc(a['NORMAL']).astype(float),acc(a['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in a else np.zeros((len(P),2)),acc(p['indices']).reshape(-1,3).astype(int))
    return o
