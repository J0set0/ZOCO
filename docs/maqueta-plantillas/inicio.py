# La pantalla de entrada del lienzo: las cuatro plantillas, con su enlace a cada recorrido.
import pathlib
from comun import dibujo, pantalla_dc, pantalla_local, CSS_BASE

FUENTES = "family=Inter:wght@400;500;600;700&family=Cormorant+Garamond:wght@500&family=Archivo:wght@800&family=Manrope:wght@800&family=Instrument+Serif&family=Anton&family=DM+Serif+Display&family=Space+Grotesk:wght@700&family=Bricolage+Grotesque:opsz,wght@12..96,800"
CSS = CSS_BASE + """
body{background:#F6F5F2}
.raiz{background:#F6F5F2;color:#16161A;font:400 16px/1.55 Inter,system-ui,sans-serif;padding:48px 20px 64px}
.caja{max-width:1240px;margin:0 auto}
.marca{display:inline-flex;align-items:center;gap:10px;font-weight:700;font-size:15px;color:#4B4B57}
.marca i{width:26px;height:26px;border-radius:7px;background:#4F3FD8;color:#fff;font-style:normal;display:inline-grid;place-items:center;font-size:14px}
h1{font-size:40px;line-height:1.08;letter-spacing:-.025em;margin:18px 0 12px;font-weight:700}
.sub{color:#4B4B57;max-width:62ch;margin:0 0 36px;font-size:17px}
.rejilla{display:grid;grid-template-columns:minmax(0,1fr);gap:20px}
.plantilla{background:#fff;border:1px solid #E4E2DC;border-radius:18px;overflow:hidden;display:flex;flex-direction:column}
.muestra{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 42%;align-items:center;min-height:220px}
.muestra .t{padding:24px}
.muestra .nombre-tienda{font-size:30px;line-height:1.05}
.muestra .frase{font-size:13px;margin-top:8px;opacity:.85}
.cuerpo{padding:20px 22px 22px;display:flex;flex-direction:column;gap:8px;flex:1}
.cuerpo h2{font-size:22px;letter-spacing:-.02em;margin:0;font-weight:700}
.cuerpo p{margin:0;color:#4B4B57}
.estilos{font-size:13px;color:#6A6A75}
.acciones{display:flex;gap:10px;flex-wrap:wrap;margin-top:auto;padding-top:10px}
.boton{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 18px;border-radius:11px;font-weight:600;font-size:15px;border:1px solid #D9D6CE;white-space:nowrap}
.boton.principal{background:#16161A;color:#fff;border-color:#16161A}
.nota{margin-top:28px;color:#6A6A75;font-size:14px;max-width:80ch}
@media (min-width:760px){
  .raiz{padding:64px 40px 80px}
  h1{font-size:56px}
  .rejilla{grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}
}
"""

