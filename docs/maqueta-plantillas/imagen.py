# Plantilla «Imagen y movimiento»: fondo oscuro, letra estrecha y enorme, imágenes a sangre y cosas que se mueven.
# Tienda de ejemplo: Cierzo, ropa y mochilas de montaña.
from comun import icono, dibujo, euros

CLAVE, NOMBRE = "imagen", "Imagen y movimiento"
FUENTES = "family=Anton&family=Inter:wght@400;500;600"
TIENDA = "Cierzo"

CSS = """
body{background:#0D0D0D}
.raiz{--fondo:#0D0D0D;--sup:#171717;--sup2:#222;--texto:#F2F2F2;--apagado:#A6A6A6;--linea:#2E2E2E;--lima:#D4FF3A;
  background:var(--fondo);color:var(--texto);font:400 15px/1.55 Inter,system-ui,sans-serif}
.grande{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;letter-spacing:.01em;line-height:.92}
.contenedor{max-width:1360px;margin:0 auto;padding:0 16px}
.cab{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;min-height:64px;padding:0 8px;position:relative;z-index:2}
.cab nav{display:none;gap:4px}
.cab nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 12px;font-weight:600;font-size:13px;text-transform:uppercase;letter-spacing:.08em}
.logo{font-family:Anton,Impact,sans-serif;font-size:30px;letter-spacing:.06em;text-transform:uppercase;min-height:44px;display:inline-flex;align-items:center}
.der{display:flex;justify-content:flex-end}
.globo{position:absolute;top:6px;right:4px;min-width:17px;height:17px;border-radius:9px;background:var(--lima);color:#111;font-size:11px;font-weight:700;line-height:17px;text-align:center;padding:0 4px}
.solo-ord{display:none}
.heroe{position:relative;overflow:hidden;margin-top:-64px;--prop-heroe:4 / 5;--prop-banner:1 / 1}
.heroe .imagen{animation:acercar 18s ease-in-out infinite alternate}
.heroe .velo{position:absolute;inset:0;background:linear-gradient(180deg,rgba(13,13,13,.55) 0%,rgba(13,13,13,0) 30%,rgba(13,13,13,.2) 55%,rgba(13,13,13,.92) 100%)}
.heroe .texto{position:absolute;left:16px;right:16px;bottom:24px}
.heroe h1{font-size:64px;margin:0 0 16px}
.reproducir{display:inline-flex;align-items:center;gap:12px;min-height:48px;font-weight:600;white-space:nowrap}
.reproducir i{display:inline-grid;place-items:center;width:48px;height:48px;border-radius:50%;background:var(--lima);color:#111}
.progreso{height:3px;background:rgba(255,255,255,.25);margin-top:16px;border-radius:2px;overflow:hidden}
.progreso b{display:block;height:100%;width:34%;background:var(--lima);animation:avanza 12s linear infinite}
@keyframes acercar{from{transform:scale(1)}to{transform:scale(1.08)}}
@keyframes avanza{from{width:0}to{width:100%}}
@keyframes correr{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@media (prefers-reduced-motion:reduce){.heroe .imagen,.progreso b,.cinta .pista{animation:none}}
.cinta{background:var(--lima);color:#111;overflow:hidden;white-space:nowrap;padding:12px 0}
.cinta .pista{display:inline-flex;gap:36px;animation:correr 24s linear infinite;padding-left:36px}
.cinta span{font-family:Anton,Impact,sans-serif;font-size:22px;text-transform:uppercase;letter-spacing:.02em;display:inline-flex;align-items:center;gap:36px}
.cinta span::after{content:"";width:10px;height:10px;background:#111;transform:rotate(45deg)}
.contenedor.seccion{padding-top:56px;padding-bottom:56px}
.titulo-sec{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:20px}
.titulo-sec h2{font-size:44px;margin:0}
.ver{display:inline-flex;align-items:center;gap:8px;min-height:44px;font-weight:600;text-transform:uppercase;font-size:13px;letter-spacing:.08em;white-space:nowrap;border-bottom:2px solid var(--lima)}
.terrenos{display:grid;grid-auto-flow:column;grid-auto-columns:78%;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}
.terreno{scroll-snap-align:start}
.terreno{position:relative;display:block;border-radius:4px;overflow:hidden}
.terreno b{position:absolute;left:16px;bottom:14px;font-family:Anton,Impact,sans-serif;font-size:40px;font-weight:400;text-transform:uppercase;line-height:1}
.terreno em{position:absolute;right:16px;bottom:16px;font-style:normal;display:inline-grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--lima);color:#111}
.rejilla{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 10px}
.tarjeta{display:block}
.tarjeta .foto{position:relative;border-radius:4px;overflow:hidden;display:block}
.tarjeta .sello{position:absolute;top:10px;left:10px;background:var(--lima);color:#111;font-weight:700;font-size:12px;padding:3px 8px;border-radius:3px;text-transform:uppercase;letter-spacing:.04em}
.tarjeta .nombre{display:block;margin-top:10px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;font-size:14px}
.tarjeta .det{color:var(--apagado);font-size:13px}
.historia{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;align-items:center}
.historia h2{font-size:56px;margin:0 0 14px}
.historia p{color:var(--apagado);margin:0 0 20px;max-width:46ch}
.boton{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:54px;padding:0 26px;border-radius:3px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;font-size:14px;white-space:nowrap;border:2px solid transparent}
.boton.lima{background:var(--lima);color:#111}
.boton.borde{border-color:var(--texto)}
.boton.ancho{width:100%}
.pie{border-top:1px solid var(--linea);padding:40px 16px 24px;color:var(--apagado);font-size:14px}
.pie .grande{font-size:96px;color:var(--texto);margin:0 0 24px;line-height:.85}
.pie .cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 16px;max-width:1328px;margin:0 auto}
.pie a{display:flex;align-items:center;min-height:44px}
.pie .fin{max-width:1328px;margin:20px auto 0;padding-top:16px;border-top:1px solid var(--linea);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
.banner-col{position:relative;overflow:hidden}
.banner-col .texto{position:absolute;left:16px;bottom:16px;right:16px}
.banner-col h1{font-size:72px;margin:0}
.banner-col p{margin:6px 0 0;color:#DADADA;max-width:44ch}
.chips{display:flex;gap:8px;overflow-x:auto;padding:16px 0;scrollbar-width:none}
.chip{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border:1px solid var(--linea);border-radius:999px;font-weight:600;font-size:13px;text-transform:uppercase;letter-spacing:.06em;white-space:nowrap}
.chip.activo{background:var(--texto);color:#111;border-color:var(--texto)}
.barra-col{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:18px;color:var(--apagado)}
.barra-col button{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;border:1px solid var(--linea);border-radius:3px;background:transparent;color:var(--texto);font-weight:600;font-size:13px;white-space:nowrap}
.ficha{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;padding:16px 0 40px}
.fotos{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.fotos .peq{display:none}
.info .migas{color:var(--apagado);font-size:13px}
.info .migas a{display:inline-flex;align-items:center;min-height:44px}
.info h1{font-size:56px;margin:4px 0 10px}
.info .precio{font-size:22px;font-weight:600;margin-bottom:18px}
.etq{display:flex;justify-content:space-between;align-items:center;font-size:13px;text-transform:uppercase;letter-spacing:.08em;font-weight:600;margin-bottom:8px}
.etq a{display:inline-flex;align-items:center;min-height:44px;color:var(--apagado);text-decoration:underline;text-underline-offset:4px;text-transform:none;letter-spacing:0;font-weight:500}
.colores{display:flex;gap:10px;margin-bottom:18px}
.colores button{width:44px;height:44px;border-radius:50%;border:2px solid transparent;background:none;padding:4px}
.colores button i{display:block;width:100%;height:100%;border-radius:50%}
.colores button[aria-pressed=true]{border-color:var(--lima)}
.tallas{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-bottom:18px}
.tallas button{min-height:48px;border:1px solid var(--linea);background:transparent;color:var(--texto);font-weight:600;border-radius:3px}
.tallas button[aria-pressed=true]{border-color:var(--lima);background:var(--lima);color:#111}
.ventajas{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:18px 0;padding:16px 0;border-top:1px solid var(--linea);border-bottom:1px solid var(--linea)}
.ventajas span{display:flex;flex-direction:column;gap:6px;align-items:center;text-align:center;font-size:12.5px;line-height:1.3;color:var(--apagado)}
.ventajas svg{color:var(--lima)}
.video{position:relative;border-radius:4px;overflow:hidden;display:block}
.video .velo{position:absolute;inset:0;background:rgba(0,0,0,.35);display:grid;place-items:center}
.video .velo span{display:inline-flex;align-items:center;gap:12px;font-weight:600}
.video .velo i{display:inline-grid;place-items:center;width:64px;height:64px;border-radius:50%;background:var(--lima);color:#111}
details{border-top:1px solid var(--linea)}
details:last-of-type{border-bottom:1px solid var(--linea)}
summary{list-style:none;display:flex;justify-content:space-between;align-items:center;min-height:52px;cursor:pointer;font-weight:600;text-transform:uppercase;font-size:13px;letter-spacing:.08em}
summary::-webkit-details-marker{display:none}
details p{color:var(--apagado);margin:0 0 16px}
.cesta{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;padding:24px 0 56px}
.cesta h1{font-size:72px;margin:0 0 16px}
.linea{display:grid;grid-template-columns:96px minmax(0,1fr);gap:14px;padding:16px 0;border-top:1px solid var(--linea)}
.linea:last-of-type{border-bottom:1px solid var(--linea)}
.linea .min{border-radius:4px;overflow:hidden;display:block}
.linea .nombre{display:inline-flex;align-items:center;min-height:44px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;font-size:14px}
.linea .det{color:var(--apagado);font-size:13px}
.linea .abajo{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px}
.cantidad{display:inline-flex;align-items:center;border:1px solid var(--linea);border-radius:3px}
.cantidad button{width:44px;height:44px;border:0;background:none;color:var(--texto);display:inline-flex;align-items:center;justify-content:center}
.cantidad span{min-width:24px;text-align:center}
.quitar{background:none;border:0;color:var(--apagado);min-height:44px;font-size:13px;text-decoration:underline;text-underline-offset:4px}
.resumen{background:var(--sup);border-radius:4px;padding:22px;align-self:start}
.resumen dl{display:grid;grid-template-columns:1fr auto;gap:10px 0;margin:0 0 18px}
.resumen dt{color:var(--apagado)}
.resumen dd{margin:0;text-align:right}
.resumen .total{color:var(--texto);font-size:20px;font-weight:600;padding-top:12px;border-top:1px solid var(--linea)}
.nota{color:var(--apagado);font-size:13px;text-align:center;margin:12px 0 0}
@media (min-width:760px){
  .contenedor{padding:0 32px}
  .cab{padding:0 24px;min-height:76px}
  .heroe{margin-top:-76px;--prop-heroe:16 / 8;--prop-banner:21 / 8}
  .cab nav{display:flex}
  .solo-movil,.cab .der .solo-movil{display:none}
  .solo-ord{display:inline-flex}
  .heroe .texto{left:max(32px,calc((100% - 1360px) / 2 + 32px));bottom:48px;right:32px}
  .heroe h1{font-size:120px;max-width:10ch}
  .terrenos{grid-auto-flow:row;grid-template-columns:repeat(3,minmax(0,1fr));overflow:visible}
  .rejilla{grid-template-columns:repeat(4,minmax(0,1fr));gap:24px 16px}
  .historia{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:56px}
  .historia h2{font-size:80px}
  .pie{padding:56px 32px 28px}
  .pie .grande{font-size:240px}
  .pie .cols{grid-template-columns:repeat(4,minmax(0,1fr))}
  .banner-col .texto{left:max(32px,calc((100% - 1360px) / 2 + 32px));bottom:32px}
  .banner-col h1{font-size:140px}
  .ficha{grid-template-columns:minmax(0,1.4fr) minmax(340px,1fr);gap:48px}
  .fotos{grid-template-columns:repeat(2,minmax(0,1fr))}
  .fotos .principal{grid-column:1 / -1}
  .fotos .peq{display:block}
  .info{position:sticky;top:16px;align-self:start}
  .info h1{font-size:80px}
  .cesta{grid-template-columns:minmax(0,1.6fr) minmax(320px,1fr);gap:48px}
  .cesta h1{font-size:120px}
  .linea{grid-template-columns:128px minmax(0,1fr)}
}
"""

