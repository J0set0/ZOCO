# Plantilla «Moda editorial»: letra grande como en una revista, fotos que mandan y composiciones asimétricas.
# Tienda de ejemplo: Lino Sur, ropa de lino.
from comun import icono, dibujo, euros

CLAVE, NOMBRE = "moda", "Moda editorial"
FUENTES = "family=Instrument+Serif:ital@0;1&family=Inter+Tight:wght@400;500;600"
TIENDA = "Lino Sur"

CSS = """
body{background:#EFEDE8}
.raiz{--fondo:#EFEDE8;--tinta:#111111;--apagado:#5E5A54;--linea:#CFCAC1;--acento:#9C4421;
  background:var(--fondo);color:var(--tinta);font:400 15px/1.55 'Inter Tight',system-ui,sans-serif}
.serif{font-family:'Instrument Serif',Georgia,serif;font-weight:400;letter-spacing:-.01em}
.contenedor{padding:0 16px;max-width:1440px;margin:0 auto}
.cab{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;min-height:64px;padding:0 8px}
.cab nav{display:none;gap:4px}
.cab a.t,.cab button.t{display:inline-flex;align-items:center;min-height:44px;padding:0 10px;background:none;border:0;font-size:14px;font-weight:500;white-space:nowrap}
.logo{font-family:'Instrument Serif',Georgia,serif;font-size:30px;line-height:1;white-space:nowrap;display:inline-flex;align-items:center;min-height:44px}
.der{display:flex;justify-content:flex-end;align-items:center}
.solo-ord,.cab .der .solo-ord{display:none}
.globo{position:absolute;top:6px;right:4px;min-width:17px;height:17px;border-radius:9px;background:var(--tinta);color:#fff;font-size:11px;line-height:17px;text-align:center;padding:0 4px}
.heroe{display:grid;grid-template-columns:minmax(0,1fr);gap:0}
.heroe .texto{padding:20px 16px 28px;display:flex;flex-direction:column;justify-content:flex-end}
.heroe h1{font-size:76px;line-height:.86;margin:0 0 20px}
.heroe h1 em{font-style:italic;color:var(--acento)}
.heroe p{max-width:36ch;margin:0 0 18px;color:var(--apagado)}
.enlace{display:inline-flex;align-items:center;gap:10px;min-height:44px;font-weight:500;border-bottom:1px solid currentColor;align-self:flex-start;white-space:nowrap}
.cinta{display:flex;gap:28px;overflow:hidden;white-space:nowrap;border-top:1px solid var(--tinta);border-bottom:1px solid var(--tinta);padding:12px 16px;font-size:13px;text-transform:uppercase;letter-spacing:.12em}
.cinta span{display:inline-flex;align-items:center;gap:28px}
.cinta span::after{content:"";width:6px;height:6px;border-radius:50%;background:var(--acento)}
.editorial{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding-top:48px;padding-bottom:48px}
.editorial .grande{grid-column:1 / -1}
.pieza{display:block;position:relative}
.pieza .leyenda{display:flex;justify-content:space-between;gap:8px;padding-top:8px;font-size:13px}
.pieza .leyenda b{font-weight:500}
.numero{position:absolute;top:12px;left:12px;font-family:'Instrument Serif',Georgia,serif;font-size:22px;color:var(--tinta);background:var(--fondo);padding:0 8px;border-radius:2px}
.titulo-sec{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;border-top:1px solid var(--tinta);padding-top:14px;margin-bottom:18px}
.titulo-sec h2{font-size:44px;line-height:1;margin:0}
.rejilla{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 10px}
.tarjeta{display:block}
.tarjeta .fila{display:flex;justify-content:space-between;gap:8px;margin-top:8px;font-size:14px}
.tarjeta .fila span:first-child{font-weight:500}
.tarjeta .color{color:var(--apagado);font-size:13px}
.cita{padding:72px 16px;text-align:center}
.cita p{font-size:42px;line-height:1.05;margin:0 auto;max-width:16ch}
.cita p em{color:var(--acento)}
.pie{border-top:1px solid var(--tinta);padding:28px 16px 24px}
.pie .marca{font-family:'Instrument Serif',Georgia,serif;font-size:84px;line-height:.9;margin:0 0 20px}
.pie .enlaces{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 16px;font-size:14px}
.pie .enlaces a{display:flex;align-items:center;min-height:44px}
.pie .fin{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;color:var(--apagado);font-size:13px;margin-top:20px;padding-top:16px;border-top:1px solid var(--linea)}
.boletin{display:flex;border-bottom:1px solid var(--tinta);margin:4px 0 8px;max-width:420px}
.boletin input{flex:1;min-width:0;border:0;background:transparent;padding:12px 0;color:var(--tinta)}
.boletin button{border:0;background:none;min-height:44px;font-weight:600}
.cab-col{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;padding:20px 0 12px;border-bottom:1px solid var(--tinta)}
.cab-col h1{font-size:88px;line-height:.85;margin:0}
.cab-col h1 sup{font-family:'Inter Tight',sans-serif;font-size:15px;vertical-align:top;margin-left:6px;letter-spacing:0;position:relative;top:10px}
.filtros{display:flex;gap:4px;overflow-x:auto;padding:8px 0;scrollbar-width:none;border-bottom:1px solid var(--linea);margin-bottom:20px}
.filtros a{display:inline-flex;align-items:center;min-height:44px;padding:0 10px;font-size:14px;white-space:nowrap;color:var(--apagado)}
.filtros a.activo{color:var(--tinta);text-decoration:underline;text-underline-offset:6px}
.filtros .ord{margin-left:auto;color:var(--tinta);font-weight:500}
.col{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px 10px;padding-bottom:56px}
.col .destacada{grid-column:1 / -1}
.ficha{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;padding-bottom:48px}
.fotos{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}
.fotos .pequena{display:none}
.info{padding:0 16px}
.migas{font-size:13px;color:var(--apagado);margin-bottom:10px}
.migas a{display:inline-flex;min-height:44px;align-items:center}
.info h1{font-size:56px;line-height:.9;margin:0 0 12px}
.info .precio{font-size:18px;margin-bottom:22px}
.etq{display:flex;justify-content:space-between;align-items:center;font-size:14px;margin-bottom:8px}
.etq a{display:inline-flex;align-items:center;min-height:44px;text-decoration:underline;text-underline-offset:4px}
.colores{display:flex;gap:8px;margin-bottom:18px}
.colores button{width:44px;height:44px;border:1px solid transparent;background:none;padding:5px}
.colores button i{display:block;width:100%;height:100%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.18)}
.colores button[aria-pressed=true]{border-color:var(--tinta)}
.tallas{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-bottom:20px}
.tallas button{min-height:48px;border:1px solid var(--linea);background:transparent;font-weight:500}
.tallas button[aria-pressed=true]{background:var(--tinta);color:#fff;border-color:var(--tinta)}
.tallas button:disabled{color:#9a948b;text-decoration:line-through}
.boton{display:inline-flex;align-items:center;justify-content:space-between;gap:12px;min-height:56px;padding:0 20px;background:var(--tinta);color:#fff;font-weight:500;width:100%;border:0;white-space:nowrap}
.nota{color:var(--apagado);font-size:13px;margin:12px 0 20px}
details{border-top:1px solid var(--linea)}
details:last-of-type{border-bottom:1px solid var(--linea)}
summary{list-style:none;display:flex;justify-content:space-between;align-items:center;min-height:52px;cursor:pointer;font-weight:500}
summary::-webkit-details-marker{display:none}
details p{margin:0 0 16px;color:var(--apagado)}
.cesta{display:grid;grid-template-columns:minmax(0,1fr);gap:28px;padding:16px 0 56px}
.cesta h1{font-size:88px;line-height:.85;margin:8px 0 18px}
.linea{display:grid;grid-template-columns:96px minmax(0,1fr);gap:14px;padding:16px 0;border-top:1px solid var(--linea)}
.linea:last-of-type{border-bottom:1px solid var(--linea)}
.linea .nombre{display:inline-flex;align-items:center;min-height:44px;font-weight:500}
.linea .det{color:var(--apagado);font-size:14px}
.linea .abajo{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:6px;flex-wrap:wrap}
.cantidad{display:inline-flex;align-items:center;border:1px solid var(--linea)}
.cantidad button{width:44px;height:44px;border:0;background:none;display:inline-flex;align-items:center;justify-content:center}
.cantidad span{min-width:24px;text-align:center}
.quitar{background:none;border:0;min-height:44px;color:var(--apagado);font-size:13px;text-decoration:underline;text-underline-offset:4px}
.resumen{border-top:1px solid var(--tinta);padding-top:16px;align-self:start}
.resumen dl{display:grid;grid-template-columns:1fr auto;gap:10px 0;margin:0 0 18px}
.resumen dd{margin:0;text-align:right}
.resumen .total{font-size:20px;padding-top:12px;border-top:1px solid var(--linea)}
@media (min-width:760px){
  .contenedor{padding:0 32px}
  .cab{padding:0 22px;min-height:76px}
  .cab nav{display:flex}
  .solo-movil,.cab .der .solo-movil,.cab .solo-movil{display:none}
  .solo-ord,.cab .der .solo-ord{display:inline-flex}
  .logo{font-size:38px}
  .heroe{grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-height:640px}
  .heroe .texto{padding:40px 32px}
  .heroe h1{font-size:132px}
  .editorial{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);grid-template-rows:auto auto;gap:24px;padding-top:72px;padding-bottom:72px}
  .editorial .grande{grid-column:auto;grid-row:1 / span 2}
  .titulo-sec h2{font-size:64px}
  .rejilla{grid-template-columns:repeat(4,minmax(0,1fr));gap:24px}
  .cita{padding:120px 32px}
  .cita p{font-size:72px}
  .pie{padding:40px 32px 28px}
  .pie .marca{font-size:200px;margin-bottom:28px}
  .pie .arriba{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:40px;align-items:start}
  .pie .enlaces{grid-template-columns:repeat(3,minmax(0,1fr))}
  .cab-col h1{font-size:160px}
  .col{grid-template-columns:repeat(3,minmax(0,1fr));gap:36px 24px}
  .col .destacada{grid-column:span 2;grid-row:span 2}
  .ficha{grid-template-columns:minmax(0,1.5fr) minmax(360px,1fr);gap:48px}
  .fotos{grid-template-columns:repeat(2,minmax(0,1fr))}
  .fotos .principal{grid-column:1 / -1}
  .fotos .pequena{display:block}
  .info{padding:24px 32px 0 0;position:sticky;top:0;align-self:start}
  .info h1{font-size:72px}
  .cesta{grid-template-columns:minmax(0,1.6fr) minmax(320px,1fr);gap:64px}
  .cesta h1{font-size:160px}
  .linea{grid-template-columns:128px minmax(0,1fr)}
}
@media (min-width:1100px){
  .heroe h1{font-size:176px}
  .heroe{min-height:760px}
}
"""

