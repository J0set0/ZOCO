# Plantilla «Gran catálogo»: para tiendas con muchos productos. Buscador grande, menú de categorías, filtros y fichas densas.
# Tienda de ejemplo: Almacenes Mancha, de todo para la casa, el taller y el jardín.
from comun import icono, dibujo, euros

CLAVE, NOMBRE = "catalogo", "Gran catálogo"
FUENTES = "family=Manrope:wght@400;500;600;700;800"
TIENDA = "Almacenes Mancha"

CSS = """
body{background:#12306B}
.raiz{--fondo:#F3F5F8;--blanco:#FFFFFF;--tinta:#0F1B2D;--apagado:#53607A;--linea:#DCE1E8;--azul:#12306B;--azul-2:#1D4594;--amarillo:#FFC629;--bien:#13795B;--rojo:#B42318;
  background:var(--fondo);color:var(--tinta);font:400 15px/1.5 Manrope,system-ui,sans-serif}
.contenedor{max-width:1320px;margin:0 auto;padding:0 12px}
.util{display:none;background:var(--azul);color:#DCE5F7;font-size:13px}
.util .contenedor{display:flex;justify-content:space-between;align-items:center;min-height:44px}
.util nav{display:flex;gap:20px}
.util a{display:inline-flex;align-items:center;gap:6px;min-height:44px}
.cab{background:var(--blanco);border-bottom:1px solid var(--linea)}
.cab .contenedor{display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"menu logo iconos" "busca busca busca";align-items:center;gap:6px 8px;padding-top:6px;padding-bottom:10px}
.logo{grid-area:logo;display:inline-flex;align-items:center;gap:8px;font-weight:800;font-size:17px;letter-spacing:-.02em;color:var(--azul);min-height:44px;white-space:nowrap;min-width:0}
.logo i{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:8px;background:var(--amarillo);color:var(--azul);font-style:normal;font-size:15px;font-weight:800}
.boton-menu{grid-area:menu}
.buscar{grid-area:busca;display:flex;align-items:stretch;border:2px solid var(--azul);border-radius:10px;overflow:hidden;background:#fff;min-height:48px}
.buscar select{display:none;border:0;border-right:1px solid var(--linea);background:#F7F8FA;padding:0 10px;color:var(--tinta);font-size:14px}
.buscar input{flex:1;min-width:0;border:0;padding:0 12px;color:var(--tinta)}
.buscar button{border:0;background:var(--azul);color:#fff;width:52px;display:inline-flex;align-items:center;justify-content:center}
.iconos{grid-area:iconos;display:flex;align-items:center;gap:2px;justify-content:flex-end}
.cesta-total{display:inline-flex;align-items:center;gap:8px;min-height:44px;min-width:44px;padding:0 6px;border-radius:10px;font-weight:700;position:relative}
.cesta-total .globo{position:absolute;top:2px;left:22px;min-width:18px;height:18px;border-radius:9px;background:var(--amarillo);color:var(--tinta);font-size:11px;font-weight:800;line-height:18px;text-align:center;padding:0 4px}
.cesta-total .importe{display:none}
.texto-icono{display:none}
.menu-cat{display:none;background:var(--blanco);border-bottom:1px solid var(--linea)}
.menu-cat .contenedor{display:flex;align-items:center;gap:22px}
.todas{display:inline-flex;align-items:center;gap:10px;background:var(--azul);color:#fff;font-weight:700;min-height:48px;padding:0 18px;border-radius:0;white-space:nowrap}
.menu-cat a.cat{display:inline-flex;align-items:center;min-height:48px;font-weight:600;white-space:nowrap}
.menu-cat a.rojo{color:var(--rojo)}
.portada{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:12px 0}
.lateral{display:none;background:var(--blanco);border:1px solid var(--linea);border-radius:12px;padding:6px 0}
.lateral a{display:flex;justify-content:space-between;align-items:center;min-height:44px;padding:0 16px;font-weight:500}
.lateral a:hover{background:#F2F5FA}
.banner{border-radius:12px;overflow:hidden;background:var(--azul);color:#fff;display:grid;grid-template-columns:minmax(0,1fr) 40%;align-items:center;min-height:220px}
.banner .texto{padding:22px 18px}
.banner .etq{display:inline-block;background:var(--amarillo);color:var(--tinta);font-weight:800;font-size:12px;border-radius:6px;padding:3px 8px}
.banner h1{font-size:28px;line-height:1.05;letter-spacing:-.03em;margin:10px 0 8px;font-weight:800}
.banner p{color:#C9D6F2;margin:0 0 14px;font-size:14px}
.boton{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 20px;border-radius:10px;font-weight:700;border:0;white-space:nowrap}
.boton.amarillo{background:var(--amarillo);color:var(--tinta)}
.boton.azul{background:var(--azul);color:#fff}
.boton.borde{background:#fff;border:1px solid var(--linea);color:var(--tinta)}
.boton.ancho{width:100%}
.promos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.promo{background:var(--blanco);border:1px solid var(--linea);border-radius:12px;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr);}
.promo .t{padding:12px 14px}
.promo b{display:block;font-size:15px;line-height:1.25}
.promo span{color:var(--rojo);font-weight:700;font-size:14px}
.bloque{background:var(--blanco);border:1px solid var(--linea);border-radius:12px;padding:16px 12px;margin-bottom:12px}
.bloque .tit{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}
.bloque h2{font-size:20px;letter-spacing:-.02em;margin:0;font-weight:800;line-height:1.2}
.ver{display:inline-flex;align-items:center;gap:4px;min-height:44px;color:var(--azul-2);font-weight:700;white-space:nowrap}
.cats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 10px}
.cats a{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;font-size:13px;font-weight:600;line-height:1.2;overflow-wrap:normal}
.cats .redondo{width:100%;max-width:120px;aspect-ratio:1;border-radius:50%;overflow:hidden;background:#EEF2F8}
.rejilla{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.tarjeta{display:flex;flex-direction:column;background:var(--blanco);border:1px solid var(--linea);border-radius:10px;overflow:hidden;position:relative}
.tarjeta .dto{position:absolute;top:8px;left:8px;background:var(--rojo);color:#fff;font-weight:800;font-size:12px;border-radius:5px;padding:2px 7px}
.tarjeta .c{padding:10px;display:flex;flex-direction:column;gap:3px;flex:1}
.tarjeta .marca{color:var(--apagado);font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em}
.tarjeta .nombre{font-weight:600;line-height:22px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:44px;max-height:44px}
.tarjeta .precios{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;margin-top:2px}
.tarjeta .precio{font-weight:800;font-size:18px;color:var(--azul)}
.tarjeta .precio.rojo{color:var(--rojo)}
.tarjeta .tachado{color:#6B768A;text-decoration:line-through;font-size:13px}
.tarjeta .stock{display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--bien);font-weight:600}
.tarjeta .stock i{width:8px;height:8px;border-radius:50%;background:var(--bien)}
.tarjeta .pie-t{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:auto;padding-top:6px}
.tarjeta .envio{font-size:12px;color:var(--apagado)}
.tarjeta .add{width:44px;height:44px;border-radius:10px;background:var(--amarillo);color:var(--tinta);display:inline-flex;align-items:center;justify-content:center;flex:none}
.marcas{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.marcas span{display:flex;align-items:center;justify-content:center;min-height:56px;border:1px solid var(--linea);border-radius:10px;font-weight:800;color:#5B6680;letter-spacing:.02em;font-size:14px;text-align:center;padding:0 6px}
.ventajas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:12px}
.ventajas div{display:flex;gap:10px;align-items:center;background:var(--blanco);border:1px solid var(--linea);border-radius:12px;padding:12px;font-size:13px;line-height:1.25}
.ventajas svg{color:var(--azul)}
.ventajas b{display:block;font-size:14px}
.pie{background:var(--azul);color:#C9D6F2;padding:36px 12px 24px;font-size:14px}
.pie .cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;max-width:1272px;margin:0 auto 24px}
.pie h3{color:#fff;font-size:15px;margin:0 0 4px}
.pie a{display:flex;align-items:center;min-height:44px}
.pie .fin{max-width:1272px;margin:0 auto;border-top:1px solid #2A4A86;padding-top:16px}
.migas{font-size:13px;color:var(--apagado);display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:10px 0}
.migas a{color:var(--azul-2);font-weight:600;min-height:44px;display:inline-flex;align-items:center}
.col{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;padding-bottom:24px}
.filtros{display:none;background:var(--blanco);border:1px solid var(--linea);border-radius:12px;padding:6px 16px 16px;align-self:start}
.filtros h3{font-size:14px;margin:14px 0 4px;font-weight:800}
.casilla{display:flex;align-items:center;gap:10px;min-height:40px;font-size:14px}
.casilla input{width:18px;height:18px;accent-color:var(--azul);flex:none}
.casilla em{font-style:normal;color:var(--apagado);margin-left:auto;font-size:13px}
.rango{display:grid;grid-template-columns:1fr auto 1fr;gap:6px;align-items:center}
.rango input{width:100%;min-width:0;height:44px;border:1px solid var(--linea);border-radius:8px;padding:0 10px}
.cab-col h1{font-size:26px;letter-spacing:-.03em;margin:0;font-weight:800;line-height:1.15}
.cab-col p{color:var(--apagado);margin:2px 0 0}
.barra-col{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:12px 0}
.barra-col button,.barra-col select{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;border:1px solid var(--linea);border-radius:10px;background:#fff;font-weight:700;font-size:14px;color:var(--tinta)}
.activos{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
.activos span{display:inline-flex;align-items:center;gap:0;background:#E6ECF7;color:var(--azul);font-weight:700;font-size:13px;border-radius:999px;padding:0 0 0 14px;min-height:44px}
.activos button{width:44px;height:44px;border:0;background:none;color:var(--azul);display:inline-flex;align-items:center;justify-content:center}
.paginas{display:flex;justify-content:center;gap:6px;margin:20px 0 8px;flex-wrap:wrap}
.paginas a{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;border-radius:10px;border:1px solid var(--linea);background:#fff;font-weight:700;padding:0 12px}
.paginas a.activa{background:var(--azul);color:#fff;border-color:var(--azul)}
.ficha{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;margin-bottom:12px}
.ficha .caja{background:var(--blanco);border:1px solid var(--linea);border-radius:12px;padding:14px}
.galeria .principal{border-radius:10px;overflow:hidden;position:relative}
.miniaturas{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-top:8px}
.miniaturas a{border-radius:8px;overflow:hidden;border:2px solid transparent;display:block}
.miniaturas a.activa{border-color:var(--azul)}
.ficha h1{font-size:24px;line-height:1.2;letter-spacing:-.02em;margin:4px 0 6px;font-weight:800}
.ref{color:var(--apagado);font-size:13px}
.precio-ficha{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:12px 0 2px}
.precio-ficha b{font-size:32px;color:var(--rojo);letter-spacing:-.02em;font-weight:800}
.precio-ficha s{color:#6B768A;font-size:16px}
.precio-ficha span{background:var(--rojo);color:#fff;font-weight:800;font-size:13px;border-radius:5px;padding:2px 7px}
.disponible{display:grid;gap:8px;margin:14px 0;padding:12px;border-radius:10px;background:#F3F7F5;font-size:14px}
.disponible div{display:flex;gap:10px;align-items:flex-start}
.disponible svg{color:var(--bien);margin-top:1px}
.comprar{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;margin:12px 0}
.cantidad{display:inline-flex;align-items:center;border:1px solid var(--linea);border-radius:10px;height:48px;background:#fff}
.cantidad button{width:44px;height:46px;border:0;background:none;display:inline-flex;align-items:center;justify-content:center}
.cantidad span{min-width:24px;text-align:center;font-weight:700}
.datos{width:100%;border-collapse:collapse;font-size:14px}
.datos th,.datos td{text-align:left;padding:10px 8px;border-bottom:1px solid var(--linea);vertical-align:top}
.datos th{color:var(--apagado);font-weight:600;width:44%}
.carro{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding-bottom:24px}
.carro h1{font-size:26px;letter-spacing:-.03em;margin:4px 0 12px;font-weight:800}
.linea{display:grid;grid-template-columns:80px minmax(0,1fr);gap:12px;padding:14px 0;border-bottom:1px solid var(--linea)}
.linea:last-child{border-bottom:0}
.linea .min{border-radius:8px;overflow:hidden;display:block}
.linea .nombre{font-weight:700;line-height:1.3;display:flex;align-items:center;min-height:44px}
.linea .abajo{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:8px}
.quitar{display:inline-flex;align-items:center;gap:6px;min-height:44px;background:none;border:0;color:var(--apagado);font-size:13px;font-weight:600}
.resumen dl{display:grid;grid-template-columns:1fr auto;gap:10px 0;margin:0 0 14px}
.resumen dd{margin:0;text-align:right}
.resumen .total{font-weight:800;font-size:20px;padding-top:12px;border-top:1px solid var(--linea)}
.entrega{display:grid;gap:8px;margin-bottom:14px}
.entrega label{display:flex;gap:10px;align-items:center;border:1px solid var(--linea);border-radius:10px;padding:10px 12px;min-height:56px;font-size:14px;line-height:1.3}
.entrega input{width:18px;height:18px;accent-color:var(--azul);flex:none}
.entrega label.elegida{border:2px solid var(--azul);background:#F5F8FD}
.cupon{display:flex;gap:8px;margin-bottom:14px}
.cupon input{flex:1;min-width:0;border:1px solid var(--linea);border-radius:10px;padding:0 12px;height:46px}
@media (min-width:760px){
  .contenedor{padding:0 24px}
  .cab .contenedor{grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"logo busca iconos";gap:24px;padding-top:14px;padding-bottom:14px}
  .boton-menu{display:none}
  .buscar select{display:block}
  .cesta-total .importe{display:inline}
  .banner{min-height:300px}
  .banner .texto{padding:32px}
  .banner h1{font-size:40px}
  .promos{grid-template-columns:minmax(0,1fr);}
  .promo{grid-template-columns:120px minmax(0,1fr);align-items:center}
  .portada{grid-template-columns:minmax(0,1fr) 300px}
  .cats{grid-template-columns:repeat(6,minmax(0,1fr))}
  .rejilla{grid-template-columns:repeat(3,minmax(0,1fr))}
  .marcas{grid-template-columns:repeat(6,minmax(0,1fr))}
  .ventajas{grid-template-columns:repeat(4,minmax(0,1fr))}
  .pie{padding:44px 24px 24px}
  .pie .cols{grid-template-columns:repeat(4,minmax(0,1fr))}
  .ficha{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .ficha .caja.ancha{grid-column:1 / -1}
  .carro{grid-template-columns:minmax(0,1fr) 360px}
  .linea{grid-template-columns:96px minmax(0,1fr)}
  .bloque{padding:20px}
}
@media (min-width:1100px){
  .util,.menu-cat{display:block}
  .texto-icono{display:inline}
  .portada{grid-template-columns:260px minmax(0,1fr) 300px}
  .lateral{display:block}
  .rejilla.seis{grid-template-columns:repeat(6,minmax(0,1fr))}
  .col{grid-template-columns:260px minmax(0,1fr)}
  .filtros{display:block}
  .rejilla.cuatro{grid-template-columns:repeat(4,minmax(0,1fr))}
  .solo-movil,.barra-col .solo-movil{display:none}
  .ficha{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) 320px;grid-auto-flow:row dense}
  .ficha .caja.ancha{grid-column:1 / 3}
}
"""

