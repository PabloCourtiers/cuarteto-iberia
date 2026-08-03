# -*- coding: utf-8 -*-
"""Quita el halo blanco del borde de una foto recortada (PNG/WebP con alfa).

Cuando el recorte se hace sobre fondo claro, el borde arrastra pixeles
blanqueados. Contra el papel crema del hero eso se lee como una linea blanca
alrededor de la silueta.

Erosionar el alfa lo arregla pero se come las estructuras finas (cuerdas del
violin, arco, mechones de pelo). Aqui se conserva la geometria y se corrige
solo el COLOR del borde:

  A. Se marca el anillo exterior de RING px.
  B. Donde hay interior limpio suficientemente cerca, se sustituye su color por
     el propagado desde ese interior (correccion exacta).
  C. Donde no lo hay -- estructuras finas, que son todo borde -- se mezcla hacia
     el minimo local DENTRO de la mascara: quita el blanco sin adelgazar nada.

Uso:
    py tools/defringe.py entrada.webp salida.webp

Requiere: pip install pillow numpy
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

RING = 2        # grosor del anillo contaminado
REACH = 4       # radio de propagacion del color limpio
MIN_CORE = 0.25 # densidad minima de interior para fiarse de la propagacion
THIN_MIX = 0.75 # peso del minimo local en las estructuras finas


def _erode(mask, k):
    return np.array(Image.fromarray((mask * 255).astype('uint8'))
                    .filter(ImageFilter.MinFilter(2 * k + 1))) > 127


def _local_min(chan, k):
    return np.array(Image.fromarray(chan.astype('uint8'))
                    .filter(ImageFilter.MinFilter(2 * k + 1))).astype(np.float64)


def _box(x, r):
    """Media en ventana (2r+1)^2, separable via sumas acumuladas."""
    for ax in (0, 1):
        pad = [(r + 1, r) if a == ax else (0, 0) for a in (0, 1)]
        c = np.cumsum(np.pad(x, pad, mode='edge'), axis=ax)
        x = (np.take(c, range(2 * r + 1, c.shape[ax]), axis=ax)
             - np.take(c, range(0, c.shape[ax] - 2 * r - 1), axis=ax)) / (2 * r + 1)
    return x


def defringe(src, dst):
    a = np.array(Image.open(src).convert('RGBA'))
    rgb, alpha = a[..., :3].astype(np.float64), a[..., 3].astype(np.float64)
    mask = alpha > 128
    core = _erode(mask, RING)
    ring = mask & ~core

    w = core.astype(np.float64)
    den = _box(w, REACH)
    num = np.stack([_box(rgb[..., i] * w, REACH) for i in range(3)], -1)
    safe = den > MIN_CORE

    out = rgb.copy()
    propagated = ring & safe
    out[propagated] = (num / np.maximum(den, 1e-6)[..., None])[propagated]

    big = np.where(mask[..., None], rgb, 255.0)
    lmin = np.stack([_local_min(big[..., i], 1) for i in range(3)], -1)
    thin = ring & ~safe
    out[thin] = ((1 - THIN_MIX) * rgb + THIN_MIX * np.minimum(rgb, lmin))[thin]

    Image.fromarray(np.dstack([np.clip(out, 0, 255), alpha]).astype('uint8'), 'RGBA') \
         .save(dst, 'WEBP', quality=92, method=6, exact=True)
    print('%s -> %s | anillo %d | propagado %d | minimo-local %d'
          % (src, dst, ring.sum(), propagated.sum(), thin.sum()))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('uso: py tools/defringe.py entrada.webp salida.webp')
    defringe(sys.argv[1], sys.argv[2])