COL = {"Lino crudo": "#ebe4d6", "Terracota": "#b4532a", "Arena": "#c8b79a", "Negro": "#1f1f1f", "Paja": "#d8b978", "Azul lavado": "#8aa1b8"}
FONDO = ["#DCD6CB", "#E3DDD2", "#D7D1C5", "#E6E1D8"]
P = [("Camisa Brisa", "camisa", "Lino crudo", 79), ("Vestido Tarifa", "vestido", "Terracota", 129), ("Pantalón Duna", "pantalon", "Arena", 89),
     ("Chaqueta Faro", "chaqueta", "Negro", 159), ("Sombrero Caleta", "sombrero", "Paja", 49), ("Camisa Brisa", "camisa", "Azul lavado", 79),
     ("Vestido Tarifa", "vestido", "Negro", 129), ("Pantalón Duna", "pantalon", "Lino crudo", 89), ("Chaqueta Faro", "chaqueta", "Arena", 159)]

def _tarjeta(p, i, enlace, prop="3 / 4"):
    nombre, tipo, color, precio = p
    return (f'<a class="tarjeta" href="{enlace("producto")}">{dibujo(tipo, COL[color], FONDO[i % 4], f"{nombre} en {color.lower()}", prop)}'
            f'<div class="fila"><span>{nombre}</span><span class="num">{euros(precio)}</span></div><div class="color">{color}</div></a>')