COL = {"Musgo": "#3d5a48", "Ámbar": "#d9622b", "Negro": "#2a2a2a", "Pizarra": "#4f5b66", "Arena": "#b9a27f", "Niebla": "#8a9aa6"}
FONDO = ["#1B2420", "#20201E", "#1A1E22", "#24201C"]
P = [("Chaqueta Cierzo", "chaqueta", "Musgo", 189, "Nuevo"), ("Mochila Ruta 28 l", "mochila", "Pizarra", 119, ""), ("Pantalón Trail", "pantalon", "Negro", 99, ""),
     ("Camiseta Térmica", "camisa", "Niebla", 59, "Nuevo"), ("Chaqueta Cierzo", "chaqueta", "Ámbar", 189, ""), ("Mochila Ruta 28 l", "mochila", "Musgo", 119, ""),
     ("Gorro Ventisca", "sombrero", "Arena", 35, ""), ("Pantalón Trail", "pantalon", "Arena", 99, "")]

def _tarjeta(p, i, enlace):
    nombre, tipo, color, precio, sello = p
    return (f'<a class="tarjeta" href="{enlace("producto")}"><span class="foto">{dibujo(tipo, COL[color], FONDO[i % 4], f"{nombre} en {color.lower()}", "3 / 4")}'
            f'{f"<span class=\"sello\">{sello}</span>" if sello else ""}</span><span class="nombre">{nombre}</span><span class="det">{color} · <span class="num">{euros(precio)}</span></span></a>')

