# Plantilla «Tecnología»: limpia, con datos técnicos a la vista, configurador y tabla para comparar modelos.
# Tienda de ejemplo: Núcleo, electrónica de consumo.
from comun import icono, dibujo, euros

CLAVE, NOMBRE = "tecno", "Tecnología"
FUENTES = "family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600"
TIENDA = "Núcleo"

CSS = """
body{background:#0B1220}
.raiz{--fondo:#F5F7FB;--sup:#FFFFFF;--tinta:#0B1220;--apagado:#4B5568;--linea:#DFE4EE;--azul:#2B5BFF;--azul-o:#1E44D6;--noche:#0B1220;--bien:#0F7A4F;
  background:var(--fondo);color:var(--tinta);font:400 15px/1.55 Inter,system-ui,sans-serif}
.tit{font-family:'Space Grotesk',Inter,sans-serif;font-weight:700;letter-spacing:-.025em}
.contenedor{max-width:1280px;margin:0 auto;padding:0 16px}
.cab{background:var(--sup);border-bottom:1px solid var(--linea)}
.cab .contenedor{display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"menu logo iconos" "busca busca busca";gap:6px 8px;align-items:center;padding-top:6px;padding-bottom:10px}
.boton-menu{grid-area:menu}
.logo{grid-area:logo;display:inline-flex;align-items:center;gap:8px;font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:22px;letter-spacing:-.03em;min-height:44px}
.logo i{width:22px;height:22px;border-radius:6px;background:var(--azul);position:relative}
.logo i::after{content:"";position:absolute;inset:7px;border-radius:2px;background:#fff}
.buscar{grid-area:busca;display:flex;align-items:center;gap:8px;background:var(--fondo);border:1px solid var(--linea);border-radius:12px;padding:0 4px 0 14px;min-height:48px}
.buscar input{flex:1;min-width:0;border:0;background:transparent;color:var(--tinta);height:46px}
.iconos{grid-area:iconos;display:flex;justify-content:flex-end}
.globo{position:absolute;top:4px;right:2px;min-width:18px;height:18px;border-radius:9px;background:var(--azul);color:#fff;font-size:11px;font-weight:600;line-height:18px;text-align:center;padding:0 4px}
.nav{display:none;background:var(--sup);border-bottom:1px solid var(--linea)}
.nav .contenedor{display:flex;gap:6px}
.nav a{display:inline-flex;align-items:center;min-height:46px;padding:0 12px;font-weight:500;color:var(--apagado)}
.nav a.activo{color:var(--tinta);box-shadow:inset 0 -2px 0 var(--azul)}
.solo-ord{display:none}
.heroe{background:var(--noche);color:#fff}
.heroe .contenedor{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;padding-top:28px;padding-bottom:36px;align-items:center}
.nuevo{display:inline-flex;align-items:center;gap:8px;color:#9DB4FF;font-weight:600;font-size:14px}
.heroe h1{font-size:44px;line-height:1.02;margin:10px 0 14px}
.datos{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px}
.datos span{border:1px solid rgba(255,255,255,.22);border-radius:8px;padding:5px 10px;font-size:13.5px;font-weight:500}
.desde{font-size:15px;color:#C9D3EA;margin-bottom:18px}
.desde b{font-size:28px;color:#fff;font-family:'Space Grotesk',sans-serif}
.botones{display:flex;gap:10px;flex-wrap:wrap}
.boton{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 22px;border-radius:12px;font-weight:600;white-space:nowrap;border:1.5px solid transparent}
.boton.azul{background:var(--azul);color:#fff}
.boton.blanco{border-color:rgba(255,255,255,.45);color:#fff}
.boton.borde{border-color:var(--linea);background:var(--sup);color:var(--tinta)}
.boton.ancho{width:100%}
.heroe .foto{border-radius:20px;overflow:hidden}
.seccion{padding-top:44px}
.titulo-sec{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:16px}
.titulo-sec h2{font-size:28px;margin:0;line-height:1.1}
.ver{display:inline-flex;align-items:center;gap:6px;min-height:44px;font-weight:600;color:var(--azul);white-space:nowrap}
.cats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.cats a{display:flex;flex-direction:column;align-items:center;gap:6px;background:var(--sup);border:1px solid var(--linea);border-radius:16px;padding:10px 8px 12px;font-weight:600;font-size:13.5px;text-align:center;line-height:1.2}
.cats .f{width:100%;max-width:120px}
.rejilla{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.tarjeta{display:flex;flex-direction:column;background:var(--sup);border:1px solid var(--linea);border-radius:16px;overflow:hidden}
.tarjeta .foto{display:block;position:relative}
.tarjeta .sello{position:absolute;top:10px;left:10px;background:var(--azul);color:#fff;font-weight:600;font-size:12px;border-radius:6px;padding:2px 8px}
.tarjeta .c{padding:12px;display:flex;flex-direction:column;gap:6px;flex:1}
.tarjeta .nombre{font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:16px;line-height:1.25;display:flex;align-items:center;min-height:44px}
.chips-d{display:flex;flex-wrap:wrap;gap:4px}
.chips-d span{background:var(--fondo);border:1px solid var(--linea);border-radius:6px;padding:1px 7px;font-size:12px;color:var(--apagado)}
.tarjeta .precios{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-top:auto}
.tarjeta .precio{font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:19px}
.tarjeta .tachado{color:#6B7486;text-decoration:line-through;font-size:13px}
.comparar{display:flex;align-items:center;gap:8px;min-height:44px;font-size:13px;color:var(--apagado);border-top:1px solid var(--linea);margin-top:4px}
.comparar input{width:18px;height:18px;accent-color:var(--azul)}
.tabla-caja{background:var(--sup);border:1px solid var(--linea);border-radius:16px;overflow-x:auto}
.tabla{width:100%;border-collapse:collapse;min-width:520px;font-size:14px}
.tabla.ficha-t{min-width:0}
.tabla th,.tabla td{padding:12px 14px;border-bottom:1px solid var(--linea);text-align:left;vertical-align:middle}
.tabla thead th{font-family:'Space Grotesk',sans-serif;font-size:16px}
.tabla tbody th{color:var(--apagado);font-weight:500;width:28%}
.tabla tr:last-child td,.tabla tr:last-child th{border-bottom:0}
.servicios{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.servicios div{display:flex;gap:10px;align-items:center;background:var(--sup);border:1px solid var(--linea);border-radius:14px;padding:12px;font-size:13px;line-height:1.3}
.servicios svg{color:var(--azul)}
.servicios b{display:block;font-size:14px}
.pie{margin-top:56px;background:var(--noche);color:#B8C2D8;padding:40px 16px 24px;font-size:14px}
.pie .cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;max-width:1216px;margin:0 auto}
.pie h3{color:#fff;font-size:15px;margin:0 0 4px}
.pie a{display:flex;align-items:center;min-height:44px}
.pie .fin{max-width:1216px;margin:24px auto 0;padding-top:16px;border-top:1px solid #1F2A40;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
.migas{font-size:13px;color:var(--apagado)}
.migas a{display:inline-flex;align-items:center;min-height:44px;color:var(--azul)}
.col{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.filtros{display:none;background:var(--sup);border:1px solid var(--linea);border-radius:16px;padding:6px 16px 16px;align-self:start}
.filtros h3{font-size:14px;margin:14px 0 4px;font-family:'Space Grotesk',sans-serif}
.casilla{display:flex;align-items:center;gap:10px;min-height:40px;font-size:14px}
.casilla input{width:18px;height:18px;accent-color:var(--azul)}
.casilla em{font-style:normal;margin-left:auto;color:var(--apagado);font-size:13px}
.cab-col h1{font-size:34px;margin:0;line-height:1.05}
.cab-col p{color:var(--apagado);margin:6px 0 0}
.barra-col{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:14px 0}
.barra-col button{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--linea);background:var(--sup);font-weight:600;font-size:14px;color:var(--tinta);white-space:nowrap}
.barra-col .boton.azul{min-height:44px;padding:0 16px;font-size:14px;border:0}
.lista-d{list-style:none;padding:0;margin:0;display:grid;gap:3px;font-size:13px;color:var(--apagado)}
.lista-d li{display:flex;gap:6px;align-items:center}
.lista-d svg{color:var(--bien)}
.ficha{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;padding-bottom:8px}
.galeria .principal{background:var(--sup);border:1px solid var(--linea);border-radius:20px;overflow:hidden}
.miniaturas{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:8px}
.miniaturas a{display:block;border-radius:12px;overflow:hidden;border:2px solid transparent}
.miniaturas a.activa{border-color:var(--azul)}
.info h1{font-size:34px;margin:2px 0 8px;line-height:1.05}
.info .datos span{border-color:var(--linea);color:var(--apagado)}
.grupo{margin-bottom:14px}
.grupo .etq{font-weight:600;font-size:14px;margin-bottom:6px}
.opciones{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.opcion{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:56px;padding:8px 12px;border-radius:12px;border:1.5px solid var(--linea);background:var(--sup);text-align:left;color:var(--tinta)}
.opcion b{font-weight:600}
.opcion span{font-size:12.5px;color:var(--apagado)}
.opcion[aria-pressed=true]{border-color:var(--azul);box-shadow:0 0 0 1px var(--azul)}
.colores{display:flex;gap:10px}
.colores button{width:44px;height:44px;border-radius:50%;border:2px solid transparent;padding:4px;background:none}
.colores button i{display:block;width:100%;height:100%;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}
.colores button[aria-pressed=true]{border-color:var(--azul)}
.precio-ficha{background:var(--sup);border:1px solid var(--linea);border-radius:16px;padding:16px;margin:6px 0 14px}
.precio-ficha .p{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.precio-ficha b{font-family:'Space Grotesk',sans-serif;font-size:32px}
.precio-ficha s{color:#6B7486}
.precio-ficha .plazos{color:var(--apagado);font-size:14px;margin:2px 0 12px}
.entrega{display:grid;gap:6px;margin-top:12px;font-size:14px}
.entrega span{display:flex;gap:8px;align-items:center}
.entrega svg{color:var(--bien)}
.cesta{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.cesta h1{font-size:34px;margin:8px 0 12px}
.caja{background:var(--sup);border:1px solid var(--linea);border-radius:16px;padding:4px 16px}
.linea{display:grid;grid-template-columns:84px minmax(0,1fr);gap:14px;padding:14px 0;border-bottom:1px solid var(--linea)}
.linea:last-child{border-bottom:0}
.linea .min{border-radius:12px;overflow:hidden;display:block;background:var(--fondo);align-self:start}
.linea .nombre{display:inline-flex;align-items:center;min-height:44px;font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:16px;line-height:1.2}
.linea .det{color:var(--apagado);font-size:13px}
.linea .abajo{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px}
.cantidad{display:inline-flex;align-items:center;border:1px solid var(--linea);border-radius:10px}
.cantidad button{width:44px;height:44px;border:0;background:none;display:inline-flex;align-items:center;justify-content:center;color:var(--tinta)}
.cantidad span{min-width:22px;text-align:center}
.quitar{background:none;border:0;color:var(--apagado);min-height:44px;font-size:13px;display:inline-flex;gap:6px;align-items:center}
.seguro{display:flex;gap:12px;align-items:center;min-height:56px;font-size:14px;padding:8px 0}
.seguro input{width:20px;height:20px;accent-color:var(--azul);flex:none}
.resumen dl{display:grid;grid-template-columns:1fr auto;gap:10px 0;margin:12px 0 16px}
.resumen dt{color:var(--apagado)}
.resumen dd{margin:0;text-align:right}
.resumen .total{color:var(--tinta);font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:22px;padding-top:12px;border-top:1px solid var(--linea)}
.nota{color:var(--apagado);font-size:13px;text-align:center;margin:12px 0}
@media (min-width:760px){
  .contenedor{padding:0 32px}
  .cab .contenedor{grid-template-columns:auto minmax(0,560px) auto;grid-template-areas:"logo busca iconos";justify-content:space-between;gap:24px;padding-top:12px;padding-bottom:12px}
  .boton-menu{display:none}
  .heroe .contenedor{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:48px;padding-top:56px;padding-bottom:56px}
  .heroe h1{font-size:64px}
  .cats{grid-template-columns:repeat(6,minmax(0,1fr))}
  .rejilla{grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
  .servicios{grid-template-columns:repeat(4,minmax(0,1fr))}
  .titulo-sec h2{font-size:34px}
  .pie{padding:56px 32px 28px}
  .pie .cols{grid-template-columns:repeat(4,minmax(0,1fr))}
  .ficha{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:40px}
  .cesta{grid-template-columns:minmax(0,1.6fr) minmax(320px,1fr);gap:24px}
}
@media (min-width:1100px){
  .nav{display:block}
  .solo-ord{display:inline-flex}
  .rejilla.cuatro{grid-template-columns:repeat(4,minmax(0,1fr))}
  .col{grid-template-columns:250px minmax(0,1fr)}
  .filtros{display:block}
  .barra-col .solo-movil{display:none}
}
"""

