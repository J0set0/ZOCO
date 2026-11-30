# Plantilla «Vende rápido»: letra gruesa, ofertas a la vista, cuenta atrás y el botón de comprar siempre a mano.
# Tienda de ejemplo: Voltio, pequeño electrodoméstico y sonido.
from comun import icono, dibujo, euros

CLAVE, NOMBRE = "rapido", "Vende rápido"
FUENTES = "family=Archivo:wght@400;500;600;800"
TIENDA = "Voltio"

CSS = """
body{background:#111111}
.raiz{--fondo:#FFFFFF;--suave:#F3F2EF;--tinta:#111111;--apagado:#5B5B5B;--linea:#E3E1DC;--acento:#C8370E;--acento-o:#A82C09;--amarillo:#FFE14D;--bien:#17734A;
  background:var(--fondo);color:var(--tinta);font:400 16px/1.5 Archivo,system-ui,sans-serif}
.contenedor{max-width:1280px;margin:0 auto;padding:0 16px}
.aviso{background:var(--acento);color:#fff;display:flex;justify-content:center;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 16px;font-weight:600;font-size:14px;text-align:center}
.aviso .reloj{display:inline-flex;gap:6px;align-items:center}
.aviso .cifras{background:rgba(0,0,0,.22);border-radius:6px;padding:1px 8px;font-variant-numeric:tabular-nums}
.cab{display:flex;align-items:center;gap:8px;min-height:68px}
.logo{font-weight:800;font-size:26px;letter-spacing:-.03em;display:inline-flex;align-items:center;gap:6px;min-height:44px;white-space:nowrap}
.logo i{width:12px;height:12px;border-radius:3px;background:var(--acento);transform:rotate(45deg)}
.buscador{display:flex;align-items:center;gap:10px;background:var(--suave);border-radius:999px;padding:0 6px 0 18px;min-height:48px;flex:1;min-width:0}
.buscador input{border:0;background:transparent;flex:1;min-width:0;height:46px;color:var(--tinta)}
.cab .buscador{display:none}
.busca-movil{padding:0 16px 12px}
.iconos{display:flex;gap:2px;margin-left:auto}
.globo{position:absolute;top:3px;right:1px;min-width:19px;height:19px;border-radius:10px;background:var(--acento);color:#fff;font-size:11px;font-weight:600;line-height:19px;text-align:center;padding:0 5px}
.nav{display:none;border-top:1px solid var(--linea);border-bottom:1px solid var(--linea)}
.nav .contenedor{display:flex;gap:28px;align-items:center}
.nav a{display:inline-flex;align-items:center;min-height:48px;font-weight:600;font-size:15px}
.nav a.oferta{color:var(--acento)}
.solo-ord{display:none}
.heroe{background:#141414;color:#fff}
.heroe .contenedor{display:grid;grid-template-columns:minmax(0,1fr);gap:28px;padding-top:28px;padding-bottom:36px;align-items:center}
.heroe .foto{border-radius:16px;overflow:hidden;order:-1;--prop-foto:4 / 3}
.sello{display:inline-flex;align-items:center;gap:6px;background:var(--amarillo);color:#111;font-weight:800;font-size:13px;padding:5px 10px;border-radius:6px;white-space:nowrap}
.heroe h1{font-size:44px;line-height:1;letter-spacing:-.035em;font-weight:800;margin:14px 0 14px}
.precios{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.precio-grande{font-size:34px;font-weight:800;letter-spacing:-.02em}
.tachado{text-decoration:line-through;color:#9a9a9a;font-size:18px}
.heroe ul{list-style:none;padding:0;margin:18px 0 24px;display:grid;gap:8px;color:#d6d6d6}
.heroe li{display:flex;gap:10px;align-items:center}
.heroe li svg{color:var(--amarillo)}
.botones{display:flex;gap:10px;flex-wrap:wrap}
.boton{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:54px;padding:0 26px;border-radius:12px;font-weight:800;font-size:16px;border:2px solid transparent;white-space:nowrap}
.boton.acento{background:var(--acento);color:#fff}
.boton.negro{background:var(--tinta);color:#fff}
.boton.borde{border-color:currentColor;background:transparent}
.boton.ancho{width:100%}
.ventajas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;padding:22px 16px;border-bottom:1px solid var(--linea)}
.ventaja{display:flex;gap:10px;align-items:center;font-size:14px;line-height:1.25}
.ventaja svg{color:var(--acento)}
.ventaja b{display:block;font-weight:600}
.contenedor.seccion{padding-top:48px;padding-bottom:48px}
.titulo-sec{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:20px}
.titulo-sec h2{font-size:28px;letter-spacing:-.03em;font-weight:800;margin:0;line-height:1.1}
.ver{display:inline-flex;align-items:center;gap:6px;min-height:44px;font-weight:600;white-space:nowrap}
.rejilla{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.tarjeta{display:flex;flex-direction:column;border:1px solid var(--linea);border-radius:14px;overflow:hidden;background:#fff}
.tarjeta .foto{position:relative;display:block}
.tarjeta .sellos{position:absolute;top:10px;left:10px;display:flex;gap:6px;flex-wrap:wrap}
.sello.rojo{background:var(--acento);color:#fff}
.tarjeta .sellos .sello+.sello{display:none}
.sello.negro{background:#111;color:#fff}
.tarjeta .cuerpo{padding:12px;display:flex;flex-direction:column;gap:4px;flex:1}
.tarjeta .nombre{font-weight:600;line-height:1.25}
.tarjeta .precios{gap:8px}
.tarjeta .precio{font-weight:800;font-size:17px;color:var(--acento)}
.tarjeta .precio.normal{color:var(--tinta)}
.tarjeta .tachado{font-size:14px;color:#757575}
.tarjeta .stock{font-size:13px;color:var(--bien);display:flex;gap:6px;align-items:center}
.tarjeta .boton{min-height:44px;margin-top:auto;font-size:14px;border-radius:10px;padding:0 12px}
.tarjeta .hueco{height:6px}
.pack{background:var(--amarillo);border-radius:20px;display:grid;grid-template-columns:minmax(0,1fr);overflow:hidden}
.pack .texto{padding:26px 22px}
.pack h2{font-size:32px;letter-spacing:-.03em;font-weight:800;margin:10px 0 8px;line-height:1.05}
.pack p{margin:0 0 18px}
.pack .fotos{display:grid;grid-template-columns:1fr 1fr}
.faq details{border-bottom:1px solid var(--linea)}
.faq summary{list-style:none;display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:60px;font-weight:600;cursor:pointer}
.faq summary::-webkit-details-marker{display:none}
.faq p{margin:0 0 18px;color:var(--apagado)}
.pie{background:#111;color:#cfcfcf;padding:44px 16px 28px;font-size:14px}
.pie .cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;max-width:1216px;margin:0 auto 28px}
.pie h3{color:#fff;font-size:15px;margin:0 0 6px}
.pie a{display:flex;align-items:center;min-height:44px}
.pie .fin{max-width:1216px;margin:0 auto;border-top:1px solid #2c2c2c;padding-top:18px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
.cab-col{padding:24px 0 8px}
.cab-col h1{font-size:34px;letter-spacing:-.035em;font-weight:800;margin:0;line-height:1.05}
.cab-col p{color:var(--apagado);margin:6px 0 0}
.chips{display:flex;gap:8px;overflow-x:auto;padding:14px 0;scrollbar-width:none}
.chip{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid var(--linea);font-weight:600;font-size:14px;white-space:nowrap;background:#fff}
.chip.activo{background:var(--tinta);border-color:var(--tinta);color:#fff}
.barra-col{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:16px}
.barra-col .acc{display:flex;gap:8px}
.barra-col button{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid var(--linea);background:#fff;font-weight:600;font-size:14px;white-space:nowrap}
.migas{font-size:13px;color:var(--apagado);padding-top:14px}
.ficha{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;padding:16px 0 40px}
.galeria .principal{border-radius:16px;overflow:hidden;position:relative}
.galeria .principal .sellos{position:absolute;top:14px;left:14px;display:flex;gap:6px}
.miniaturas{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:8px}
.miniaturas a{display:block;border-radius:10px;overflow:hidden;border:2px solid transparent}
.miniaturas a.activa{border-color:var(--tinta)}
.info h1{font-size:34px;letter-spacing:-.035em;font-weight:800;line-height:1.05;margin:10px 0 12px}
.info .precio-grande{color:var(--acento)}
.ahorro{display:inline-flex;background:#FDECE6;color:var(--acento-o);font-weight:600;font-size:14px;border-radius:6px;padding:3px 8px}
.plazos{color:var(--apagado);font-size:14px;margin:8px 0 18px}
.urgencia{background:var(--suave);border-radius:12px;padding:14px 16px;margin-bottom:18px}
.urgencia b{display:flex;gap:8px;align-items:center;font-weight:600;font-size:15px}
.barra{height:8px;border-radius:4px;background:#e2dfd9;margin-top:10px;overflow:hidden}
.barra i{display:block;height:100%;background:var(--acento);border-radius:4px}
.etq{font-weight:600;font-size:14px;margin-bottom:8px}
.opciones{display:flex;gap:8px;margin-bottom:18px;flex-wrap:wrap}
.opcion{min-height:44px;padding:0 18px;border-radius:10px;border:1px solid var(--linea);background:#fff;font-weight:600;display:inline-flex;align-items:center;gap:8px}
.opcion i{width:16px;height:16px;border-radius:50%;border:1px solid rgba(0,0,0,.2)}
.opcion[aria-pressed=true]{border:2px solid var(--tinta)}
.comprar{display:grid;grid-template-columns:auto 1fr;gap:10px;margin-bottom:10px}
.cantidad{display:inline-flex;align-items:center;border:1px solid var(--linea);border-radius:12px;height:54px}
.cantidad button{width:44px;height:52px;border:0;background:none;display:inline-flex;align-items:center;justify-content:center}
.cantidad span{min-width:24px;text-align:center;font-weight:600}
.confianza{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:18px 0;padding:14px 0;border-top:1px solid var(--linea);border-bottom:1px solid var(--linea)}
.confianza span{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;font-size:13px;line-height:1.25}
.confianza svg{color:var(--acento)}
.lista-ok{list-style:none;padding:0;margin:0;display:grid;gap:10px}
.lista-ok li{display:flex;gap:10px;align-items:flex-start}
.lista-ok svg{color:var(--bien);margin-top:2px}
.carro{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;padding:20px 0 48px}
.carro h1{font-size:34px;letter-spacing:-.035em;font-weight:800;margin:0 0 14px}
.envio-gratis{background:var(--suave);border-radius:12px;padding:14px 16px;margin-bottom:8px;font-size:15px}
.linea{display:grid;grid-template-columns:88px minmax(0,1fr);gap:14px;padding:16px 0;border-bottom:1px solid var(--linea)}
.linea .min{border-radius:10px;overflow:hidden;display:block}
.linea .nombre{font-weight:600;display:inline-flex;min-height:44px;align-items:center;line-height:1.25}
.linea .abajo{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px}
.linea .cantidad{height:46px;border-radius:10px}
.linea .cantidad button{height:44px}
.quitar{display:inline-flex;align-items:center;gap:6px;min-height:44px;background:none;border:0;color:var(--apagado);font-size:14px}
.extra{display:grid;grid-template-columns:72px minmax(0,1fr) auto;gap:12px;align-items:center;border:1px dashed #cfcac2;border-radius:14px;padding:10px;margin-top:18px}
.extra .min{border-radius:8px;overflow:hidden}
.extra .boton{min-height:44px;padding:0 14px;font-size:14px;border-radius:10px}
.resumen{border:1px solid var(--linea);border-radius:16px;padding:20px;align-self:start}
.resumen dl{display:grid;grid-template-columns:1fr auto;gap:10px 0;margin:0 0 16px}
.resumen dd{margin:0;text-align:right}
.resumen .total{font-weight:800;font-size:20px;padding-top:12px;border-top:1px solid var(--linea)}
.cupon{display:flex;gap:8px;margin-bottom:16px}
.cupon input{flex:1;min-width:0;border:1px solid var(--linea);border-radius:10px;padding:0 12px;height:46px}
.cupon button{min-height:46px;padding:0 14px;border-radius:10px;border:1px solid var(--tinta);background:#fff;font-weight:600}
.pagos{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:12px}
.pagos span{border:1px solid var(--linea);border-radius:6px;padding:2px 8px;font-size:12px;color:var(--apagado)}
@media (min-width:760px){
  .contenedor{padding:0 32px}
  .heroe .contenedor{grid-template-columns:1fr 1fr;padding-top:48px;padding-bottom:48px;gap:48px}
  .heroe .foto{order:0;--prop-foto:1 / 1}
  .tarjeta .sellos .sello+.sello{display:inline-flex}
  .tarjeta .precio{font-size:18px}
  .heroe h1{font-size:60px}
  .ventajas{grid-template-columns:repeat(4,minmax(0,1fr));padding:22px 32px;max-width:1280px;margin:0 auto}
  .rejilla{grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
  .pack{grid-template-columns:1fr 1fr}
  .pack .texto{padding:44px}
  .pie{padding:56px 32px 28px}
  .pie .cols{grid-template-columns:repeat(4,minmax(0,1fr))}
  .ficha{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:48px}
  .carro{grid-template-columns:minmax(0,1.7fr) minmax(320px,1fr);gap:40px}
  .linea{grid-template-columns:112px minmax(0,1fr)}
}
@media (min-width:1100px){
  .cab{gap:28px;min-height:80px}
  .cab .buscador{display:flex;max-width:620px}
  .busca-movil,.solo-movil{display:none}
  .solo-ord{display:inline-flex}
  .nav{display:block}
  .rejilla.cuatro,.rejilla.col{grid-template-columns:repeat(4,minmax(0,1fr))}
  .heroe h1{font-size:72px}
  .cab-col h1{font-size:44px}
}
"""

