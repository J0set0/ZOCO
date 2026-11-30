# Plantilla «Lujo sereno»: mucho aire, letra con serifa, fotos grandes y pocas cosas a la vez.
# Tienda de ejemplo: Casa Albar, piel hecha a mano.
from comun import icono, dibujo, euros

CLAVE, NOMBRE = "lujo", "Lujo sereno"
FUENTES = "family=Cormorant+Garamond:wght@500;600&family=Jost:wght@400;500"
TIENDA = "Casa Albar"

CSS = """
body{background:#F5F1EA}
.raiz{--fondo:#F5F1EA;--sup:#FBF8F3;--tinta:#221E1A;--apagado:#655C53;--linea:#DCD3C6;--acento:#8A5A3B;
  background:var(--fondo);color:var(--tinta);font:400 16px/1.6 Jost,system-ui,sans-serif;min-height:100%}
.serif{font-family:'Cormorant Garamond',Georgia,serif;font-weight:500;letter-spacing:.005em}
.versalitas{text-transform:uppercase;letter-spacing:.18em;font-size:12px;font-weight:500}
.contenedor{max-width:1240px;margin:0 auto;padding:0 16px}
.aviso{display:flex;justify-content:center;gap:28px;padding:10px 16px;background:var(--tinta);color:#F5F1EA;text-align:center}
.aviso span+span{display:none}
.cab{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;min-height:68px;border-bottom:1px solid var(--linea)}
.cab nav{display:none;gap:28px}
.cab nav a{padding:12px 0}
.marca{font-family:'Cormorant Garamond',Georgia,serif;font-size:20px;font-weight:600;letter-spacing:.2em;text-transform:uppercase;white-space:nowrap;padding:8px 0}
.iconos{display:flex;justify-content:flex-end;gap:2px}
.solo-ord{display:none}
.cuenta-cesta{position:absolute;top:6px;right:4px;min-width:17px;height:17px;border-radius:9px;background:var(--acento);color:#fff;font-size:11px;line-height:17px;text-align:center;padding:0 4px}
.heroe{position:relative;--prop-heroe:4 / 5}
.heroe .texto{padding:28px 20px 0}
.heroe h1{font-size:44px;line-height:1.02;margin:10px 0 18px}
.boton{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:0 30px;background:var(--tinta);color:#FBF8F3;border:1px solid var(--tinta);text-transform:uppercase;letter-spacing:.16em;font-size:13px;font-weight:500;white-space:nowrap}
.boton.claro{background:transparent;color:var(--tinta)}
.boton.ancho{width:100%}
.intro{max-width:720px;margin:72px auto;padding:0 20px;text-align:center}
.intro p{font-size:26px;line-height:1.35;font-style:italic;margin:0}
.seccion{margin:0 auto 88px}
.titulo-sec{display:flex;align-items:baseline;justify-content:space-between;gap:16px;margin-bottom:28px}
.titulo-sec h2{font-size:34px;margin:0;line-height:1.1}
.subrayado{display:inline-flex;align-items:center;min-height:44px;text-decoration:underline;text-underline-offset:6px;text-decoration-thickness:1px;white-space:nowrap}
.categorias{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.categoria{display:block}
.categoria b{display:flex;justify-content:space-between;align-items:center;margin-top:10px;font-family:'Cormorant Garamond',Georgia,serif;font-size:18px;font-weight:500;line-height:1.15}
.categoria b svg{display:none}
.rejilla{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28px 16px}
.tarjeta{display:block}
.tarjeta .nombre{font-family:'Cormorant Garamond',Georgia,serif;font-size:21px;line-height:1.2;margin-top:14px}
.tarjeta .det{color:var(--apagado);font-size:14px}
.tarjeta .precio{margin-top:4px}
.taller{display:grid;grid-template-columns:minmax(0,1fr);gap:28px;align-items:center}
.taller h2{font-size:40px;line-height:1.05;margin:12px 0 16px}
.taller p{color:var(--apagado);margin:0 0 22px;max-width:46ch}
.boletin{background:var(--sup);border-top:1px solid var(--linea);border-bottom:1px solid var(--linea);padding:64px 20px;text-align:center}
.boletin h2{font-size:32px;margin:0 0 8px}
.boletin p{color:var(--apagado);margin:0 auto 24px;max-width:46ch}
.campo-linea{display:flex;max-width:460px;margin:0 auto;border-bottom:1px solid var(--tinta)}
.campo-linea input{flex:1;min-width:0;border:0;background:transparent;padding:14px 4px;color:var(--tinta)}
.campo-linea button{border:0;background:transparent;min-height:48px;padding:0 6px;text-transform:uppercase;letter-spacing:.16em;font-size:12px;font-weight:500}
.pie{padding:56px 16px 36px;color:var(--apagado);font-size:14px}
.pie .cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28px;max-width:1160px;margin:0 auto 40px}
.pie h3{font:500 12px/1.4 Jost,sans-serif;text-transform:uppercase;letter-spacing:.18em;color:var(--tinta);margin:0 0 12px}
.pie a{display:flex;align-items:center;min-height:44px}
.pie .fin{max-width:1160px;margin:0 auto;border-top:1px solid var(--linea);padding-top:20px}
.migas{color:var(--apagado);font-size:13px;padding:22px 0 0}
.migas a{padding:10px 0}
.cabecera-col{text-align:center;padding:36px 0 32px}
.cabecera-col h1{font-size:52px;margin:0 0 10px;line-height:1}
.cabecera-col p{color:var(--apagado);max-width:52ch;margin:0 auto}
.barra-col{display:flex;justify-content:space-between;align-items:center;gap:12px;border-top:1px solid var(--linea);border-bottom:1px solid var(--linea);margin-bottom:32px;min-height:56px}
.barra-col .acciones{display:flex;gap:4px}
.barra-col button{display:inline-flex;align-items:center;gap:8px;min-height:44px;background:none;border:0;padding:0 8px;font-size:14px}
.puntos{display:flex;gap:6px;margin-top:8px}
.puntos i{width:12px;height:12px;border-radius:50%;border:1px solid rgba(0,0,0,.15)}
.ficha{display:grid;grid-template-columns:minmax(0,1fr);gap:28px;padding:20px 0 72px}
.miniaturas{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:10px}
.miniaturas a{display:block;outline:1px solid transparent}
.miniaturas a.activa{outline:1px solid var(--tinta);outline-offset:2px}
.info h1{font-size:42px;line-height:1.05;margin:8px 0 10px}
.info .precio{font-size:20px;margin-bottom:18px}
.info .desc{color:var(--apagado);margin:0 0 26px}
.etq{font-size:14px;margin-bottom:10px}
.colores{display:flex;gap:10px;margin-bottom:26px}
.color{width:44px;height:44px;border-radius:50%;border:1px solid var(--linea);padding:4px;background:transparent}
.color i{display:block;width:100%;height:100%;border-radius:50%}
.color[aria-pressed=true]{border-color:var(--tinta)}
.garantias{display:flex;flex-direction:column;gap:10px;color:var(--apagado);font-size:14px;margin:18px 0 26px}
.garantias span{display:flex;gap:10px;align-items:center}
details{border-top:1px solid var(--linea)}
details:last-of-type{border-bottom:1px solid var(--linea)}
summary{list-style:none;display:flex;justify-content:space-between;align-items:center;min-height:56px;cursor:pointer;text-transform:uppercase;letter-spacing:.14em;font-size:12px;font-weight:500}
summary::-webkit-details-marker{display:none}
details p{color:var(--apagado);margin:0 0 18px}
.cesta{display:grid;grid-template-columns:minmax(0,1fr);gap:40px;padding:12px 0 88px}
.cesta h1{font-size:48px;margin:28px 0 24px;line-height:1}
.linea{display:grid;grid-template-columns:104px minmax(0,1fr);gap:18px;padding:22px 0;border-top:1px solid var(--linea)}
.linea:last-child{border-bottom:1px solid var(--linea)}
.linea .nombre{display:inline-flex;align-items:center;min-height:44px;font-family:'Cormorant Garamond',Georgia,serif;font-size:22px;line-height:1.2}
.linea .det{color:var(--apagado);font-size:14px}
.linea .abajo{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:12px;flex-wrap:wrap}
.cantidad{display:inline-flex;align-items:center;border:1px solid var(--linea)}
.cantidad button{width:44px;height:44px;border:0;background:none;display:inline-flex;align-items:center;justify-content:center}
.cantidad span{min-width:28px;text-align:center}
.quitar{color:var(--apagado);font-size:13px;text-decoration:underline;padding:12px 0;background:none;border:0}
.resumen{background:var(--sup);border:1px solid var(--linea);padding:28px;align-self:start}
.resumen dl{display:grid;grid-template-columns:1fr auto;gap:12px 0;margin:0 0 20px}
.resumen dt{color:var(--apagado)}
.resumen dd{margin:0;text-align:right}
.resumen .total{font-size:20px;color:var(--tinta);padding-top:14px;border-top:1px solid var(--linea)}
.regalo{display:flex;gap:12px;align-items:center;min-height:44px;margin-bottom:18px;font-size:14px}
.regalo input{width:20px;height:20px;accent-color:var(--tinta)}
.nota{color:var(--apagado);font-size:13px;text-align:center;margin:14px 0 0}
@media (min-width:760px){
  .contenedor{padding:0 40px}
  .marca{font-size:24px;letter-spacing:.26em}
  .aviso span+span{display:inline}
  .heroe{--prop-heroe:16 / 7}
  .heroe .texto{position:absolute;left:max(40px,calc((100% - 1240px) / 2 + 40px));bottom:64px;max-width:600px;padding:0}
  .heroe h1{font-size:68px}
  .categorias{gap:28px}
  .categoria b{font-size:26px;margin-top:14px}
  .categoria b svg{display:block}
  .rejilla{grid-template-columns:repeat(3,minmax(0,1fr));gap:48px 28px}
  .taller{grid-template-columns:1fr 1fr;gap:64px}
  .pie{padding:64px 40px 40px}
  .pie .cols{grid-template-columns:repeat(4,minmax(0,1fr))}
  .ficha{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:64px;padding-top:28px}
  .info{padding-top:24px}
  .cesta{grid-template-columns:minmax(0,1.6fr) minmax(300px,1fr);gap:56px}
  .linea{grid-template-columns:140px minmax(0,1fr)}
}
@media (min-width:1100px){
  .cab nav{display:flex}
  .solo-movil{display:none}
  .solo-ord{display:inline-flex}
  .marca{font-size:28px;letter-spacing:.28em}
  .rejilla.cuatro{grid-template-columns:repeat(4,minmax(0,1fr))}
  .heroe h1{font-size:84px}
}
"""