def _cabecera(enlace):
    return f'''<header class="cab"><div><button class="icono-btn solo-movil" aria-label="Abrir el menú" style="color: inherit">{icono("menu")}</button>
<nav aria-label="Principal"><a href="{enlace("coleccion")}">Chaquetas</a><a href="{enlace("coleccion")}">Mochilas</a><a href="{enlace("coleccion")}">Pantalones</a><a href="{enlace("portada")}">Películas</a></nav></div>
<a class="logo" href="{enlace("portada")}">Cierzo</a>
<div class="der"><button class="icono-btn solo-ord" aria-label="Buscar" style="color: inherit">{icono("buscar")}</button><a class="icono-btn solo-ord" href="{enlace("portada")}" aria-label="Tu cuenta">{icono("cuenta")}</a>
<a class="icono-btn" href="{enlace("carrito")}" aria-label="Tu cesta, 2 productos">{icono("cesta")}<span class="globo">2</span></a></div></header>'''

def _cinta():
    textos = ["Nueva colección de invierno", "Envío gratis desde 80 €", "Probado en el Moncayo", "Devolución en 30 días"] * 2
    return '<div class="cinta" aria-label="Avisos"><div class="pista">' + "".join(f"<span>{t}</span>" for t in textos) + "</div></div>"

def _pie(enlace):
    return f'''<footer class="pie"><div class="grande" aria-hidden="true">Cierzo</div><div class="cols">
<div><a href="{enlace("coleccion")}">Chaquetas</a><a href="{enlace("coleccion")}">Mochilas</a></div><div><a href="{enlace("portada")}">Envíos</a><a href="{enlace("portada")}">Devoluciones</a></div>
<div><a href="{enlace("portada")}">Películas</a><a href="{enlace("portada")}">Quiénes somos</a></div><div><a href="{enlace("portada")}">Instagram</a><a href="{enlace("portada")}">YouTube</a></div></div>
<div class="fin"><span>© 2026 Cierzo · Tienda de ejemplo hecha con ZOCO</span><span>Diseñado en Zaragoza</span></div></footer>'''