PRODUCTOS = [  # nombre, dibujo, color, fondo, precio, antes, sellos
    ("Cafetera Barista Pro", "cafetera", "#2b2f36", "#EFECE7", 149, 199, [("-25 %", "rojo"), ("Más vendido", "")]),
    ("Hervidor Ámbar 1,7 l", "hervidor", "#cfc8bd", "#F1EEE9", 39.90, 49.90, [("-20 %", "rojo")]),
    ("Auriculares Calma", "auriculares", "#1f2937", "#ECEAF0", 79, 99, [("-20 %", "rojo"), ("Últimas 6", "negro")]),
    ("Tostadora Duo", "tostadora", "#c94a2c", "#F3EDE6", 44.90, None, [("Nuevo", "")]),
    ("Altavoz Ola", "altavoz", "#3f6b5b", "#E9EFEC", 59, None, []),
    ("Lámpara Nido", "lampara", "#e0aa3e", "#F4EFE4", 34.90, None, [("Más vendido", "")]),
    ("Cafetera Barista Pro", "cafetera", "#e6e2dc", "#ECE8E2", 149, 199, [("-25 %", "rojo")]),
    ("Hervidor Ámbar negro", "hervidor", "#2b2b2b", "#EFEDEA", 39.90, 49.90, [("-20 %", "rojo")]),
]