FONDO = ["#EEF1F7", "#F1F3F8", "#EBEFF6", "#F3F4F8"]
P = [("Núcleo Air 14", "portatil", "#c9ccd3", 899, 999, ["14″", "16 GB", "512 GB", "18 h"]),
     ("Núcleo 8", "movil", "#1f2430", 549, None, ["6,3″", "256 GB", "50 MP"]),
     ("Pulso 2", "reloj", "#2b2f36", 199, 229, ["GPS", "7 días", "Agua 5 ATM"]),
     ("Silencio Pro", "auriculares", "#d5d9e0", 179, None, ["Cancelación", "30 h"]),
     ("Casa Mini", "altavoz", "#3b4a6b", 79, None, ["Wifi", "Asistente"]),
     ("Luz Conecta", "lampara", "#e1e4ea", 39, 49, ["16 millones de colores"]),
     ("Núcleo 8 Lite", "movil", "#9fb6d9", 399, None, ["6,1″", "128 GB", "48 MP"]),
     ("Núcleo Pro 16", "portatil", "#3a3f4a", 1499, None, ["16″", "32 GB", "1 TB", "14 h"])]

PORTATILES = [P[0], P[7], ("Núcleo Air 14 Grafito", "portatil", "#3a3f4a", 899, 999, ["14″", "16 GB", "512 GB", "18 h"]),
    ("Núcleo Air 13", "portatil", "#b9c6dd", 749, None, ["13″", "8 GB", "256 GB", "16 h"]), ("Núcleo Pro 14", "portatil", "#c9ccd3", 1199, None, ["14″", "32 GB", "1 TB", "15 h"]),
    ("Núcleo Estudio 15", "portatil", "#9aa3b5", 649, 699, ["15″", "8 GB", "512 GB", "10 h"])]