P = [  # nombre, marca, dibujo, color, fondo, precio, antes
    ("Taladro percutor 18 V con dos baterías", "Mancha Pro", "taladro", "#f2b705", "#F4F2EC", 89.90, 109.90),
    ("Maceta de barro cocido 30 cm", "Huerta", "maceta", "#c0643c", "#F1EEE8", 12.95, None),
    ("Silla nórdica de madera de haya", "Casa Lúa", "silla", "#e4ddcf", "#EEF0F3", 49.00, 59.00),
    ("Cazo de acero inoxidable 18 cm", "Cocinova", "cazo", "#9aa3ad", "#F2F3F5", 19.90, None),
    ("Flexo de estudio LED regulable", "Luzia", "lampara", "#1f6f78", "#EEF3F3", 24.90, 29.90),
    ("Hervidor eléctrico 1,7 litros", "Cocinova", "hervidor", "#d4d4d4", "#F3F3F3", 22.90, None),
    ("Altavoz bluetooth resistente al agua", "Sonar", "altavoz", "#c2410c", "#F6EFEA", 29.90, 39.90),
    ("Auriculares inalámbricos con micrófono", "Sonar", "auriculares", "#111827", "#EEF0F4", 34.90, None),
    ("Tostadora de dos ranuras anchas", "Cocinova", "tostadora", "#e5e7eb", "#F2F2F2", 27.50, None),
    ("Maceta colgante de cerámica", "Huerta", "maceta", "#4b7f6a", "#EEF3F0", 8.95, None),
    ("Taladro sin cable 12 V compacto", "Mancha Pro", "taladro", "#16a34a", "#EFF4F0", 59.90, 69.90),
    ("Silla plegable de exterior", "Casa Lúa", "silla", "#374151", "#F0F1F3", 19.90, None),
]

