# Piezas comunes de la maqueta de plantillas: iconos, dibujos de producto, precios y el envoltorio de cada pantalla.
import json

def euros(x):
    """189.5 -> «189,50 €» (con punto de miles)."""
    entero, dec = f"{x:.2f}".split(".")
    entero = f"{int(entero):,}".replace(",", ".")
    return f"{entero},{dec} €"

# ───────── Iconos de trazo (24×24), siempre con su cierre explícito ─────────
_ICONOS = {
    "buscar": '<circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path>',
    "cuenta": '<circle cx="12" cy="8" r="4"></circle><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"></path>',
    "cesta": '<path d="M5 8h14l-1.2 12H6.2z"></path><path d="M9 8V6a3 3 0 0 1 6 0v2"></path>',
    "carro": '<path d="M3 4h2l2.4 11h11l2-8H6.2"></path><circle cx="9" cy="20" r="1.4"></circle><circle cx="17" cy="20" r="1.4"></circle>',
    "menu": '<path d="M4 7h16M4 12h16M4 17h16"></path>',
    "corazon": '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"></path>',
    "camion": '<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"></path><circle cx="7" cy="18" r="1.6"></circle><circle cx="17" cy="18" r="1.6"></circle>',
    "volver": '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"></path>',
    "escudo": '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"></path><path d="M9 12l2 2 4-4"></path>',
    "tarjeta": '<rect x="3" y="6" width="18" height="12" rx="2"></rect><path d="M3 10h18"></path>',
    "mas": '<path d="M12 5v14M5 12h14"></path>',
    "menos": '<path d="M5 12h14"></path>',
    "cerrar": '<path d="M6 6l12 12M18 6L6 18"></path>',
    "flecha": '<path d="M5 12h14M13 6l6 6-6 6"></path>',
    "abajo": '<path d="M6 9l6 6 6-6"></path>',
    "filtro": '<path d="M4 6h16M7 12h10M10 18h4"></path>',
    "rejilla": '<rect x="4" y="4" width="7" height="7"></rect><rect x="13" y="4" width="7" height="7"></rect><rect x="4" y="13" width="7" height="7"></rect><rect x="13" y="13" width="7" height="7"></rect>',
    "reloj": '<circle cx="12" cy="12" r="8"></circle><path d="M12 8v4l3 2"></path>',
    "tienda": '<path d="M4 10h16v10H4zM3 10l2-6h14l2 6"></path><path d="M10 20v-5h4v5"></path>',
    "ayuda": '<circle cx="12" cy="12" r="9"></circle><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"></path>',
    "ok": '<path d="M5 12.5l4.5 4.5L19 7.5"></path>',
    "regalo": '<rect x="3" y="9" width="18" height="11"></rect><path d="M12 9v11M3 13h18M12 9c-2-4-6-4-6-1.5S9 9 12 9zM12 9c2-4 6-4 6-1.5S15 9 12 9z"></path>',
    "hoja": '<path d="M5 19c0-8 5-14 14-14 0 9-6 14-14 14zM5 19l7-7"></path>',
    "papelera": '<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"></path>',
}

def icono(nombre, tam=22, grosor=1.6, etiqueta=None):
    """Icono de trazo. Decorativo salvo que se le dé etiqueta."""
    acc = f'role="img" aria-label="{etiqueta}"' if etiqueta else 'aria-hidden="true"'
    return (f'<svg {acc} width="{tam}" height="{tam}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="{grosor}" '
            f'stroke-linecap="round" stroke-linejoin="round" style="flex: none">{_ICONOS[nombre]}</svg>')

# ───────── Dibujos de producto ─────────
# No son fotos: son dibujos de estudio sencillos para que se vea cómo quedan las fotos en cada plantilla.
def _tono(hexa, f):
    """Aclara (f>0) u oscurece (f<0) un color."""
    r, g, b = (int(hexa[i:i + 2], 16) for i in (1, 3, 5))
    if f >= 0:
        r, g, b = (round(c + (255 - c) * f) for c in (r, g, b))
    else:
        r, g, b = (round(c * (1 + f)) for c in (r, g, b))
    return f"#{r:02x}{g:02x}{b:02x}"

