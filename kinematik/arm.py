# Kolun dünya koordinatları: omuz -> dirsek -> el; masa üstü y=0.79, ön kenar z=0.275
from math import sin, cos
def chk(name, lean, sx, e):
    sy, sz = 0.48 + 0.46*cos(lean), 0.58 + 0.46*sin(lean)
    a1 = lean + sx; ey, ez = sy - 0.27*cos(a1), sz - 0.27*sin(a1)
    a2 = a1 + e; hy, hz = ey - 0.26*cos(a2), ez - 0.26*sin(a2)
    # ön kolun en alçak noktası (masa bölgesinde, z < 0.275)
    low = min(ey + (hy-ey)*k/20 for k in range(21) if ez + (hz-ez)*k/20 < 0.275) if min(ez,hz) < 0.275 else None
    print(f"{name:14} dirsek y={ey:.3f} z={ez:.3f} | el y={hy:.3f} z={hz:.3f} | masa üstünde en alçak={low and round(low,3)}")
for e in (0.41, 0.45, 0.49): chk(f"yazma re={e}", -0.15, 1.34, e)
chk("sayfa çevirme", -0.15, 1.44, 0.18)
chk("hazır", -0.05, 1.22, 0.45)
chk("mola kupa", 0.05, 0.85, 1.4)
chk("mola yudum", 0.05, 0.60, 2.41)
chk("mola sol el", 0.05, 0.3, 0.9)