def _dto(p):
    return f'<span class="dto">-{round((1 - p[5] / p[6]) * 100)} %</span>' if p[6] else ""

def _tarjeta(p, enlace):
    nombre, marca, tipo, color, fondo, precio, antes = p
    precios = (f'<span class="precio rojo num">{euros(precio)}</span><span class="tachado num">{euros(antes)}</span>' if antes
               else f'<span class="precio num">{euros(precio)}</span>')
    return (f'<article class="tarjeta"><a href="{enlace("producto")}" style="display: block">{dibujo(tipo, color, fondo, nombre, "1 / 1")}</a>{_dto(p)}'
            f'<div class="c"><span class="marca">{marca}</span><a class="nombre" href="{enlace("producto")}">{nombre}</a>'
            f'<div class="precios">{precios}</div><span class="stock"><i></i>En stock</span>'
            f'<div class="pie-t"><span class="envio">Envío en 24 h</span><a class="add" href="{enlace("carrito")}" aria-label="Añadir {nombre} al carrito">{icono("carro", 20, 1.8)}</a></div></div></article>')

def _cabecera(enlace):
    return f'''<div class="util"><div class="contenedor"><span>Envío gratis desde 39 € · Recogida en tienda en 2 horas</span>
<nav aria-label="Ayuda"><a href="{enlace("portada")}">{icono("tienda", 16)}Tiendas</a><a href="{enlace("portada")}">{icono("camion", 16)}Seguir mi pedido</a><a href="{enlace("portada")}">{icono("ayuda", 16)}Ayuda</a></nav></div></div>
<header class="cab"><div class="contenedor">
<button class="icono-btn boton-menu" aria-label="Abrir las categorías">{icono("menu")}</button>
<a class="logo" href="{enlace("portada")}"><i>A</i>Almacenes Mancha</a>
<form class="buscar" role="search"><label class="vis" for="busca-cat">Buscar</label><select aria-label="Buscar en"><option>Todo</option><option>Herramientas</option><option>Cocina</option></select><input id="busca-cat" type="search" placeholder="Busca entre 12.000 productos"><button type="button" aria-label="Buscar">{icono("buscar", 22, 2)}</button></form>
<div class="iconos"><a class="icono-btn" href="{enlace("portada")}" aria-label="Tu cuenta">{icono("cuenta")}</a>
<a class="cesta-total" href="{enlace("carrito")}" aria-label="Tu carrito: 3 productos, {euros(135.70)}">{icono("carro", 24)}<span class="globo">3</span><span class="importe num">{euros(135.70)}</span></a></div>
</div></header>
<nav class="menu-cat" aria-label="Categorías"><div class="contenedor"><a class="todas" href="{enlace("coleccion")}">{icono("menu", 20)}Todas las categorías</a>
<a class="cat" href="{enlace("coleccion")}">Herramientas</a><a class="cat" href="{enlace("coleccion")}">Cocina</a><a class="cat" href="{enlace("coleccion")}">Jardín</a><a class="cat" href="{enlace("coleccion")}">Muebles</a><a class="cat" href="{enlace("coleccion")}">Iluminación</a><a class="cat" href="{enlace("coleccion")}">Sonido</a><a class="cat rojo" href="{enlace("coleccion")}">Ofertas</a></div></nav>'''

