#!/usr/bin/env python3
"""El logotipo de ZOCO, preparado para usarlo: a partir del original (docs/marca/logotipo-original.png, con fondo blanco) saca
las versiones que usa el panel, sin fondo y a varios tamaños. Se pasa otra vez solo si cambia el original:

    python3 scripts/logotipo.py

Qué hace:
  · Quita el fondo blanco de verdad: el borde de cada forma conserva su suavizado, pero con el color de la forma (no mezclado con
    blanco), para que sobre un fondo oscuro no quede un cerco claro.
  · Saca el logotipo entero para fondos claros y, con las letras en blanco, para fondos oscuros (el menú lateral).
  · Saca el símbolo solo (la bolsa) para los iconos: el de la pestaña del navegador, el del móvil y los de «instalar como aplicación».
"""
import pathlib
import numpy as np
from PIL import Image
from scipy import ndimage

RAIZ = pathlib.Path(__file__).resolve().parent.parent
ORIGINAL = RAIZ / "docs/marca/logotipo-original.png"
PUBLICO = RAIZ / "apps/admin/public/marca"
APP = RAIZ / "apps/admin/app"
BLANCO = np.array([255.0, 255.0, 255.0])


def sin_fondo(rgb: np.ndarray) -> np.ndarray:
    """Devuelve la imagen con transparencia (RGBA, de 0 a 255) quitando el fondo blanco."""
    minimo = rgb.min(axis=2)
    fondo = minimo >= 248                                        # blanco, con el ruido que trae
    # Lo de dentro de cada forma: a más de 3 píxeles del fondo. Lo demás es borde (suavizado contra el blanco).
    dentro = ndimage.distance_transform_edt(~fondo) > 3
    # Para cada píxel, el de dentro que tiene más cerca: su color es el color «de verdad» de ese borde.
    _, (iy, ix) = ndimage.distance_transform_edt(~dentro, return_indices=True)
    color = rgb[iy, ix]
    # Cuánto hay de forma en cada píxel del borde: lo lejos que está del blanco, medido sobre la línea blanco → color de la forma.
    hacia = BLANCO - color
    alfa = ((BLANCO - rgb) * hacia).sum(axis=2) / np.maximum((hacia * hacia).sum(axis=2), 1e-6)
    alfa = np.clip(alfa, 0, 1)
    alfa[dentro] = 1
    alfa[fondo] = 0
    salida = np.dstack([np.where(dentro[..., None], rgb, color), alfa * 255])
    return salida


def caja(alfa: np.ndarray, x0: int = 0, x1: int | None = None) -> tuple[int, int, int, int]:
    ys, xs = np.where(alfa[:, x0:x1] > 8)
    return x0 + xs.min(), ys.min(), x0 + xs.max() + 1, ys.max() + 1


def a_imagen(m: np.ndarray) -> Image.Image:
    return Image.fromarray(np.clip(np.round(m), 0, 255).astype(np.uint8), "RGBA")


def reducir(img: Image.Image, alto: int) -> Image.Image:
    """Reduce con el color premultiplicado por su transparencia, para que los bordes no arrastren color de fuera."""
    ancho = round(img.width * alto / img.height)
    m = np.asarray(img).astype(np.float64)
    m[..., :3] *= m[..., 3:4] / 255
    pre = Image.merge("RGBA", [Image.fromarray(m[..., i].astype(np.float32), "F").resize((ancho, alto), Image.LANCZOS).convert("L") for i in range(4)])
    p = np.asarray(pre).astype(np.float64)
    a = np.maximum(p[..., 3:4], 1)
    p[..., :3] = np.clip(p[..., :3] * 255 / a, 0, 255)
    return a_imagen(p)


def en_lienzo(simbolo: Image.Image, lado: int, ocupa: float, fondo: tuple[int, int, int, int]) -> Image.Image:
    """El símbolo centrado en un cuadrado: «ocupa» es la parte del lado que llena su lado mayor."""
    alto = round(lado * ocupa * (simbolo.height / max(simbolo.size)))
    pieza = reducir(simbolo, alto)
    lienzo = Image.new("RGBA", (lado, lado), fondo)
    lienzo.alpha_composite(pieza, ((lado - pieza.width) // 2, (lado - pieza.height) // 2))
    return lienzo


def main() -> None:
    rgb = np.asarray(Image.open(ORIGINAL).convert("RGB")).astype(np.float64)
    limpio = sin_fondo(rgb)
    alfa = limpio[..., 3]
    # El símbolo (la bolsa) y las letras están separados por una franja vacía: se busca.
    columnas = (alfa > 8).sum(axis=0)
    x0, _, x1, _ = caja(alfa)
    vacias = [x for x in range(x0, x1) if columnas[x] == 0]
    corte = vacias[0]                                            # la primera columna vacía: donde acaba la bolsa
    sx0, sy0, sx1, sy1 = caja(alfa, 0, corte)
    tx0, ty0, tx1, ty1 = caja(alfa)
    entero = limpio[ty0:ty1, tx0:tx1]
    simbolo = a_imagen(limpio[sy0:sy1, sx0:sx1])
    # Para fondos oscuros: las letras, en blanco (el símbolo no cambia).
    claro = entero.copy()
    claro[:, corte - tx0:, :3] = 255
    PUBLICO.mkdir(parents=True, exist_ok=True)
    reducir(a_imagen(entero), 132).save(PUBLICO / "zoco.png", optimize=True)                  # se enseña a 30–44 px de alto: 3 veces más
    reducir(a_imagen(claro), 132).save(PUBLICO / "zoco-sobre-oscuro.png", optimize=True)
    reducir(simbolo, 256).save(PUBLICO / "zoco-simbolo.png", optimize=True)
    blanco, nada = (255, 255, 255, 255), (0, 0, 0, 0)
    # La pestaña del navegador: el símbolo casi a sangre, sin fondo.
    en_lienzo(simbolo, 96, 0.96, nada).save(APP / "icon.png", optimize=True)
    en_lienzo(simbolo, 256, 0.96, nada).save(APP / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    # El móvil: el iPhone no admite transparencia y redondea él las esquinas; Android recorta en círculo (por eso el margen grande).
    en_lienzo(simbolo, 180, 0.66, blanco).convert("RGB").save(APP / "apple-icon.png", optimize=True)
    en_lienzo(simbolo, 192, 0.90, nada).save(PUBLICO / "icono-192.png", optimize=True)
    en_lienzo(simbolo, 512, 0.90, nada).save(PUBLICO / "icono-512.png", optimize=True)
    en_lienzo(simbolo, 512, 0.56, blanco).convert("RGB").save(PUBLICO / "icono-recortable-512.png", optimize=True)
    for f in sorted([*PUBLICO.glob("*.png"), APP / "icon.png", APP / "apple-icon.png", APP / "favicon.ico"]):
        print(f"{f.relative_to(RAIZ)}  {Image.open(f).size}  {f.stat().st_size // 1024 or 1} KB")


if __name__ == "__main__":
    main()