def _sellos(lista):
    return "".join(f'<span class="sello {c}">{t}</span>' for t, c in lista)

def _tarjeta(p, enlace):
    nombre, tipo, color, fondo, precio, antes, sellos = p
    precios = (f'<span class="precio num">{euros(precio)}</span><span class="tachado num">{euros(antes)}</span>' if antes
               else f'<span class="precio normal num">{euros(precio)}</span>')
    return (f'<article class="tarjeta"><a class="foto" href="{enlace("producto")}">{dibujo(tipo, color, fondo, nombre, "1 / 1")}'
            f'<span class="sellos">{_sellos(sellos)}</span></a><div class="cuerpo"><a class="nombre" href="{enlace("producto")}" style="display: flex; align-items: center; min-height: 44px">{nombre}</a>'
            f'<div class="precios">{precios}</div><div class="stock">{icono("ok", 14, 2.2)}En stock, sale hoy</div><div class="hueco"></div>'
            f'<a class="boton negro" href="{enlace("carrito")}">{icono("carro", 18)}Añadir</a></div></article>')

def _cabecera(enlace):
    return f'''<div class="aviso"><span>Rebajas de invierno</span><span class="reloj">{icono("reloj", 16, 2)}Terminan en <span class="cifras">02 d 14 h 36 min</span></span></div>
<header class="contenedor cab">
<button class="icono-btn solo-movil" aria-label="Abrir el menú" style="margin-left: -10px">{icono("menu")}</button>
<a class="logo" href="{enlace("portada")}"><i></i>VOLTIO</a>
<form class="buscador" role="search"><label class="vis" for="busca-ord">Buscar</label><input id="busca-ord" type="search" placeholder="Busca cafeteras, auriculares, lámparas…"><button class="icono-btn" type="button" aria-label="Buscar">{icono("buscar")}</button></form>
<div class="iconos"><a class="icono-btn solo-ord" href="{enlace("portada")}" aria-label="Tu cuenta">{icono("cuenta")}</a><a class="icono-btn solo-ord" href="{enlace("portada")}" aria-label="Favoritos">{icono("corazon")}</a>
<a class="icono-btn" href="{enlace("carrito")}" aria-label="Tu carrito, 2 productos">{icono("carro")}<span class="globo">2</span></a></div>
</header>
<form class="buscador busca-movil" role="search" style="margin: 0 16px 12px; padding-left: 16px"><label class="vis" for="busca-mov">Buscar</label><input id="busca-mov" type="search" placeholder="¿Qué buscas?"><button class="icono-btn" type="button" aria-label="Buscar">{icono("buscar")}</button></form>
<nav class="nav" aria-label="Categorías"><div class="contenedor"><a href="{enlace("coleccion")}">Cafeteras</a><a href="{enlace("coleccion")}">Cocina</a><a href="{enlace("coleccion")}">Sonido</a><a href="{enlace("coleccion")}">Iluminación</a><a class="oferta" href="{enlace("coleccion")}">Ofertas</a></div></nav>'''