def _ventajas():
    return f'''<div class="ventajas"><div>{icono("camion", 26)}<span><b>Envío en 24 h</b>Gratis desde 39 €</span></div><div>{icono("tienda", 26)}<span><b>Recoge en tienda</b>En 2 horas, gratis</span></div>
<div>{icono("volver", 26)}<span><b>Devolución</b>30 días sin preguntas</span></div><div>{icono("tarjeta", 26)}<span><b>Paga como quieras</b>Tarjeta, Bizum o a plazos</span></div></div>'''

def _pie(enlace):
    return f'''<footer class="pie"><div class="cols">
<div><h3>Categorías</h3><a href="{enlace("coleccion")}">Herramientas</a><a href="{enlace("coleccion")}">Cocina</a><a href="{enlace("coleccion")}">Jardín</a><a href="{enlace("coleccion")}">Muebles</a></div>
<div><h3>Ayuda</h3><a href="{enlace("portada")}">Seguir mi pedido</a><a href="{enlace("portada")}">Envíos y recogida</a><a href="{enlace("portada")}">Devoluciones</a></div>
<div><h3>Empresa</h3><a href="{enlace("portada")}">Nuestras tiendas</a><a href="{enlace("portada")}">Trabaja con nosotros</a></div>
<div><h3>Contacto</h3><a href="{enlace("portada")}">926 000 000</a><a href="{enlace("portada")}">Escríbenos</a></div>
</div><div class="fin">© 2026 Almacenes Mancha · Tienda de ejemplo hecha con ZOCO</div></footer>'''