COLORES = {"Coñac": "#9a5b34", "Negro": "#2a2522", "Arena": "#c9a77f", "Oliva": "#5d6243", "Burdeos": "#6e2f2f"}
FONDOS = ["#E8DFD3", "#E3DACD", "#ECE5DA", "#E6DED2"]
PRODUCTOS = [
    ("Bolso Alba", "bolso", "Coñac", 245), ("Cartera Duna", "cartera", "Negro", 89), ("Bandolera Vela", "bandolera", "Arena", 175),
    ("Cinturón Ronda", "cinturon", "Coñac", 69), ("Bolso Alba", "bolso", "Negro", 245), ("Cartera Duna", "cartera", "Oliva", 89),
    ("Bandolera Vela", "bandolera", "Negro", 175), ("Bolso Lienzo", "bolso", "Burdeos", 210), ("Tarjetero Brisa", "cartera", "Arena", 45),
]

def _tarjeta(p, i, enlace, colores=True):
    nombre, tipo, color, precio = p
    puntos = "".join(f'<i style="background: {COLORES[c]}"></i>' for c in ("Coñac", "Negro", "Arena")) if colores else ""
    return (f'<a class="tarjeta" href="{enlace("producto")}">{dibujo(tipo, COLORES[color], FONDOS[i % 4], f"{nombre} en color {color.lower()}")}'
            f'<div class="nombre">{nombre}</div><div class="det">{color}</div><div class="precio num">{euros(precio)}</div>'
            f'{f"<div class=\"puntos\" aria-hidden=\"true\">{puntos}</div>" if colores else ""}</a>')