def _tarjeta(p, i, enlace, comparar=False):
    nombre, tipo, color, precio, antes, datos = p
    precios = f'<span class="precio num">{euros(precio)}</span>' + (f'<span class="tachado num">{euros(antes)}</span>' if antes else "")
    return (f'<article class="tarjeta"><a class="foto" href="{enlace("producto")}">{dibujo(tipo, color, FONDO[i % 4], nombre, "4 / 3", "xMidYMid meet")}{"<span class=\"sello\">Oferta</span>" if antes else ""}</a>'
            f'<div class="c"><a class="nombre" href="{enlace("producto")}">{nombre}</a><div class="chips-d">{"".join(f"<span>{d}</span>" for d in datos)}</div>'
            f'<div class="precios">{precios}</div>{f"<label class=\"comparar\"><input type=\"checkbox\"{" checked" if i < 2 else ""}>Comparar</label>" if comparar else ""}</div></article>')

def _cabecera(enlace, activo=""):
    nav = "".join(f'<a class="{"activo" if n == activo else ""}" href="{enlace("coleccion")}">{n}</a>' for n in ["Portátiles", "Móviles", "Relojes", "Sonido", "Casa conectada"])
    return f'''<header class="cab"><div class="contenedor"><button class="icono-btn boton-menu" aria-label="Abrir el menú">{icono("menu")}</button>
<a class="logo" href="{enlace("portada")}"><i></i>núcleo</a>
<form class="buscar" role="search"><label class="vis" for="busca-tec">Buscar</label><input id="busca-tec" type="search" placeholder="Busca un modelo o una característica"><button class="icono-btn" type="button" aria-label="Buscar">{icono("buscar")}</button></form>
<div class="iconos"><a class="icono-btn solo-ord" href="{enlace("portada")}" aria-label="Tu cuenta">{icono("cuenta")}</a><a class="icono-btn" href="{enlace("carrito")}" aria-label="Tu carrito, 2 productos">{icono("carro")}<span class="globo">2</span></a></div></div></header>
<nav class="nav" aria-label="Categorías"><div class="contenedor">{nav}</div></nav>'''