def construir(enlace):
    cab, pie = _cabecera(enlace), _pie(enlace)
    cats = [("Herramientas", "taladro", "#f2b705"), ("Cocina", "cazo", "#9aa3ad"), ("Jardín", "maceta", "#c0643c"), ("Muebles", "silla", "#c9b79a"),
            ("Iluminación", "lampara", "#1f6f78"), ("Sonido", "altavoz", "#c2410c"), ("Pequeño electro", "tostadora", "#d4d4d4"), ("Auriculares", "auriculares", "#111827")]
    lateral = "".join(f'<a href="{enlace("coleccion")}">{n}{icono("flecha", 16)}</a>' for n, *_ in cats)
    portada = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="portada">
<nav class="lateral" aria-label="Categorías">{lateral}</nav>
<section class="banner"><div class="texto"><span class="etq">Hasta el domingo</span><h1>Semana del taller: hasta un 30 % menos</h1><p>Taladros, sierras y todo lo de bricolaje.</p><a class="boton amarillo" href="{enlace("coleccion")}">Ver las ofertas</a></div>
{dibujo("taladro", "#f2b705", "#12306B", "Taladro percutor", "1 / 1", "xMidYMid meet")}</section>
<div class="promos"><a class="promo" href="{enlace("coleccion")}">{dibujo("maceta", "#c0643c", "#F1EEE8", "Macetas", "1 / 1")}<div class="t"><b>Todo para el jardín</b><span>Desde {euros(4.95)}</span></div></a>
<a class="promo" href="{enlace("coleccion")}">{dibujo("silla", "#e4ddcf", "#EEF0F3", "Sillas", "1 / 1")}<div class="t"><b>Muebles de exterior</b><span>-20 % en sillas</span></div></a></div>
</div>
{_ventajas()}
<section class="bloque"><div class="tit"><h2>Compra por categoría</h2></div><div class="cats">{"".join(f'<a href="{enlace("coleccion")}"><span class="redondo">{dibujo(t, c, "#EEF2F8", n, "1 / 1")}</span>{n}</a>' for n, t, c in cats[:6])}</div></section>
<section class="bloque"><div class="tit"><h2>Ofertas del día</h2><a class="ver" href="{enlace("coleccion")}">Ver todas {icono("flecha", 16)}</a></div><div class="rejilla seis">{"".join(_tarjeta(p, enlace) for p in [P[0], P[2], P[4], P[6], P[10], P[1]])}</div></section>
<section class="bloque"><div class="tit"><h2>Lo más vendido en cocina</h2><a class="ver" href="{enlace("coleccion")}">Ver todo {icono("flecha", 16)}</a></div><div class="rejilla seis">{"".join(_tarjeta(p, enlace) for p in [P[3], P[5], P[8], P[7], P[9], P[11]])}</div></section>
<section class="bloque"><div class="tit"><h2>Marcas que trabajamos</h2></div><div class="marcas"><span>MANCHA PRO</span><span>COCINOVA</span><span>HUERTA</span><span>CASA LÚA</span><span>LUZIA</span><span>SONAR</span></div></section>
</main>{pie}</div>'''

    filtros = f'''<aside class="filtros" aria-label="Filtros"><h3>Categoría</h3>