def _cabecera(enlace):
    return f'''<header class="cab">
<div><button class="icono-btn solo-movil" aria-label="Abrir el menú">{icono("menu")}</button>
<nav aria-label="Principal"><a class="t" href="{enlace("coleccion")}">Mujer</a><a class="t" href="{enlace("coleccion")}">Hombre</a><a class="t" href="{enlace("portada")}">Lookbook</a><a class="t" href="{enlace("portada")}">Diario</a></nav></div>
<a class="logo" href="{enlace("portada")}">Lino Sur</a>
<div class="der"><button class="t solo-ord">Buscar</button><a class="t solo-ord" href="{enlace("portada")}">Cuenta</a><a class="t solo-ord" href="{enlace("carrito")}">Cesta (2)</a><a class="icono-btn solo-movil" href="{enlace("carrito")}" aria-label="Cesta, 2 prendas">{icono("cesta")}<span class="globo">2</span></a></div>
</header>'''

def _pie(enlace):
    return f'''<footer class="pie"><div class="marca">Lino Sur</div>
<div class="arriba"><div><p style="margin: 0 0 6px; font-weight: 500">Cartas de verano</p><p style="margin: 0; color: var(--apagado); font-size: 14px">Colecciones nuevas y poco más. Una vez al mes.</p>
<form class="boletin"><label class="vis" for="correo-moda">Tu correo</label><input id="correo-moda" type="email" placeholder="Tu correo" autocomplete="email"><button type="button">Apuntarme →</button></form></div>
<div class="enlaces"><a href="{enlace("coleccion")}">Mujer</a><a href="{enlace("portada")}">Envíos</a><a href="{enlace("portada")}">Instagram</a><a href="{enlace("coleccion")}">Hombre</a><a href="{enlace("portada")}">Devoluciones</a><a href="{enlace("portada")}">Pinterest</a><a href="{enlace("portada")}">Lookbook</a><a href="{enlace("portada")}">Guía de tallas</a><a href="{enlace("portada")}">Contacto</a></div></div>
<div class="fin"><span>© 2026 Lino Sur · Tienda de ejemplo hecha con ZOCO</span><span>Hecho en Portugal con lino europeo</span></div></footer>'''