def _ventajas():
    return f'''<div class="ventajas"><div class="ventaja">{icono("camion")}<span><b>Envío en 24 h</b>Gratis desde 49 €</span></div>
<div class="ventaja">{icono("volver")}<span><b>30 días</b>para devolverlo</span></div>
<div class="ventaja">{icono("escudo")}<span><b>3 años</b>de garantía</span></div>
<div class="ventaja">{icono("tarjeta")}<span><b>Paga en 3 plazos</b>sin intereses</span></div></div>'''

def _pie(enlace):
    return f'''<footer class="pie"><div class="cols">
<div><h3>Comprar</h3><a href="{enlace("coleccion")}">Cafeteras</a><a href="{enlace("coleccion")}">Cocina</a><a href="{enlace("coleccion")}">Sonido</a><a href="{enlace("coleccion")}">Ofertas</a></div>
<div><h3>Ayuda</h3><a href="{enlace("portada")}">Seguir mi pedido</a><a href="{enlace("portada")}">Devoluciones</a><a href="{enlace("portada")}">Garantía</a></div>
<div><h3>Voltio</h3><a href="{enlace("portada")}">Quiénes somos</a><a href="{enlace("portada")}">Contacto</a></div>
<div><h3>Síguenos</h3><a href="{enlace("portada")}">Instagram</a><a href="{enlace("portada")}">TikTok</a></div>
</div><div class="fin"><span>© 2026 Voltio · Tienda de ejemplo hecha con ZOCO</span><span>Tarjeta · Bizum · PayPal</span></div></footer>'''