PLANTILLAS = [
    ("lujo", "Lujo sereno", "Mucho aire, letra con serifa y fotos grandes. Para marcas con piezas caras y pocas a la vez.",
     "Prestige, Pipeline, Rare, Taiga, Stiletto", "#F5F1EA", "#221E1A", "'Cormorant Garamond',serif", "Casa Albar", "Piel hecha a mano", ("bolso", "#9a5b34", "#E2D6C5")),
    ("rapido", "Vende rápido", "Letra gruesa, ofertas a la vista, cuenta atrás y el botón de comprar siempre a mano. Para pocos productos que se venden mucho.",
     "Impulse, Enterprise, Venue, Streamline, Mono", "#141414", "#FFFFFF", "Archivo,sans-serif", "VOLTIO", "Rebajas de invierno: -25 %", ("cafetera", "#2b2f36", "#EFECE7")),
    ("catalogo", "Gran catálogo", "Buscador grande, menú de categorías, filtros y fichas densas. Para tiendas con cientos o miles de productos.",
     "Empire, Warehouse, Expanse, Maximize, Hyper, Normcore", "#12306B", "#FFFFFF", "Manrope,sans-serif", "Almacenes Mancha", "12.000 productos", ("taladro", "#f2b705", "#12306B")),
    ("moda", "Moda editorial", "Letra grande como en una revista, fotos que mandan y composiciones asimétricas. Para ropa y marcas con mucha imagen.",
     "Symmetry, Palo Alto, Blum, Split, Pebble, Release, Nexa", "#EFEDE8", "#111111", "'Instrument Serif',serif", "Lino Sur", "Verano lento", ("vestido", "#b4532a", "#D9D1C3")),
    ("imagen", "Imagen y movimiento", "Fondo oscuro, letra estrecha y enorme, imágenes a sangre y cosas que se mueven. Para marcas que cuentan con vídeo.",
     "Focal, Motion, Impact, Broadcast", "#0D0D0D", "#F2F2F2", "Anton,sans-serif", "CIERZO", "Hecho para el viento", ("chaqueta", "#3d5a48", "#1D2A24")),
    ("belleza", "Belleza", "Colores suaves, formas redondas, rutinas e ingredientes a la vista. Para cosmética y cuidado personal.",
     "Sleek, Be Yours, Eurus, Crush", "#F3E4DE", "#3B1F2B", "'DM Serif Display',serif", "brote", "Tu piel, sin prisas", ("bote", "#e8b4b8", "#F7E6E1")),
    ("tecno", "Tecnología", "Limpia, con los datos técnicos a la vista, configurador y tabla para comparar. Para electrónica y aparatos.",
     "Digital, Electro, Woodstock", "#0B1220", "#FFFFFF", "'Space Grotesk',sans-serif", "núcleo", "Ligero de verdad", ("portatil", "#c9ccd3", "#162036")),
    ("barrio", "Alegre y de barrio", "Colores vivos, pegatinas, horario y recogida en tienda. Para comercios de toda la vida que venden también por internet.",
     "Shapes, Boost, Local", "#FFF7EA", "#2A1E14", "'Bricolage Grotesque',sans-serif", "La Despensa de Rosa", "Lo bueno del pueblo, a un clic", ("pan", "#c98a3c", "#F7C6C0")),
]

def construir(ext):
    tarjetas = "".join(f'''<article class="plantilla"><a class="muestra" href="{c}-portada-ordenador.{ext}" style="background: {fondo}; color: {tinta}" aria-label="Abrir {n} en ordenador">
<div class="t"><div class="nombre-tienda" style="font-family: {letra}; font-weight: 800">{tienda}</div><div class="frase">{frase}</div></div>{dibujo(t, col, fd, tienda, "1 / 1", "xMidYMid meet")}</a>
<div class="cuerpo"><h2>{n}</h2><p>{desc}</p><div class="estilos">Agrupará los estilos que te gustaron de {est}.</div>
<div class="acciones"><a class="boton principal" href="{c}-portada-ordenador.{ext}">Ver en ordenador</a><a class="boton" href="{c}-portada-movil.{ext}">Ver en móvil</a></div></div></article>'''
        for c, n, desc, est, fondo, tinta, letra, tienda, frase, (t, col, fd) in PLANTILLAS)
    return f'''<div class="raiz"><div class="caja"><div class="marca"><i>Z</i>ZOCO · Plantillas de la tienda</div>
<h1>Ocho plantillas para elegir</h1>
<p class="sub">Cada una trae portada, colección, ficha de producto y cesta, en ordenador y en móvil, y se recorre tocando como en una tienda de verdad. Las tiendas y los productos son de ejemplo.</p>
<div class="rejilla">{tarjetas}</div>
<p class="nota">Los dibujos están en lugar de las fotos: en tu tienda irán las tuyas. Son plantillas propias de ZOCO; de los temas que elegiste solo se toma la idea de cómo se ven, sin copiar su código, sus textos ni sus fotos.</p></div></div>'''

if __name__ == "__main__":
    pathlib.Path("salida/project/Main.dc.html").write_text(pantalla_dc("Plantillas de la tienda", FUENTES, CSS, construir("dc.html"), 1440, 2540), encoding="utf-8")
    pathlib.Path("local/inicio.html").write_text(pantalla_local("Plantillas de la tienda", FUENTES, CSS, construir("html")), encoding="utf-8")
    print("hecho")