def _cabecera(enlace):
    return f'''<div class="aviso versalitas"><span>Envío gratuito desde 150 €</span><span>Hecho a mano en Ubrique</span></div>
<header class="contenedor cab">
<div style="display: flex; align-items: center">
<button class="icono-btn solo-movil" aria-label="Abrir el menú">{icono("menu")}</button>
<nav aria-label="Principal"><a href="{enlace("coleccion")}">Bolsos</a><a href="{enlace("coleccion")}">Pequeña piel</a><a href="{enlace("coleccion")}">Cinturones</a><a href="{enlace("portada")}">El taller</a></nav>
</div>
<a class="marca" href="{enlace("portada")}">{TIENDA}</a>
<div class="iconos">
<button class="icono-btn" aria-label="Buscar">{icono("buscar")}</button>
<button class="icono-btn solo-ord" aria-label="Tu cuenta">{icono("cuenta")}</button>
<a class="icono-btn" href="{enlace("carrito")}" aria-label="Tu cesta, 2 piezas">{icono("cesta")}<span class="cuenta-cesta">2</span></a>
</div>
</header>'''

def _pie(enlace):
    return f'''<section class="boletin"><h2 class="serif">Cartas desde el taller</h2><p>Una vez al mes: piezas nuevas, cuidados de la piel y lo que pasa en el taller.</p>
<form class="campo-linea"><label class="vis" for="correo-boletin">Tu correo</label><input id="correo-boletin" type="email" placeholder="Tu correo electrónico" autocomplete="email"><button type="button">Apuntarme</button></form></section>
<footer class="pie"><div class="cols">
<div><h3>Tienda</h3><a href="{enlace("coleccion")}">Bolsos</a><a href="{enlace("coleccion")}">Pequeña piel</a><a href="{enlace("coleccion")}">Cinturones</a></div>
<div><h3>Ayuda</h3><a href="{enlace("portada")}">Envíos</a><a href="{enlace("portada")}">Devoluciones</a><a href="{enlace("portada")}">Contacto</a></div>
<div><h3>Casa Albar</h3><a href="{enlace("portada")}">El taller</a><a href="{enlace("portada")}">Cuidar la piel</a></div>
<div><h3>Síguenos</h3><a href="{enlace("portada")}">Instagram</a><a href="{enlace("portada")}">Pinterest</a></div>
</div><div class="fin">© 2026 Casa Albar · Tienda de ejemplo hecha con ZOCO</div></footer>'''