<label class="casilla"><input type="checkbox" checked>Herramientas<em>64</em></label><label class="casilla"><input type="checkbox">Cocina<em>52</em></label><label class="casilla"><input type="checkbox">Jardín<em>41</em></label><label class="casilla"><input type="checkbox">Muebles<em>38</em></label><label class="casilla"><input type="checkbox">Iluminación<em>29</em></label>
<h3>Precio</h3><div class="rango"><label class="vis" for="pmin">Desde</label><input id="pmin" inputmode="numeric" value="0 €"><span>–</span><label class="vis" for="pmax">Hasta</label><input id="pmax" inputmode="numeric" value="150 €"></div>
<h3>Marca</h3><label class="casilla"><input type="checkbox" checked>Mancha Pro<em>31</em></label><label class="casilla"><input type="checkbox">Cocinova<em>27</em></label><label class="casilla"><input type="checkbox">Huerta<em>19</em></label>
<h3>Disponibilidad</h3><label class="casilla"><input type="checkbox">En stock online<em>212</em></label><label class="casilla"><input type="checkbox">Recoger hoy en tienda<em>148</em></label></aside>'''
    coleccion = f'''<div class="raiz">{cab}
<main class="contenedor"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a>/<span>Casa y bricolaje</span></nav>
<div class="col">{filtros}<div>
<div class="cab-col"><h1>Casa y bricolaje</h1><p class="num">248 productos</p></div>
<div class="barra-col"><button class="solo-movil">{icono("filtro", 18)}Filtros (2)</button><span style="flex: 1"></span><label class="vis" for="orden">Ordenar</label><select id="orden"><option>Más vendidos</option><option>Precio más bajo</option><option>Novedades</option></select></div>
<div class="activos"><span>Herramientas<button aria-label="Quitar el filtro Herramientas">{icono("cerrar", 16, 2)}</button></span><span>Mancha Pro<button aria-label="Quitar el filtro Mancha Pro">{icono("cerrar", 16, 2)}</button></span></div>
<div class="rejilla cuatro">{"".join(_tarjeta(p, enlace) for p in P)}</div>
<nav class="paginas" aria-label="Páginas"><a class="activa" href="{enlace("coleccion")}" aria-current="page">1</a><a href="{enlace("coleccion")}">2</a><a href="{enlace("coleccion")}">3</a><a href="{enlace("coleccion")}">21</a><a href="{enlace("coleccion")}">Siguiente</a></nav>
</div></div></main>{pie}</div>'''

    producto = f'''<div class="raiz">{cab}