def construir(enlace):
    cab, pie = _cabecera(enlace), _pie(enlace)
    cinta = '<div class="cinta" aria-label="Avisos">' + "".join(f"<span>{t}</span>" for t in ["Lino lavado a la piedra", "Envío gratis desde 100 €", "Devolución en 30 días", "Hecho en Portugal", "Lino lavado a la piedra", "Envío gratis desde 100 €"]) + "</div>"
    portada = f'''<div class="raiz">{cab}
<section class="heroe"><div class="texto"><h1 class="serif">Verano <em>lento</em></h1><p>Lino lavado, cortes amplios y colores de tierra. Para los días largos, sin prisa.</p><a class="enlace" href="{enlace("coleccion")}">Ver la colección {icono("flecha", 18)}</a></div>
{dibujo("vestido", COL["Terracota"], "#D9D1C3", "Vestido Tarifa en terracota", "4 / 5")}</section>
{cinta}
<section class="contenedor editorial">
<a class="pieza grande" href="{enlace("producto")}"><span class="numero">01</span>{dibujo("chaqueta", COL["Negro"], "#D3CCBF", "Chaqueta Faro en negro", "4 / 5")}<span class="leyenda"><b>Chaqueta Faro</b><span class="num">{euros(159)}</span></span></a>
<a class="pieza" href="{enlace("producto")}"><span class="numero">02</span>{dibujo("camisa", COL["Lino crudo"], "#CFC7B9", "Camisa Brisa en lino crudo", "5 / 4", "xMidYMid meet")}<span class="leyenda"><b>Camisa Brisa</b><span class="num">{euros(79)}</span></span></a>
<a class="pieza" href="{enlace("producto")}"><span class="numero">03</span>{dibujo("sombrero", COL["Paja"], "#E0D8CA", "Sombrero Caleta", "5 / 4", "xMidYMid meet")}<span class="leyenda"><b>Sombrero Caleta</b><span class="num">{euros(49)}</span></span></a>
</section>
<section class="contenedor"><div class="titulo-sec"><h2 class="serif">Recién llegado</h2><a class="enlace" href="{enlace("coleccion")}">Ver todo</a></div>
<div class="rejilla">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate(P[:4]))}</div></section>
<section class="cita"><p class="serif">«Ropa para los días <em>largos</em>, hecha para durar más de un verano.»</p></section>
{pie}</div>'''

    piezas = [_tarjeta(P[1], 0, enlace, "4 / 5").replace('class="tarjeta"', 'class="tarjeta destacada"', 1)] + [_tarjeta(p, i + 1, enlace) for i, p in enumerate(P[:1] + P[2:])]
    coleccion = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="cab-col"><h1 class="serif">Mujer<sup class="num">(24)</sup></h1></div>
<nav class="filtros" aria-label="Filtrar"><a class="activo" href="{enlace("coleccion")}">Todo</a><a href="{enlace("coleccion")}">Vestidos</a><a href="{enlace("coleccion")}">Camisas</a><a href="{enlace("coleccion")}">Pantalones</a><a href="{enlace("coleccion")}">Complementos</a><a class="ord" href="{enlace("coleccion")}">Filtrar y ordenar +</a></nav>
<div class="col">{"".join(piezas)}</div></main>{pie}</div>'''

    producto = f'''<div class="raiz">{cab}
