# Genera las pantallas de la maqueta: los .dc.html del lienzo y una copia local para medirlas en el navegador.
import importlib, json, pathlib, re, sys

def con_valor(html):
    """Los atributos sueltos (checked, disabled, open) llevan valor: el lienzo necesita todos los atributos entre comillas."""
    patron = r'(<[^>]*?)\s(checked|disabled|open)(?=[\s>])(?!=)'
    while re.search(patron, html):
        html = re.sub(patron, lambda m: f'{m.group(1)} {m.group(2)}="true"', html)
    return html
from comun import pantalla_dc, pantalla_local, CSS_BASE

PLANTILLAS = [m for m in sys.argv[1:]] or ["lujo", "rapido", "catalogo", "moda", "imagen", "belleza", "tecno", "barrio"]
PANTALLAS = ["portada", "coleccion", "producto", "carrito"]
DISPOSITIVOS = {"ordenador": 1440, "movil": 390}
SALIDA = pathlib.Path("salida/project"); LOCAL = pathlib.Path("local")
SALIDA.mkdir(parents=True, exist_ok=True); LOCAL.mkdir(exist_ok=True)
ALTOS = json.loads(pathlib.Path("altos.json").read_text()) if pathlib.Path("altos.json").exists() else {}

for clave in PLANTILLAS:
    m = importlib.import_module(clave)
    for disp, ancho in DISPOSITIVOS.items():
        for local in (False, True):
            enlace = (lambda pant, d=disp, l=local: f"{m.CLAVE}-{pant}-{d}.{'html' if l else 'dc.html'}")
            pantallas = m.construir(enlace)
            for pant in PANTALLAS:
                titulo, cuerpo = pantallas[pant]
                css = CSS_BASE + m.CSS
                if local:
                    (LOCAL / f"{m.CLAVE}-{pant}-{disp}.html").write_text(pantalla_local(titulo, m.FUENTES, css, cuerpo), encoding="utf-8")
                else:
                    (SALIDA / f"{m.CLAVE}-{pant}-{disp}.dc.html").write_text(con_valor(pantalla_dc(titulo, m.FUENTES, css, cuerpo, ancho, ALTOS.get(f"{m.CLAVE}-{pant}-{disp}", 2000) + 60)), encoding="utf-8")
print("hecho:", ", ".join(PLANTILLAS))