_DIBUJOS = {
    # Marroquinería
    "bolso": lambda c: f'''<path d="M150 210c0-50 20-80 50-80s50 30 50 80" fill="none" stroke="{_tono(c,-.35)}" stroke-width="12" stroke-linecap="round"></path>
<path d="M100 205h200l22 190a12 12 0 0 1-12 13H90a12 12 0 0 1-12-13z" fill="{c}"></path>
<path d="M100 205h200l3 28H97z" fill="{_tono(c,-.18)}"></path>
<rect x="186" y="246" width="28" height="18" rx="3" fill="{_tono(c,.55)}"></rect>
<path d="M92 395l18-150" stroke="{_tono(c,.18)}" stroke-width="6" opacity=".5"></path>''',
    "cartera": lambda c: f'''<rect x="95" y="215" width="210" height="150" rx="14" fill="{c}"></rect>
<path d="M95 255h210" stroke="{_tono(c,-.25)}" stroke-width="3"></path>
<path d="M300 230h12a8 8 0 0 1 8 8v54a8 8 0 0 1-8 8h-12z" fill="{_tono(c,-.2)}"></path>
<circle cx="306" cy="265" r="5" fill="{_tono(c,.6)}"></circle>
<path d="M110 228h120" stroke="{_tono(c,.25)}" stroke-width="4" stroke-dasharray="6 6"></path>''',
    "cinturon": lambda c: f'''<path d="M70 300c0-30 60-50 130-50s130 20 130 50-60 50-130 50-130-20-130-50z" fill="none" stroke="{c}" stroke-width="30"></path>
<rect x="168" y="318" width="64" height="52" rx="6" fill="none" stroke="{_tono(c,.65)}" stroke-width="8"></rect>
<path d="M200 322v44" stroke="{_tono(c,.65)}" stroke-width="6"></path>''',
    "bandolera": lambda c: f'''<path d="M120 250C130 120 270 120 280 250" fill="none" stroke="{_tono(c,-.35)}" stroke-width="8"></path>
<rect x="110" y="240" width="180" height="140" rx="40" fill="{c}"></rect>
<path d="M110 285h180" stroke="{_tono(c,-.2)}" stroke-width="3"></path>
<path d="M110 280c0-25 18-40 40-40h100c22 0 40 15 40 40v20H110z" fill="{_tono(c,-.12)}"></path>
<circle cx="200" cy="300" r="7" fill="{_tono(c,.6)}"></circle>''',
    # Tecnología y hogar
    "cafetera": lambda c: f'''<rect x="120" y="140" width="170" height="250" rx="16" fill="{c}"></rect>
<rect x="120" y="140" width="170" height="70" rx="16" fill="{_tono(c,-.25)}"></rect>
<rect x="150" y="230" width="110" height="20" rx="6" fill="{_tono(c,-.45)}"></rect>
<rect x="190" y="250" width="30" height="40" fill="{_tono(c,-.45)}"></rect>
<path d="M175 320h60v34a14 14 0 0 1-14 14h-32a14 14 0 0 1-14-14z" fill="#f4f1ec"></path>
<path d="M235 330h10a10 10 0 0 1 0 20h-10" fill="none" stroke="#f4f1ec" stroke-width="5"></path>
<circle cx="255" cy="175" r="10" fill="{_tono(c,.5)}"></circle><circle cx="225" cy="175" r="6" fill="{_tono(c,.3)}"></circle>''',
    "auriculares": lambda c: f'''<path d="M110 280c0-70 40-120 90-120s90 50 90 120" fill="none" stroke="{_tono(c,-.3)}" stroke-width="16" stroke-linecap="round"></path>
<rect x="88" y="260" width="52" height="96" rx="22" fill="{c}"></rect>
<rect x="260" y="260" width="52" height="96" rx="22" fill="{c}"></rect>
<rect x="100" y="272" width="12" height="72" rx="6" fill="{_tono(c,.35)}"></rect>''',
    "altavoz": lambda c: f'''<rect x="140" y="150" width="120" height="240" rx="60" fill="{c}"></rect>
<circle cx="200" cy="300" r="36" fill="{_tono(c,-.3)}"></circle><circle cx="200" cy="300" r="14" fill="{_tono(c,-.5)}"></circle>
<circle cx="200" cy="205" r="16" fill="{_tono(c,-.3)}"></circle>
<path d="M160 168h80" stroke="{_tono(c,.35)}" stroke-width="4" stroke-linecap="round"></path>''',
    "hervidor": lambda c: f'''<path d="M140 200h120l18 180H122z" fill="{c}"></path>
<path d="M150 200c0-30 100-30 100 0" fill="{_tono(c,-.2)}"></path>
<path d="M260 230c40 0 40 110 6 120" fill="none" stroke="{_tono(c,-.3)}" stroke-width="14" stroke-linecap="round"></path>
<path d="M140 220l-30-30" stroke="{_tono(c,-.1)}" stroke-width="14" stroke-linecap="round"></path>
<rect x="112" y="380" width="176" height="14" rx="7" fill="{_tono(c,-.45)}"></rect>''',
    "lampara": lambda c: f'''<path d="M140 160h120l35 90H105z" fill="{c}"></path>
<rect x="194" y="250" width="12" height="120" fill="{_tono(c,-.4)}"></rect>
<ellipse cx="200" cy="378" rx="62" ry="12" fill="{_tono(c,-.4)}"></ellipse>
<path d="M115 250h170" stroke="{_tono(c,.5)}" stroke-width="5"></path>''',
    "tostadora": lambda c: f'''<rect x="100" y="220" width="200" height="160" rx="40" fill="{c}"></rect>
<rect x="135" y="200" width="50" height="30" rx="6" fill="#e8c38f"></rect><rect x="215" y="200" width="50" height="30" rx="6" fill="#e8c38f"></rect>
<rect x="130" y="228" width="60" height="10" rx="5" fill="{_tono(c,-.4)}"></rect><rect x="210" y="228" width="60" height="10" rx="5" fill="{_tono(c,-.4)}"></rect>
<rect x="290" y="270" width="16" height="40" rx="5" fill="{_tono(c,-.3)}"></rect>
<path d="M120 250v100" stroke="{_tono(c,.35)}" stroke-width="6" stroke-linecap="round" opacity=".7"></path>''',
    # Ferretería, hogar y jardín
    "taladro": lambda c: f'''<path d="M110 200h150a30 30 0 0 1 30 30v20a30 30 0 0 1-30 30H110z" fill="{c}"></path>
<rect x="290" y="230" width="60" height="20" rx="4" fill="#9aa1a9"></rect>
<path d="M170 280h50l-20 90h-50z" fill="{_tono(c,-.3)}"></path>
<rect x="140" y="360" width="90" height="34" rx="8" fill="#2b2f36"></rect>
<circle cx="140" cy="240" r="14" fill="{_tono(c,.4)}"></circle>''',
    "maceta": lambda c: f'''<path d="M200 270c-10-60-60-80-80-70 30 10 60 40 80 70zM200 270c10-80 60-110 90-100-30 15-70 50-90 100zM200 270c-2-70 10-120 10-120s16 60-10 120z" fill="#4f8a5b"></path>
<path d="M140 270h120l-16 120h-88z" fill="{c}"></path>
<rect x="132" y="262" width="136" height="20" rx="5" fill="{_tono(c,-.2)}"></rect>''',
    "silla": lambda c: f'''<rect x="140" y="150" width="120" height="110" rx="14" fill="{c}"></rect>
<rect x="130" y="255" width="140" height="28" rx="8" fill="{_tono(c,-.15)}"></rect>
<path d="M145 283l-12 110M255 283l12 110M175 283l-4 80M225 283l4 80" stroke="#7a5a3a" stroke-width="9" stroke-linecap="round"></path>''',
    "cazo": lambda c: f'''<path d="M120 250h160v90a30 30 0 0 1-30 30H150a30 30 0 0 1-30-30z" fill="{c}"></path>
<rect x="112" y="240" width="176" height="16" rx="8" fill="{_tono(c,-.25)}"></rect>
<path d="M280 260h70" stroke="#2b2f36" stroke-width="16" stroke-linecap="round"></path>''',
    # Ropa
    "camisa": lambda c: f'''<path d="M160 140l-70 40 22 70 30-12v152h116V238l30 12 22-70-70-40c-8 18-22 28-40 28s-32-10-40-28z" fill="{c}"></path>
<path d="M160 140c8 18 22 28 40 28s32-10 40-28" fill="none" stroke="{_tono(c,-.2)}" stroke-width="4"></path>
<path d="M200 168v220" stroke="{_tono(c,-.12)}" stroke-width="3"></path>
<circle cx="200" cy="200" r="3.5" fill="{_tono(c,-.3)}"></circle><circle cx="200" cy="240" r="3.5" fill="{_tono(c,-.3)}"></circle><circle cx="200" cy="280" r="3.5" fill="{_tono(c,-.3)}"></circle>''',
    "vestido": lambda c: f'''<path d="M170 130h60l6 60c40 70 60 140 70 210H94c10-70 30-140 70-210z" fill="{c}"></path>
<path d="M164 190h72" stroke="{_tono(c,-.2)}" stroke-width="6"></path>
<path d="M175 130v-20M225 130v-20" stroke="{_tono(c,-.25)}" stroke-width="4"></path>''',
    "pantalon": lambda c: f'''<path d="M140 130h120l20 270h-58l-22-190-22 190h-58z" fill="{c}"></path>
<rect x="140" y="130" width="120" height="20" fill="{_tono(c,-.15)}"></rect>
<path d="M200 150v40" stroke="{_tono(c,-.25)}" stroke-width="3"></path>''',
    "chaqueta": lambda c: f'''<path d="M150 130l-60 40-10 220h60l8-150v160h104V240l8 150h60l-10-220-60-40-50 60z" fill="{c}"></path>
<path d="M150 130l50 60 50-60" fill="none" stroke="{_tono(c,-.25)}" stroke-width="5"></path>
<path d="M200 190v210" stroke="{_tono(c,-.2)}" stroke-width="3"></path>''',
    "sombrero": lambda c: f'''<ellipse cx="200" cy="320" rx="140" ry="36" fill="{c}"></ellipse>
<path d="M130 320c0-80 20-120 70-120s70 40 70 120z" fill="{_tono(c,-.08)}"></path>
<path d="M132 295h136" stroke="{_tono(c,-.45)}" stroke-width="12"></path>''',
    # Belleza
    "bote": lambda c: f'''<rect x="160" y="200" width="80" height="195" rx="18" fill="{c}"></rect>
<rect x="178" y="170" width="44" height="34" rx="6" fill="{_tono(c,-.35)}"></rect>
<rect x="194" y="128" width="12" height="44" fill="{_tono(c,-.45)}"></rect>
<path d="M200 130h40v12h-40z" fill="{_tono(c,-.45)}"></path>
<rect x="172" y="250" width="56" height="70" rx="4" fill="{_tono(c,.6)}"></rect>
<path d="M170 215v160" stroke="{_tono(c,.3)}" stroke-width="6" stroke-linecap="round" opacity=".6"></path>''',
    "tarro": lambda c: f'''<rect x="130" y="290" width="140" height="105" rx="22" fill="{c}"></rect>
<rect x="138" y="262" width="124" height="36" rx="10" fill="{_tono(c,-.3)}"></rect>
<rect x="160" y="318" width="80" height="44" rx="4" fill="{_tono(c,.6)}"></rect>
<path d="M142 300v80" stroke="{_tono(c,.3)}" stroke-width="6" stroke-linecap="round" opacity=".6"></path>''',
    "pintalabios": lambda c: f'''<rect x="168" y="270" width="64" height="125" rx="6" fill="#d9c7b8"></rect>
<rect x="176" y="215" width="48" height="60" rx="4" fill="#bfa995"></rect>
<path d="M182 215v-55l36-30v85z" fill="{c}"></path>
<path d="M174 285h52" stroke="#bfa995" stroke-width="4"></path>''',
    "perfume": lambda c: f'''<rect x="135" y="235" width="130" height="160" rx="24" fill="{c}" opacity=".9"></rect>
<rect x="150" y="250" width="100" height="130" rx="16" fill="{_tono(c,.35)}" opacity=".7"></rect>
<rect x="180" y="200" width="40" height="38" rx="5" fill="#c9a66b"></rect>
<rect x="172" y="160" width="56" height="44" rx="10" fill="#2b2b2b"></rect>
<rect x="165" y="300" width="70" height="30" rx="3" fill="#fff" opacity=".8"></rect>''',
    # Tecnología
    "portatil": lambda c: f'''<rect x="95" y="175" width="210" height="140" rx="10" fill="{c}"></rect>
<rect x="107" y="187" width="186" height="116" rx="4" fill="#1b2a4a"></rect>
<path d="M107 260l60-40 50 30 76-50v103H107z" fill="#2b5bff" opacity=".55"></path>
<path d="M70 318h260l-14 28H84z" fill="{_tono(c,-.15)}"></path>
<rect x="175" y="318" width="50" height="8" rx="4" fill="{_tono(c,-.35)}"></rect>''',
    "movil": lambda c: f'''<rect x="150" y="125" width="100" height="270" rx="22" fill="{c}"></rect>
<rect x="158" y="135" width="84" height="250" rx="16" fill="#101a33"></rect>
<circle cx="200" cy="148" r="4" fill="{c}"></circle>
<path d="M158 300c30-40 50-10 84-60v130a16 16 0 0 1-16 16h-52a16 16 0 0 1-16-16z" fill="#2b5bff" opacity=".6"></path>''',
    "reloj": lambda c: f'''<rect x="172" y="120" width="56" height="280" rx="18" fill="{_tono(c,-.2)}"></rect>
<rect x="140" y="200" width="120" height="130" rx="34" fill="{c}"></rect>
<rect x="152" y="212" width="96" height="106" rx="26" fill="#101a33"></rect>
<text x="200" y="272" font-family="sans-serif" font-size="30" font-weight="700" fill="#fff" text-anchor="middle">10:09</text>
<rect x="260" y="245" width="8" height="24" rx="4" fill="{_tono(c,-.3)}"></rect>''',
    # Comercio de barrio
    "taza": lambda c: f'''<path d="M135 245h120v110a40 40 0 0 1-40 40h-40a40 40 0 0 1-40-40z" fill="{c}"></path>
<path d="M255 270c45 0 45 70 0 70" fill="none" stroke="{c}" stroke-width="16"></path>
<path d="M170 225c-10-25 10-30 0-55M205 225c-10-25 10-30 0-55" stroke="{_tono(c,-.2)}" stroke-width="6" fill="none" stroke-linecap="round" opacity=".5"></path>
<ellipse cx="195" cy="245" rx="60" ry="10" fill="{_tono(c,-.3)}"></ellipse>''',
    "pan": lambda c: f'''<path d="M90 330c0-70 60-110 110-110s110 40 110 110c0 30-30 50-110 50S90 360 90 330z" fill="{c}"></path>
<path d="M140 270c15 15 15 35 0 50M190 255c15 18 15 42 0 60M240 262c15 15 15 38 0 55" stroke="{_tono(c,.45)}" stroke-width="9" fill="none" stroke-linecap="round"></path>''',
    "bolsa": lambda c: f'''<path d="M130 210h140l12 185H118z" fill="{c}"></path>
<path d="M130 210l20-30h100l20 30z" fill="{_tono(c,-.15)}"></path>
<path d="M170 240c0 30 60 30 60 0" fill="none" stroke="{_tono(c,-.35)}" stroke-width="6"></path>
<path d="M175 190c10-30 40-30 50 0" fill="none" stroke="#4f8a5b" stroke-width="8" stroke-linecap="round"></path>''',
    "mochila": lambda c: f'''<path d="M170 150c0-25 60-25 60 0" fill="none" stroke="{_tono(c,-.35)}" stroke-width="10"></path>
<rect x="130" y="160" width="140" height="235" rx="46" fill="{c}"></rect>
<rect x="155" y="285" width="90" height="80" rx="16" fill="{_tono(c,-.2)}"></rect>
<path d="M130 230h140" stroke="{_tono(c,-.25)}" stroke-width="5"></path>
<rect x="190" y="275" width="20" height="10" rx="3" fill="{_tono(c,.6)}"></rect>''',
}