def construir(enlace):
    cab, pie = _cabecera(enlace), _pie(enlace)
    portada = f'''<div class="raiz">{cab}
<section class="heroe"><div class="contenedor">
<div><span class="sello">{icono("reloj", 14, 2.2)}Oferta de la semana · -25 %</span>
<h1>Café de barista. En casa.</h1>
<div class="precios"><span class="precio-grande num">{euros(149)}</span><span class="tachado num">{euros(199)}</span></div>
<ul><li>{icono("ok", 18, 2.2)}15 bares de presión y vaporizador de leche</li><li>{icono("ok", 18, 2.2)}Lista en 40 segundos</li><li>{icono("ok", 18, 2.2)}Envío gratis en 24 horas</li></ul>
<div class="botones"><a class="boton acento" href="{enlace("carrito")}">Comprar ahora</a><a class="boton borde" href="{enlace("producto")}">Ver detalles</a></div></div>
<div class="foto">{dibujo("cafetera", "#2b2f36", "#EFECE7", "Cafetera Barista Pro", "var(--prop-foto)", "xMidYMid meet")}</div>
</div></section>
{_ventajas()}
<section class="contenedor seccion"><div class="titulo-sec"><h2>Lo más vendido</h2><a class="ver" href="{enlace("coleccion")}">Ver todo {icono("flecha", 18)}</a></div>
<div class="rejilla cuatro">{"".join(_tarjeta(p, enlace) for p in PRODUCTOS[:4])}</div></section>
<section class="contenedor"><div class="pack"><div class="texto"><span class="sello negro">Pack desayuno</span><h2>Hervidor y tostadora por {euros(74.90)}</h2>
<p>Juntos te ahorras {euros(9.90)}. Mismo color, mismo envío.</p><a class="boton negro" href="{enlace("carrito")}">Llevarme el pack</a></div>
<div class="fotos">{dibujo("hervidor", "#cfc8bd", "#FFF1A6", "Hervidor Ámbar", "1 / 1")}{dibujo("tostadora", "#c94a2c", "#FFEB80", "Tostadora Duo", "1 / 1")}</div></div></section>
<section class="contenedor seccion"><div class="titulo-sec"><h2>Novedades</h2><a class="ver" href="{enlace("coleccion")}">Ver todo {icono("flecha", 18)}</a></div>
<div class="rejilla cuatro">{"".join(_tarjeta(p, enlace) for p in PRODUCTOS[4:8])}</div></section>
<section class="contenedor seccion faq" style="max-width: 860px"><div class="titulo-sec"><h2>Preguntas frecuentes</h2></div>
<details open><summary>¿Cuándo me llega? {icono("abajo", 18)}</summary><p>Si pides antes de las 14:00, sale el mismo día y te llega al siguiente día laborable.</p></details>
<details><summary>¿Y si no me convence? {icono("abajo", 18)}</summary><p>Tienes 30 días para devolverlo. La recogida es gratis.</p></details>
<details><summary>¿Puedo pagar a plazos? {icono("abajo", 18)}</summary><p>Sí, en 3 plazos sin intereses a partir de 60 €.</p></details></section>
{pie}</div>'''

    coleccion = f'''<div class="raiz">{cab}
<main class="contenedor"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a> / Ofertas</nav>
<div class="cab-col"><h1>Ofertas de invierno</h1><p>Hasta un 25 % menos, solo hasta el domingo.</p></div>
<div class="chips"><a class="chip activo" href="{enlace("coleccion")}">Todo</a><a class="chip" href="{enlace("coleccion")}">Cafeteras</a><a class="chip" href="{enlace("coleccion")}">Cocina</a><a class="chip" href="{enlace("coleccion")}">Sonido</a><a class="chip" href="{enlace("coleccion")}">Iluminación</a></div>
<div class="barra-col"><span class="num" style="color: var(--apagado)">8 productos</span><div class="acc"><button>{icono("filtro", 18)}Filtrar</button><button>Ordenar {icono("abajo", 16)}</button></div></div>
<div class="rejilla col">{"".join(_tarjeta(p, enlace) for p in PRODUCTOS)}</div><div style="height: 48px"></div></main>
{_ventajas()}{pie}</div>'''

    producto = f'''<div class="raiz">{cab}
<main class="contenedor"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a> / <a href="{enlace("coleccion")}">Cafeteras</a> / Cafetera Barista Pro</nav>
<div class="ficha"><div class="galeria"><div class="principal">{dibujo("cafetera", "#2b2f36", "#EFECE7", "Cafetera Barista Pro en negro", "1 / 1")}<span class="sellos">{_sellos([("-25 %", "rojo"), ("Más vendido", "")])}</span></div>
<div class="miniaturas"><a class="activa" href="{enlace("producto")}" aria-label="Foto 1">{dibujo("cafetera", "#2b2f36", "#EFECE7", "De frente", "1 / 1")}</a><a href="{enlace("producto")}" aria-label="Foto 2">{dibujo("cafetera", "#2b2f36", "#E6E2DB", "De lado", "1 / 1")}</a><a href="{enlace("producto")}" aria-label="Foto 3">{dibujo("cafetera", "#e6e2dc", "#ECE8E2", "En blanco", "1 / 1")}</a><a href="{enlace("producto")}" aria-label="Foto 4">{dibujo("cafetera", "#2b2f36", "#F3E9D9", "En la cocina", "1 / 1")}</a></div></div>
<div class="info"><span class="sello">{icono("reloj", 14, 2.2)}Oferta: termina en 02 d 14 h</span><h1>Cafetera Barista Pro</h1>
<div class="precios"><span class="precio-grande num">{euros(149)}</span><span class="tachado num">{euros(199)}</span><span class="ahorro">Ahorras {euros(50)}</span></div>
<p class="plazos">O 3 plazos de {euros(49.67)} sin intereses. Impuestos incluidos.</p>
<div class="urgencia"><b>{icono("reloj", 18, 2)}Quedan 6 en el almacén</b><div class="barra" aria-hidden="true"><i style="width: 18%"></i></div></div>
<div class="etq">Color: Negro</div>
<div class="opciones"><button class="opcion" aria-pressed="true"><i style="background: #2b2f36"></i>Negro</button><button class="opcion" aria-pressed="false"><i style="background: #e6e2dc"></i>Blanco</button></div>
<div class="comprar"><div class="cantidad"><button aria-label="Una menos">{icono("menos", 18)}</button><span class="num">1</span><button aria-label="Una más">{icono("mas", 18)}</button></div><a class="boton acento" href="{enlace("carrito")}">{icono("carro", 20)}Añadir al carrito</a></div>
<a class="boton negro ancho" href="{enlace("carrito")}">Comprar ya</a>
<div class="confianza"><span>{icono("camion")}Sale hoy si pides antes de las 14:00</span><span>{icono("volver")}30 días para devolverlo</span><span>{icono("escudo")}3 años de garantía</span></div>
<ul class="lista-ok"><li>{icono("ok", 18, 2.2)}15 bares de presión: crema de bar en cada taza.</li><li>{icono("ok", 18, 2.2)}Vaporizador para leche: capuchinos y lattes en casa.</li><li>{icono("ok", 18, 2.2)}Depósito de 1,5 litros, que se saca para llenarlo.</li></ul></div></div>
<section class="seccion" style="padding-top: 8px"><div class="titulo-sec"><h2>Se compran juntos</h2></div><div class="rejilla cuatro">{"".join(_tarjeta(p, enlace) for p in PRODUCTOS[1:5])}</div></section>
</main>{pie}</div>'''

    def _linea(p, cuantas):
        nombre, tipo, color, fondo, precio, antes, _ = p
        return (f'<div class="linea"><a class="min" href="{enlace("producto")}">{dibujo(tipo, color, fondo, nombre, "1 / 1")}</a><div>'
                f'<div style="display: flex; justify-content: space-between; gap: 10px; align-items: center"><a class="nombre" href="{enlace("producto")}">{nombre}</a><b class="num">{euros(precio)}</b></div>'
                f'{f"<div class=\"tachado num\" style=\"text-align: right; font-size: 14px\">{euros(antes)}</div>" if antes else ""}'
                f'<div class="abajo"><div class="cantidad"><button aria-label="Una menos">{icono("menos", 16)}</button><span class="num">{cuantas}</span><button aria-label="Una más">{icono("mas", 16)}</button></div>'
                f'<button class="quitar">{icono("papelera", 18)}Quitar</button></div></div></div>')
    carrito = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="carro"><div><h1>Tu carrito (2)</h1>