def construir(enlace):
    cab, pie = _cabecera(enlace), _pie(enlace)
    portada = f'''<div class="raiz">{cab}
<section class="heroe">{dibujo("bolso", COLORES["Coñac"], "#E2D6C5", "Bolso Alba en color coñac sobre fondo de piedra", "var(--prop-heroe)", "xMaxYMax meet")}
<div class="texto"><div class="versalitas">Colección de otoño</div><h1 class="serif">Piel que se queda contigo</h1><a class="boton" href="{enlace("coleccion")}">Ver la colección</a></div></section>
<section class="intro"><p class="serif">Curtida con extractos vegetales y cosida a mano, pieza a pieza, en un taller de la sierra de Cádiz.</p></section>
<section class="contenedor seccion"><div class="categorias">
<a class="categoria" href="{enlace("coleccion")}">{dibujo("bolso", COLORES["Arena"], FONDOS[2], "Bolsos", "1 / 1")}<b>Bolsos {icono("flecha", 20)}</b></a>
<a class="categoria" href="{enlace("coleccion")}">{dibujo("cartera", COLORES["Negro"], FONDOS[0], "Pequeña piel", "1 / 1")}<b>Pequeña piel {icono("flecha", 20)}</b></a>
<a class="categoria" href="{enlace("coleccion")}">{dibujo("cinturon", COLORES["Coñac"], FONDOS[1], "Cinturones", "1 / 1")}<b>Cinturones {icono("flecha", 20)}</b></a>
</div></section>
<section class="contenedor seccion"><div class="titulo-sec"><h2 class="serif">Lo más querido</h2><a class="subrayado" href="{enlace("coleccion")}">Ver todo</a></div>
<div class="rejilla cuatro">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate(PRODUCTOS[:4]))}</div></section>
<section class="contenedor seccion taller">{dibujo("cartera", COLORES["Coñac"], "#DDD0BE", "Cartera Duna sobre la mesa del taller", "5 / 4", "xMidYMid meet")}
<div><div class="versalitas">El taller</div><h2 class="serif">Tres artesanos, una mesa y el tiempo que haga falta</h2>
<p>Cada pieza la corta, la cose y la remata la misma persona. Por eso no hacemos más de cuarenta bolsos al mes, y por eso duran.</p>
<a class="boton claro" href="{enlace("portada")}">Conocer el taller</a></div></section>
{pie}</div>'''

    coleccion = f'''<div class="raiz">{cab}
<main class="contenedor"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a> / La colección</nav>
<div class="cabecera-col"><h1 class="serif">La colección</h1><p>Bolsos, pequeña piel y cinturones para todos los días, en piel curtida con extractos vegetales. Cuanto más se usan, más bonitas se vuelven.</p></div>
<div class="barra-col"><span class="num">9 piezas</span><div class="acciones"><button>{icono("filtro", 18)}Filtrar</button><button>Ordenar: destacados {icono("abajo", 16)}</button></div></div>
<div class="rejilla">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate(PRODUCTOS))}</div>
<div style="height: 88px"></div></main>{pie}</div>'''

    producto = f'''<div class="raiz">{cab}
<main class="contenedor"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a> / <a href="{enlace("coleccion")}">La colección</a> / Bolso Alba</nav>
<div class="ficha"><div>{dibujo("bolso", COLORES["Coñac"], FONDOS[0], "Bolso Alba en color coñac, de frente")}
<div class="miniaturas"><a class="activa" href="{enlace("producto")}" aria-label="Foto 1">{dibujo("bolso", COLORES["Coñac"], FONDOS[0], "De frente", "1 / 1")}</a><a href="{enlace("producto")}" aria-label="Foto 2">{dibujo("bolso", COLORES["Coñac"], FONDOS[1], "De lado", "1 / 1")}</a><a href="{enlace("producto")}" aria-label="Foto 3">{dibujo("bolso", COLORES["Coñac"], FONDOS[2], "Por detrás", "1 / 1")}</a></div></div>
<div class="info"><div class="versalitas" style="color: var(--apagado)">Bolsos</div><h1 class="serif">Bolso Alba</h1><div class="precio num">{euros(245)}</div>
<p class="desc">Un bolso de mano amplio y sencillo, con asas cosidas a mano y un bolsillo interior para lo pequeño. Cabe un portátil de 13 pulgadas.</p>
<div class="etq">Color: <b style="font-weight: 500">Coñac</b></div>
<div class="colores"><button class="color" aria-pressed="true" aria-label="Coñac"><i style="background: #9a5b34"></i></button><button class="color" aria-pressed="false" aria-label="Negro"><i style="background: #2a2522"></i></button><button class="color" aria-pressed="false" aria-label="Arena"><i style="background: #c9a77f"></i></button></div>
<a class="boton ancho" href="{enlace("carrito")}">Añadir a la cesta · {euros(245)}</a>
<div class="garantias"><span>{icono("camion", 18)}Envío en 2 a 4 días laborables</span><span>{icono("volver", 18)}Devolución gratuita durante 30 días</span></div>
<details open><summary>Materiales y medidas {icono("abajo", 16)}</summary><p>Piel de vacuno curtida con extractos vegetales, forro de algodón y herrajes de latón. 38 × 30 × 12 cm. Asas de 24 cm.</p></details>
<details><summary>Cuidados {icono("abajo", 16)}</summary><p>Límpialo con un paño seco y nútrelo con cera dos veces al año.</p></details>
<details><summary>Envío y devoluciones {icono("abajo", 16)}</summary><p>Gratis desde 150 €. Tienes 30 días para devolverlo.</p></details>
</div></div>
<section class="seccion"><div class="titulo-sec"><h2 class="serif">Completa el conjunto</h2></div><div class="rejilla cuatro">{"".join(_tarjeta(p, i + 1, enlace, False) for i, p in enumerate(PRODUCTOS[1:5]))}</div></section>
</main>{pie}</div>'''

    def _linea(nombre, tipo, color, precio, i):
        return (f'<div class="linea"><a href="{enlace("producto")}">{dibujo(tipo, COLORES[color], FONDOS[i], nombre, "1 / 1")}</a><div>'
                f'<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px"><a class="nombre" href="{enlace("producto")}">{nombre}</a><span class="num">{euros(precio)}</span></div>'
                f'<div class="det">{color}</div><div class="abajo"><div class="cantidad"><button aria-label="Una menos">{icono("menos", 16)}</button><span class="num">1</span><button aria-label="Una más">{icono("mas", 16)}</button></div>'
                f'<button class="quitar">Quitar</button></div></div></div>')
    carrito = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="cesta"><div><h1 class="serif">Tu cesta</h1>
<div>{_linea("Bolso Alba", "bolso", "Coñac", 245, 0)}{_linea("Cinturón Ronda", "cinturon", "Coñac", 69, 1)}</div>
<a class="subrayado" href="{enlace("coleccion")}" style="margin-top: 16px">Seguir mirando</a></div>
<aside class="resumen" aria-label="Resumen"><h2 class="serif" style="font-size: 28px; margin: 0 0 18px">Resumen</h2>
<dl><dt>Subtotal</dt><dd class="num">{euros(314)}</dd><dt>Envío</dt><dd>Gratis</dd><dt class="total">Total</dt><dd class="total num">{euros(314)}</dd></dl>
<label class="regalo"><input type="checkbox">Envolver para regalo, sin coste</label>
<a class="boton ancho" href="{enlace("carrito")}">Finalizar compra</a>
<p class="nota">Impuestos incluidos. Pago seguro con tarjeta o Bizum.</p></aside></div></main>{pie}</div>'''
    return {"portada": ("Casa Albar · Portada", portada), "coleccion": ("Casa Albar · La colección", coleccion),
            "producto": ("Casa Albar · Bolso Alba", producto), "carrito": ("Casa Albar · Tu cesta", carrito)}