def _servicios():
    return f'''<div class="servicios"><div>{icono("camion", 24)}<span><b>Mañana en casa</b>Si pides antes de las 20:00</span></div><div>{icono("escudo", 24)}<span><b>3 años de garantía</b>Uno más que la ley</span></div>
<div>{icono("tarjeta", 24)}<span><b>Hasta 12 plazos</b>Sin intereses</span></div><div>{icono("volver", 24)}<span><b>Recogemos el viejo</b>Y lo reciclamos gratis</span></div></div>'''

def _pie(enlace):
    return f'''<footer class="pie"><div class="cols"><div><h3>Productos</h3><a href="{enlace("coleccion")}">Portátiles</a><a href="{enlace("coleccion")}">Móviles</a><a href="{enlace("coleccion")}">Relojes</a></div>
<div><h3>Ayuda</h3><a href="{enlace("portada")}">Estado del pedido</a><a href="{enlace("portada")}">Garantía</a><a href="{enlace("portada")}">Devoluciones</a></div>
<div><h3>Núcleo</h3><a href="{enlace("portada")}">Quiénes somos</a><a href="{enlace("portada")}">Reciclaje</a></div><div><h3>Síguenos</h3><a href="{enlace("portada")}">YouTube</a><a href="{enlace("portada")}">Instagram</a></div></div>
<div class="fin"><span>© 2026 Núcleo · Tienda de ejemplo hecha con ZOCO</span><span>Tarjeta · Bizum · Plazos</span></div></footer>'''