<main class="ficha"><div class="fotos"><div class="principal">{dibujo("vestido", COL["Terracota"], FONDO[0], "Vestido Tarifa en terracota, de frente", "4 / 5")}</div>
<div class="pequena">{dibujo("vestido", COL["Terracota"], FONDO[1], "Vestido Tarifa, de espaldas", "3 / 4")}</div><div class="pequena">{dibujo("sombrero", COL["Paja"], FONDO[2], "Con el sombrero Caleta", "3 / 4")}</div></div>
<div class="info"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a> · <a href="{enlace("coleccion")}">Mujer</a> · Vestidos</nav>
<h1 class="serif">Vestido Tarifa</h1><div class="precio num">{euros(129)}</div>
<div class="etq"><span>Color: Terracota</span></div>
<div class="colores"><button aria-pressed="true" aria-label="Terracota"><i style="background: #b4532a"></i></button><button aria-pressed="false" aria-label="Negro"><i style="background: #1f1f1f"></i></button><button aria-pressed="false" aria-label="Lino crudo"><i style="background: #ebe4d6"></i></button></div>
<div class="etq"><span>Talla</span><a href="{enlace("producto")}">Guía de tallas</a></div>
<div class="tallas"><button aria-pressed="false">XS</button><button aria-pressed="false">S</button><button aria-pressed="true">M</button><button aria-pressed="false">L</button><button aria-pressed="false" disabled aria-label="XL, agotada">XL</button></div>
<a class="boton" href="{enlace("carrito")}"><span>Añadir a la cesta</span><span class="num">{euros(129)}</span></a>
<p class="nota">Envío gratis desde 100 €. Devolución en 30 días. Lleva la talla M; la modelo mide 1,72 m.</p>
<details open><summary>Descripción {icono("abajo", 16)}</summary><p>Vestido largo de lino lavado, con tirantes anchos y bolsillos. Cae suelto y se ajusta con una lazada en la espalda.</p></details>
<details><summary>Composición y cuidados {icono("abajo", 16)}</summary><p>100 % lino europeo. Lavar a 30 grados, sin secadora.</p></details>
<details><summary>Envío y devoluciones {icono("abajo", 16)}</summary><p>Llega en 2 a 4 días. Tienes 30 días para devolverlo.</p></details></div></main>
<section class="contenedor" style="padding-bottom: 64px"><div class="titulo-sec"><h2 class="serif">Para combinarlo</h2></div><div class="rejilla">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate([P[4], P[3], P[0], P[2]]))}</div></section>
{pie}</div>'''

    def _linea(p, talla, i):
        nombre, tipo, color, precio = p
        return (f'<div class="linea"><a href="{enlace("producto")}">{dibujo(tipo, COL[color], FONDO[i], nombre, "3 / 4")}</a><div>'
                f'<div style="display: flex; justify-content: space-between; gap: 10px; align-items: center"><a class="nombre" href="{enlace("producto")}">{nombre}</a><span class="num">{euros(precio)}</span></div>'
                f'<div class="det">{color} · Talla {talla}</div><div class="abajo"><div class="cantidad"><button aria-label="Una menos">{icono("menos", 16)}</button><span class="num">1</span><button aria-label="Una más">{icono("mas", 16)}</button></div>'
                f'<button class="quitar">Quitar</button></div></div></div>')
    carrito = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="cesta"><div><h1 class="serif">Cesta</h1>
{_linea(P[1], "M", 0)}{_linea(P[4], "Única", 1)}
<a class="enlace" href="{enlace("coleccion")}" style="margin-top: 18px">Seguir mirando</a></div>
<aside class="resumen" aria-label="Resumen"><dl><dt>Subtotal</dt><dd class="num">{euros(178)}</dd><dt>Envío</dt><dd>Gratis</dd><dt class="total">Total</dt><dd class="total num">{euros(178)}</dd></dl>
<a class="boton" href="{enlace("carrito")}"><span>Pagar</span>{icono("flecha", 20)}</a><p class="nota">Impuestos incluidos. Tarjeta, Bizum o PayPal.</p></aside></div></main>{pie}</div>'''
    return {"portada": ("Lino Sur · Portada", portada), "coleccion": ("Lino Sur · Mujer", coleccion),
            "producto": ("Lino Sur · Vestido Tarifa", producto), "carrito": ("Lino Sur · Cesta", carrito)}