def construir(enlace):
    cab, pie = _cabecera(enlace), _pie(enlace)
    portada = f'''<div class="raiz">{cab}
<section class="heroe"><div class="imagen">{dibujo("chaqueta", COL["Musgo"], "#1D2A24", "Chaqueta Cierzo en el viento", "var(--prop-heroe)", "xMaxYMid meet")}</div><div class="velo"></div>
<div class="texto"><h1 class="grande">Hecho para el viento</h1><a class="reproducir" href="{enlace("producto")}"><i>{icono("flecha", 20, 2)}</i>Ver la película · 1:24</a><div class="progreso" aria-hidden="true"><b></b></div></div></section>
{_cinta()}
<section class="contenedor seccion"><div class="titulo-sec"><h2 class="grande">Elige tu terreno</h2></div><div class="terrenos">
<a class="terreno" href="{enlace("coleccion")}">{dibujo("mochila", COL["Pizarra"], "#26302B", "Montaña", "4 / 5")}<b>Montaña</b><em>{icono("flecha", 20, 2)}</em></a>
<a class="terreno" href="{enlace("coleccion")}">{dibujo("chaqueta", COL["Ámbar"], "#2A221C", "Ciudad", "4 / 5")}<b>Ciudad</b><em>{icono("flecha", 20, 2)}</em></a>
<a class="terreno" href="{enlace("coleccion")}">{dibujo("pantalon", COL["Arena"], "#1F2529", "Río", "4 / 5")}<b>Río</b><em>{icono("flecha", 20, 2)}</em></a></div></section>
<section class="contenedor seccion" style="padding-top: 8px"><div class="titulo-sec"><h2 class="grande">Lo nuevo</h2><a class="ver" href="{enlace("coleccion")}">Ver todo {icono("flecha", 16, 2)}</a></div>
<div class="rejilla">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate(P[:4]))}</div></section>
<section class="contenedor seccion historia" style="padding-top: 0"><a class="video" href="{enlace("producto")}">{dibujo("mochila", COL["Musgo"], "#1B2420", "Película de la mochila Ruta", "16 / 10", "xMidYMid meet")}<span class="velo"><span><i>{icono("flecha", 26, 2)}</i>Ver la película</span></span></a>
<div><h2 class="grande">Probado en el Moncayo</h2><p>Cada prenda pasa un invierno entero en la montaña antes de llegar a la tienda. Si no aguanta el cierzo, no sale.</p><a class="boton lima" href="{enlace("coleccion")}">Ver la colección</a></div></section>
{pie}</div>'''

    coleccion = f'''<div class="raiz">{cab}
<section class="banner-col heroe">{dibujo("chaqueta", COL["Ámbar"], "#221B16", "Chaquetas", "var(--prop-banner)", "xMaxYMid meet")}<div class="velo"></div><div class="texto"><h1 class="grande">Chaquetas</h1><p>Cortavientos, impermeables y de plumón. Para salir haga lo que haga.</p></div></section>
<main class="contenedor"><div class="chips"><a class="chip activo" href="{enlace("coleccion")}">Todo</a><a class="chip" href="{enlace("coleccion")}">Cortavientos</a><a class="chip" href="{enlace("coleccion")}">Impermeables</a><a class="chip" href="{enlace("coleccion")}">Plumón</a></div>
<div class="barra-col"><span class="num">8 productos</span><span style="display: flex; gap: 8px"><button>{icono("filtro", 18)}Filtrar</button><button>Ordenar {icono("abajo", 16)}</button></span></div>
<div class="rejilla">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate(P))}</div><div style="height: 56px"></div></main>
{_cinta()}{pie}</div>'''

    producto = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="ficha"><div class="fotos"><div class="principal">{dibujo("chaqueta", COL["Musgo"], FONDO[0], "Chaqueta Cierzo en musgo, de frente", "4 / 5")}</div>