def construir(enlace):
    pie = _pie(enlace)
    cats = [("Portátiles", "portatil", "#c9ccd3"), ("Móviles", "movil", "#1f2430"), ("Relojes", "reloj", "#2b2f36"), ("Sonido", "auriculares", "#d5d9e0"), ("Altavoces", "altavoz", "#3b4a6b"), ("Casa", "lampara", "#e1e4ea")]
    portada = f'''<div class="raiz">{_cabecera(enlace)}
<section class="heroe"><div class="contenedor"><div><span class="nuevo">{icono("ok", 16, 2)}Nuevo</span><h1 class="tit">Núcleo Air 14. Ligero de verdad.</h1>
<div class="datos"><span>1,1 kg</span><span>18 h de batería</span><span>Pantalla 2,8K</span><span>16 GB</span></div>
<div class="desde">Desde <b class="num">{euros(899)}</b> o <span class="num">{euros(74.92)}</span> al mes</div>
<div class="botones"><a class="boton azul" href="{enlace("producto")}">Comprar</a><a class="boton blanco" href="{enlace("coleccion")}">Comparar modelos</a></div></div>
<div class="foto">{dibujo("portatil", "#c9ccd3", "#162036", "Núcleo Air 14", "4 / 3", "xMidYMid meet")}</div></div></section>
<main class="contenedor"><section class="seccion"><div class="cats">{"".join(f'<a href="{enlace("coleccion")}"><span class="f">{dibujo(t, c, "#FFFFFF", n, "1 / 1", "xMidYMid meet")}</span>{n}</a>' for n, t, c in cats)}</div></section>
<section class="seccion"><div class="titulo-sec"><h2 class="tit">Destacados</h2><a class="ver" href="{enlace("coleccion")}">Ver todo {icono("flecha", 16)}</a></div><div class="rejilla cuatro">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate(P[:4]))}</div></section>
<section class="seccion"><div class="titulo-sec"><h2 class="tit">¿Air o Pro?</h2><a class="ver" href="{enlace("coleccion")}">Ver portátiles {icono("flecha", 16)}</a></div>
<div class="tabla-caja"><table class="tabla"><thead><tr><th scope="col"><span class="vis">Característica</span></th><th scope="col">Núcleo Air 14</th><th scope="col">Núcleo Pro 16</th></tr></thead><tbody>
<tr><th scope="row">Pantalla</th><td>14 pulgadas, 2,8K</td><td>16 pulgadas, 3,2K</td></tr><tr><th scope="row">Peso</th><td>1,1 kg</td><td>1,9 kg</td></tr>
<tr><th scope="row">Batería</th><td>Hasta 18 horas</td><td>Hasta 14 horas</td></tr><tr><th scope="row">Memoria</th><td>16 o 32 GB</td><td>32 o 64 GB</td></tr>
<tr><th scope="row">Precio</th><td class="num">Desde {euros(899)}</td><td class="num">Desde {euros(1499)}</td></tr></tbody></table></div></section>
<section class="seccion">{_servicios()}</section></main>{pie}</div>'''

    filtros = '''<aside class="filtros" aria-label="Filtros"><h3>Pantalla</h3><label class="casilla"><input type="checkbox" checked>13 y 14 pulgadas<em>6</em></label><label class="casilla"><input type="checkbox">15 y 16 pulgadas<em>4</em></label>
<h3>Memoria</h3><label class="casilla"><input type="checkbox">16 GB<em>5</em></label><label class="casilla"><input type="checkbox">32 GB o más<em>5</em></label>
<h3>Uso</h3><label class="casilla"><input type="checkbox">Estudios y oficina<em>4</em></label><label class="casilla"><input type="checkbox">Diseño y vídeo<em>3</em></label><label class="casilla"><input type="checkbox">Juegos<em>2</em></label></aside>'''
    coleccion = f'''<div class="raiz">{_cabecera(enlace, "Portátiles")}
<main class="contenedor"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a> / Portátiles</nav>
<div class="col">{filtros}<div><div class="cab-col"><h1 class="tit">Portátiles</h1><p>Elige por tamaño, memoria y para qué lo vas a usar. Marca dos para compararlos.</p></div>
<div class="barra-col"><button class="solo-movil">{icono("filtro", 18)}Filtros</button><span style="flex: 1"></span><a class="boton azul" href="{enlace("coleccion")}">Comparar (2)</a></div>
<div class="rejilla">{"".join(_tarjeta(p, i, enlace, True) for i, p in enumerate(PORTATILES))}</div></div></div></main>{pie}</div>'''

    producto = f'''<div class="raiz">{_cabecera(enlace, "Portátiles")}
<main class="contenedor"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a> / <a href="{enlace("coleccion")}">Portátiles</a> / Núcleo Air 14</nav>
<div class="ficha"><div class="galeria"><div class="principal">{dibujo("portatil", "#c9ccd3", "#F1F3F8", "Núcleo Air 14 abierto", "4 / 3", "xMidYMid meet")}</div>
<div class="miniaturas">{"".join(f'<a class="{"activa" if i == 0 else ""}" href="{enlace("producto")}" aria-label="Foto {i + 1}">{dibujo("portatil", c, FONDO[i], "Foto del portátil", "4 / 3", "xMidYMid meet")}</a>' for i, c in enumerate(["#c9ccd3", "#3a3f4a", "#b9c6dd", "#c9ccd3"]))}</div></div>
<div class="info"><h1 class="tit">Núcleo Air 14</h1><div class="datos"><span>1,1 kg</span><span>18 h de batería</span><span>Pantalla 2,8K</span></div>
<div class="grupo"><div class="etq">Memoria</div><div class="opciones"><button class="opcion" aria-pressed="true"><b>16 GB</b><span>Incluido</span></button><button class="opcion" aria-pressed="false"><b>32 GB</b><span class="num">+{euros(200)}</span></button></div></div>
<div class="grupo"><div class="etq">Almacenamiento</div><div class="opciones"><button class="opcion" aria-pressed="true"><b>512 GB</b><span>Incluido</span></button><button class="opcion" aria-pressed="false"><b>1 TB</b><span class="num">+{euros(150)}</span></button></div></div>
<div class="grupo"><div class="etq">Color: Plata</div><div class="colores"><button aria-pressed="true" aria-label="Plata"><i style="background: #c9ccd3"></i></button><button aria-pressed="false" aria-label="Grafito"><i style="background: #3a3f4a"></i></button><button aria-pressed="false" aria-label="Niebla azul"><i style="background: #b9c6dd"></i></button></div></div>
<div class="precio-ficha"><div class="p"><b class="num">{euros(899)}</b><s class="num">{euros(999)}</s></div><div class="plazos">o 12 plazos de <span class="num">{euros(74.92)}</span> sin intereses</div>
<a class="boton azul ancho" href="{enlace("carrito")}">{icono("carro", 20)}Añadir al carrito</a>
<div class="entrega"><span>{icono("camion", 18)}Recíbelo mañana si lo pides antes de las 20:00</span><span>{icono("escudo", 18)}3 años de garantía</span></div></div></div></div>
<section class="seccion" style="padding-top: 24px"><div class="titulo-sec"><h2 class="tit">Ficha técnica</h2></div><div class="tabla-caja"><table class="tabla ficha-t"><tbody>
<tr><th scope="row">Pantalla</th><td>14 pulgadas, 2.880 × 1.800, 120 Hz</td></tr><tr><th scope="row">Procesador</th><td>8 núcleos</td></tr><tr><th scope="row">Memoria</th><td>16 GB (ampliable a 32 GB al comprarlo)</td></tr>
<tr><th scope="row">Almacenamiento</th><td>512 GB o 1 TB</td></tr><tr><th scope="row">Conexiones</th><td>2 USB-C, 1 USB-A, HDMI y audio</td></tr><tr><th scope="row">En la caja</th><td>Portátil, cargador de 65 W y cable</td></tr></tbody></table></div></section>
<section class="seccion">{_servicios()}</section></main>{pie}</div>'''

    def _linea(p, det, i, precio=None):
        nombre, tipo, color, base, _, _ = p
        return (f'<div class="linea"><a class="min" href="{enlace("producto")}">{dibujo(tipo, color, FONDO[i], nombre, "1 / 1", "xMidYMid meet")}</a><div>'
                f'<div style="display: flex; justify-content: space-between; gap: 10px; align-items: center"><a class="nombre" href="{enlace("producto")}">{nombre}</a><b class="num">{euros(precio or base)}</b></div>'
                f'<div class="det">{det}</div><div class="abajo"><div class="cantidad"><button aria-label="Una menos">{icono("menos", 16)}</button><span class="num">1</span><button aria-label="Una más">{icono("mas", 16)}</button></div>'
                f'<button class="quitar">{icono("papelera", 16)}Quitar</button></div></div></div>')
    carrito = f'''<div class="raiz">{_cabecera(enlace)}
<main class="contenedor"><div class="cesta"><div><h1 class="tit">Tu carrito</h1><div class="caja">{_linea(P[0], "16 GB · 512 GB · Plata", 0)}{_linea(P[3], "Blanco", 1)}</div>
<div class="caja" style="margin-top: 12px"><label class="seguro"><input type="checkbox"><span><b>Añade el seguro de accidentes</b><br><span style="color: var(--apagado)">Dos años, también contra caídas y líquidos: <span class="num">{euros(79)}</span></span></span></label></div></div>
<aside class="caja resumen" style="padding: 18px; align-self: start" aria-label="Resumen"><h2 class="tit" style="font-size: 22px; margin: 0">Resumen</h2>
<dl><dt>Productos</dt><dd class="num">{euros(1178)}</dd><dt>Descuento</dt><dd class="num" style="color: var(--bien)">-{euros(100)}</dd><dt>Envío mañana</dt><dd>Gratis</dd><dt class="total">Total</dt><dd class="total num">{euros(1078)}</dd></dl>
<a class="boton azul ancho" href="{enlace("carrito")}">Tramitar pedido</a><p class="nota">IVA incluido. O 12 plazos de <span class="num">{euros(89.83)}</span> sin intereses.</p></aside></div></main>{pie}</div>'''
    return {"portada": ("Núcleo · Portada", portada), "coleccion": ("Núcleo · Portátiles", coleccion),
            "producto": ("Núcleo · Núcleo Air 14", producto), "carrito": ("Núcleo · Tu carrito", carrito)}
