# Duraklat: arkasına yaslanmış, eller başın arkasında kenetli, dirsekler yanlara açık
import numpy as np
rs=np.random.default_rng(5)
def Rx(a): c,s=np.cos(a),np.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def Ry(a): c,s=np.cos(a),np.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def Rz(a): c,s=np.cos(a),np.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1]])
PIV=np.array([0,0.48,0.58])
lean,pitch=0.18,0.2
T=Rx(lean)
head=T@np.array([0,0.68,0])+PIV   # baş merkezi (yarıçap ~0.13)
back=T@np.array([0,0.70,0.135])+PIV # kafanın arkası (topuz hizası)
def fk(sx,sy,sz,e):
    sh=T@np.array([0.205,0.46,0])+PIV
    R=T@Rx(sx)@Ry(sy)@Rz(sz)
    el=sh+R@np.array([0,-0.27,0]); R2=R@Rx(e)
    hand=el+R2@np.array([0,-0.25,0])
    fore=[el+R2@np.array([0,-0.25*k/10,0]) for k in range(11)]
    return sh,el,hand,fore
tgt=back+np.array([0.045,0,0.01])
best=None
for _ in range(800000):
    sx,sy,sz,e=rs.uniform(1.5,3.6),rs.uniform(-1.6,1.6),rs.uniform(-1.2,1.6),rs.uniform(0.6,2.9)
    sh,el,h,fore=fk(sx,sy,sz,e)
    pen=sum(max(0,0.15-np.linalg.norm(p-head)) for p in fore[:8])*6
    wide=max(0,0.3-el[0])        # dirsek yana açık
    cost=np.linalg.norm(h-tgt)*2+pen+wide+0.3*max(0,el[2]-head[2]-0.05)
    if best and cost>=best[0]: continue
    best=(round(cost,4),round(sx,3),round(sy,3),round(sz,3),round(e,3),el.round(3),h.round(3),tgt.round(3))
print(best)