def dibujo(tipo, color, fondo, etiqueta, proporcion="4 / 5", ajuste="xMidYMid slice"):
    """Un «foto de estudio» dibujada: fondo liso, sombra suave y el objeto. Ocupa todo el ancho de su caja."""
    sombra = "#00000022" if fondo == "transparent" else _tono(fondo, -.12)
    return (f'<svg role="img" aria-label="{etiqueta}" viewBox="0 0 400 500" preserveAspectRatio="{ajuste}" '
            f'style="display: block; width: 100%; aspect-ratio: {proporcion}; height: auto; background: {fondo}">'
            f'<ellipse cx="200" cy="402" rx="120" ry="14" fill="{sombra}" opacity=".9"></ellipse>{_DIBUJOS[tipo](color)}</svg>')

# ───────── Envoltorio de cada pantalla ─────────
def pantalla_dc(titulo, fuentes, css, cuerpo, ancho, alto):
    """Una pantalla como artboard del lienzo de diseño (.dc.html)."""
    props = json.dumps({"$preview": {"width": ancho, "height": alto}}, ensure_ascii=False)
    return f'''<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>{titulo}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?{fuentes}&amp;display=swap">
<style>
{css}
</style>
</helmet>
{cuerpo}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{props}'>
class Component extends DCLogic {{
renderVals() {{
return {{}};
}}
}}
</script>
</body>
</html>
'''

def pantalla_local(titulo, fuentes, css, cuerpo):
    """La misma pantalla como página normal, para medirla y verla en el navegador antes de publicarla."""
    return f'''<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{titulo}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?{fuentes}&amp;display=swap">
<style>{css}</style></head><body>{cuerpo}</body></html>
'''

# Lo que comparten todas las plantillas: reinicio y piezas neutras.
CSS_BASE = """
*{box-sizing:border-box}
body{margin:0;-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
img,svg{max-width:100%}
a{color:inherit;text-decoration:none}
button{font:inherit;color:inherit;cursor:pointer}
input,select{font:inherit;font-size:16px}
.vis{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.icono-btn{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:999px;background:transparent;border:0;position:relative}
.num{font-variant-numeric:tabular-nums;white-space:nowrap}
"""