<main class="contenedor"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a>/<a href="{enlace("coleccion")}">Herramientas</a>/<span>Taladros</span></nav>
<div class="ficha"><div class="caja galeria"><div class="principal">{dibujo("taladro", "#f2b705", "#F4F2EC", "Taladro percutor 18 V", "1 / 1")}</div>
<div class="miniaturas">{"".join(f'<a class="{"activa" if i == 0 else ""}" href="{enlace("producto")}" aria-label="Foto {i + 1}">{dibujo(t, c, f, "Foto del taladro", "1 / 1")}</a>' for i, (t, c, f) in enumerate([("taladro", "#f2b705", "#F4F2EC"), ("taladro", "#f2b705", "#E9EDF3"), ("taladro", "#2b2f36", "#F4F2EC"), ("taladro", "#f2b705", "#FFF6D6"), ("taladro", "#16a34a", "#EFF4F0")]))}</div></div>
<div class="caja"><span class="marca" style="color: var(--apagado); font-weight: 700; font-size: 13px">MANCHA PRO</span><h1>Taladro percutor 18 V con dos baterías</h1><div class="ref">Ref. 204517 · Código de barras 8410000204517</div>
<div class="precio-ficha"><b class="num">{euros(89.90)}</b><s class="num">{euros(109.90)}</s><span>-18 %</span></div><div class="ref">IVA incluido</div>
<div class="disponible"><div>{icono("ok", 18, 2.2)}<span><b>En stock online.</b> Pide antes de las 18:00 y te llega mañana.</span></div><div>{icono("tienda", 18)}<span><b>Recógelo hoy</b> en Valdepeñas: 5 unidades.</span></div></div>
<div class="comprar"><div class="cantidad"><button aria-label="Una menos">{icono("menos", 18)}</button><span class="num">1</span><button aria-label="Una más">{icono("mas", 18)}</button></div><a class="boton amarillo" href="{enlace("carrito")}">{icono("carro", 20)}Añadir al carrito</a></div>
<a class="boton borde ancho" href="{enlace("producto")}">{icono("corazon", 18)}Guardar en mi lista</a></div>
<div class="caja ancha"><h2 style="font-size: 18px; margin: 0 0 8px">Características</h2><table class="datos"><tbody>
<tr><th scope="row">Voltaje</th><td>18 V</td></tr><tr><th scope="row">Baterías</th><td>2 de 2,0 Ah, con cargador</td></tr><tr><th scope="row">Velocidad</th><td>0 a 1.600 vueltas por minuto</td></tr><tr><th scope="row">Percusión</th><td>Sí, para hormigón y ladrillo</td></tr><tr><th scope="row">Peso</th><td>1,6 kg con batería</td></tr><tr><th scope="row">Garantía</th><td>3 años</td></tr></tbody></table></div>
<div class="caja"><h2 style="font-size: 18px; margin: 0 0 4px">Suele comprarse con</h2>
{"".join(f'<div class="linea"><a class="min" href="{enlace("producto")}">{dibujo(p[2], p[3], p[4], p[0], "1 / 1")}</a><div><a class="nombre" href="{enlace("producto")}">{p[0]}</a><div class="abajo"><b class="num" style="color: var(--azul)">{euros(p[5])}</b><a class="add" style="width: 44px; height: 44px; border-radius: 10px; background: var(--amarillo); display: inline-flex; align-items: center; justify-content: center" href="{enlace("carrito")}" aria-label="Añadir {p[0]}">{icono("carro", 20)}</a></div></div></div>' for p in [P[10], P[4]])}</div>
</div>
<section class="bloque"><div class="tit"><h2>Otros taladros</h2><a class="ver" href="{enlace("coleccion")}">Ver todos {icono("flecha", 16)}</a></div><div class="rejilla seis">{"".join(_tarjeta(p, enlace) for p in [P[10], P[0], P[6], P[4], P[2], P[1]])}</div></section>
</main>{pie}</div>'''

    def _linea(p, n):
        return (f'<div class="linea"><a class="min" href="{enlace("producto")}">{dibujo(p[2], p[3], p[4], p[0], "1 / 1")}</a><div>'
                f'<a class="nombre" href="{enlace("producto")}">{p[0]}</a><div class="ref">{p[1]} · <span style="color: var(--bien); font-weight: 600">En stock</span></div>'
                f'<div class="abajo"><div class="cantidad"><button aria-label="Una menos">{icono("menos", 16)}</button><span class="num">{n}</span><button aria-label="Una más">{icono("mas", 16)}</button></div>'
                f'<b class="num" style="font-size: 18px">{euros(p[5] * n)}</b></div><button class="quitar">{icono("papelera", 16)}Quitar</button></div></div>')
    carrito = f'''<div class="raiz">{cab}