<div class="peq">{dibujo("chaqueta", COL["Musgo"], FONDO[2], "De espaldas", "3 / 4")}</div><div class="peq">{dibujo("mochila", COL["Pizarra"], FONDO[1], "Con la mochila Ruta", "3 / 4")}</div></div>
<div class="info"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a> / <a href="{enlace("coleccion")}">Chaquetas</a></nav>
<h1 class="grande">Chaqueta Cierzo</h1><div class="precio num">{euros(189)}</div>
<div class="etq"><span>Color: Musgo</span></div>
<div class="colores"><button aria-pressed="true" aria-label="Musgo"><i style="background: #3d5a48"></i></button><button aria-pressed="false" aria-label="Ámbar"><i style="background: #d9622b"></i></button><button aria-pressed="false" aria-label="Negro"><i style="background: #2a2a2a; box-shadow: inset 0 0 0 1px #555"></i></button></div>
<div class="etq"><span>Talla</span><a href="{enlace("producto")}">Guía de tallas</a></div>
<div class="tallas"><button aria-pressed="false">XS</button><button aria-pressed="false">S</button><button aria-pressed="true">M</button><button aria-pressed="false">L</button><button aria-pressed="false">XL</button></div>
<a class="boton lima ancho" href="{enlace("carrito")}">Añadir a la cesta · <span class="num">{euros(189)}</span></a>
<div class="ventajas"><span>{icono("escudo")}Impermeable 20.000 mm</span><span>{icono("hoja")}Tejido reciclado</span><span>{icono("volver")}30 días para devolverla</span></div>
<details open><summary>Para qué sirve {icono("abajo", 16)}</summary><p>Cortavientos e impermeable de tres capas, con capucha que se ajusta con una mano y costuras selladas. Pesa 380 gramos.</p></details>
<details><summary>Envío y devoluciones {icono("abajo", 16)}</summary><p>Gratis desde 80 €. Llega en 2 o 3 días.</p></details></div></div>
<section style="padding-bottom: 56px"><div class="titulo-sec"><h2 class="grande">En movimiento</h2></div><a class="video" href="{enlace("producto")}">{dibujo("chaqueta", COL["Musgo"], "#1D2A24", "Película de la chaqueta Cierzo", "21 / 9", "xMidYMid meet")}<span class="velo"><span><i>{icono("flecha", 26, 2)}</i>Ver cómo se pone a prueba</span></span></a></section>
</main>{pie}</div>'''

    def _linea(p, talla, i):
        nombre, tipo, color, precio, _ = p
        return (f'<div class="linea"><a class="min" href="{enlace("producto")}">{dibujo(tipo, COL[color], FONDO[i], nombre, "3 / 4")}</a><div>'
                f'<div style="display: flex; justify-content: space-between; gap: 10px; align-items: center"><a class="nombre" href="{enlace("producto")}">{nombre}</a><span class="num">{euros(precio)}</span></div>'
                f'<div class="det">{color} · {talla}</div><div class="abajo"><div class="cantidad"><button aria-label="Una menos">{icono("menos", 16)}</button><span class="num">1</span><button aria-label="Una más">{icono("mas", 16)}</button></div>'
                f'<button class="quitar">Quitar</button></div></div></div>')
    carrito = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="cesta"><div><h1 class="grande">Tu cesta</h1>{_linea(P[0], "Talla M", 0)}{_linea(P[1], "Talla única", 1)}
<a class="ver" href="{enlace("coleccion")}" style="margin-top: 18px">Seguir mirando {icono("flecha", 16, 2)}</a></div>
<aside class="resumen" aria-label="Resumen"><dl><dt>Subtotal</dt><dd class="num">{euros(308)}</dd><dt>Envío</dt><dd>Gratis</dd><dt class="total">Total</dt><dd class="total num">{euros(308)}</dd></dl>
<a class="boton lima ancho" href="{enlace("carrito")}">Pagar</a><p class="nota">Impuestos incluidos. Tarjeta, Bizum o PayPal.</p></aside></div></main>{pie}</div>'''
    return {"portada": ("Cierzo · Portada", portada), "coleccion": ("Cierzo · Chaquetas", coleccion),
            "producto": ("Cierzo · Chaqueta Cierzo", producto), "carrito": ("Cierzo · Tu cesta", carrito)}