<div class="envio-gratis" style="display: flex; gap: 10px; align-items: center; color: var(--bien)">{icono("camion", 22)}<span><b>Tienes el envío gratis.</b> <span style="color: var(--tinta)">Si pides antes de las 14:00, sale hoy.</span></span></div>
{_linea(PRODUCTOS[0], 1)}{_linea(PRODUCTOS[1], 1)}
<div class="extra"><a class="min" href="{enlace("producto")}">{dibujo("lampara", "#e0aa3e", "#F4EFE4", "Lámpara Nido", "1 / 1")}</a><div><b style="display: block; line-height: 1.25">Añade la Lámpara Nido</b><span style="color: var(--apagado); font-size: 14px; display: block; line-height: 1.35">{euros(34.90)} · se suele llevar con la cafetera</span></div><a class="boton negro" href="{enlace("carrito")}">Añadir</a></div></div>
<aside class="resumen" aria-label="Resumen del pedido"><h2 style="font-size: 22px; letter-spacing: -.02em; margin: 0 0 14px">Resumen</h2>
<dl><dt>Productos</dt><dd class="num">{euros(248.90)}</dd><dt>Ahorras</dt><dd class="num" style="color: var(--acento)">-{euros(60)}</dd><dt>Envío en 24 h</dt><dd>Gratis</dd><dt class="total">Total</dt><dd class="total num">{euros(188.90)}</dd></dl>
<div class="cupon"><label class="vis" for="cupon">Código de descuento</label><input id="cupon" placeholder="Código de descuento"><button type="button">Aplicar</button></div>
<a class="boton acento ancho" href="{enlace("carrito")}">{icono("escudo", 20)}Pagar ahora</a>
<div class="pagos"><span>Tarjeta</span><span>Bizum</span><span>PayPal</span><span>Apple Pay</span></div></aside></div></main>{pie}</div>'''
    return {"portada": ("Voltio · Portada", portada), "coleccion": ("Voltio · Ofertas", coleccion),
            "producto": ("Voltio · Cafetera Barista Pro", producto), "carrito": ("Voltio · Tu carrito", carrito)}