<main class="contenedor"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a>/<span>Carrito</span></nav>
<div class="carro"><div class="bloque" style="margin: 0"><h1>Tu carrito (3 productos)</h1>
{_linea(P[0], 1)}{_linea(P[1], 2)}{_linea(P[3], 1)}</div>
<aside class="bloque resumen" style="margin: 0; align-self: start" aria-label="Resumen del pedido"><h2 style="margin-bottom: 12px">Resumen</h2>
<div class="entrega"><label class="elegida"><input type="radio" name="entrega" checked><span><b>Envío a casa</b><br>Mañana, gratis desde 39 €</span></label><label><input type="radio" name="entrega"><span><b>Recoger en tienda</b><br>Hoy en Valdepeñas, gratis</span></label></div>
<dl><dt>Productos (4 unidades)</dt><dd class="num">{euros(155.70)}</dd><dt>Descuentos</dt><dd class="num" style="color: var(--rojo)">-{euros(20.00)}</dd><dt>Envío</dt><dd>Gratis</dd><dt class="total">Total</dt><dd class="total num">{euros(135.70)}</dd></dl>
<div class="cupon"><label class="vis" for="cupon-c">Código de descuento</label><input id="cupon-c" placeholder="Código de descuento"><button class="boton borde" type="button" style="min-height: 46px">Aplicar</button></div>
<a class="boton azul ancho" href="{enlace("carrito")}">Tramitar pedido</a><p class="ref" style="text-align: center; margin: 10px 0 0">IVA incluido. Pago seguro.</p></aside></div>
{_ventajas()}</main>{pie}</div>'''
    return {"portada": ("Almacenes Mancha · Portada", portada), "coleccion": ("Almacenes Mancha · Casa y bricolaje", coleccion),
            "producto": ("Almacenes Mancha · Taladro percutor", producto), "carrito": ("Almacenes Mancha · Carrito", carrito)}
