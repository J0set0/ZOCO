# Plantilla «Belleza»: colores suaves, formas redondas, rutinas e ingredientes a la vista.
# Tienda de ejemplo: Brote, cosmética natural.
from comun import icono, dibujo, euros

CLAVE, NOMBRE = "belleza", "Belleza"
FUENTES = "family=DM+Serif+Display:ital@0;1&family=DM+Sans:wght@400;500;600"
TIENDA = "Brote"

CSS = """
body{background:#F3E4DE}
.raiz{--fondo:#FBF3F0;--sup:#FFFFFF;--rosa:#F3E4DE;--tinta:#3B1F2B;--apagado:#76555F;--linea:#EAD8D1;--ciruela:#5A2A3C;--verde:#3F6B55;
  background:var(--fondo);color:var(--tinta);font:400 16px/1.55 'DM Sans',system-ui,sans-serif}
.serif{font-family:'DM Serif Display',Georgia,serif;font-weight:400;letter-spacing:-.005em}
.contenedor{max-width:1280px;margin:0 auto;padding:0 16px}
.aviso{background:var(--ciruela);color:#F8E9EE;text-align:center;font-size:13.5px;padding:9px 16px;font-weight:500}
.cab{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;min-height:68px}
.cab nav{display:none;gap:2px}
.cab nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:999px;font-weight:500}
.cab nav a:hover{background:var(--rosa)}
.logo{display:inline-flex;align-items:center;gap:8px;font-family:'DM Serif Display',Georgia,serif;font-size:32px;line-height:1;min-height:44px;color:var(--ciruela)}
.logo svg{color:var(--verde)}
.der{display:flex;justify-content:flex-end}
.globo{position:absolute;top:5px;right:3px;min-width:18px;height:18px;border-radius:9px;background:var(--ciruela);color:#fff;font-size:11px;font-weight:600;line-height:18px;text-align:center;padding:0 4px}
.solo-ord{display:none}
.heroe{display:grid;grid-template-columns:minmax(0,1fr);background:var(--rosa);border-radius:28px;overflow:hidden;margin:8px 0 0}
.heroe .texto{padding:28px 22px}
.etiqueta{display:inline-flex;align-items:center;gap:8px;background:var(--sup);border-radius:999px;padding:6px 14px;font-size:13px;font-weight:600;color:var(--verde)}
.heroe h1{font-size:48px;line-height:1.02;margin:16px 0 12px}
.heroe h1 em{color:#9E3A5B}
.heroe p{color:var(--apagado);margin:0 0 22px;max-width:40ch}
.botones{display:flex;gap:10px;flex-wrap:wrap}
.boton{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:0 26px;border-radius:999px;font-weight:600;white-space:nowrap;border:1.5px solid transparent}
.boton.ciruela{background:var(--ciruela);color:#fff}
.boton.borde{border-color:var(--ciruela);color:var(--ciruela)}
.boton.ancho{width:100%}
.heroe .foto{position:relative}
.seccion{padding-top:56px}
.titulo-sec{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:20px}
.titulo-sec h2{font-size:34px;line-height:1.05;margin:0}
.ver{display:inline-flex;align-items:center;gap:6px;min-height:44px;font-weight:600;color:var(--ciruela);white-space:nowrap}
.pieles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.piel{display:flex;align-items:center;gap:12px;background:var(--sup);border:1px solid var(--linea);border-radius:20px;padding:12px 14px;min-height:72px}
.piel i{width:44px;height:44px;border-radius:50%;flex:none}
.piel b{display:block;font-weight:600}
.piel span{font-size:13px;color:var(--apagado)}
.rejilla{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 10px}
.tarjeta{display:flex;flex-direction:column;background:var(--sup);border-radius:22px;overflow:hidden;border:1px solid var(--linea)}
.tarjeta .foto{display:block;position:relative}
.tarjeta .cosa{position:absolute;top:10px;left:10px;background:var(--sup);border-radius:999px;padding:3px 10px;font-size:12px;font-weight:600;color:var(--verde)}
.tarjeta .c{padding:12px 14px 14px;display:flex;flex-direction:column;gap:2px;flex:1}
.tarjeta .nombre{font-family:'DM Serif Display',Georgia,serif;font-size:19px;line-height:1.15;display:flex;align-items:center;min-height:44px}
.tarjeta .det{font-size:13px;color:var(--apagado)}
.tarjeta .abajo{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto;padding-top:10px}
.tarjeta .add{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;background:var(--ciruela);color:#fff;flex:none}
.ingredientes{background:var(--sup);border-radius:28px;padding:28px 18px;display:grid;grid-template-columns:minmax(0,1fr);gap:20px}
.ingrediente{display:grid;grid-template-columns:72px minmax(0,1fr);gap:14px;align-items:center}
.ingrediente i{width:72px;height:72px;border-radius:50%;display:grid;place-items:center;color:#fff}
.ingrediente b{font-family:'DM Serif Display',Georgia,serif;font-weight:400;font-size:22px;display:block}
.ingrediente span{color:var(--apagado);font-size:14px}
.rutina{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.paso{display:grid;grid-template-columns:96px minmax(0,1fr);gap:14px;align-items:center;background:var(--sup);border:1px solid var(--linea);border-radius:22px;padding:10px;}
.paso .foto{border-radius:16px;overflow:hidden}
.paso em{font-style:normal;font-size:13px;font-weight:600;color:var(--verde)}
.paso b{display:block;font-family:'DM Serif Display',Georgia,serif;font-weight:400;font-size:21px;line-height:1.1}
.paso span{font-size:14px;color:var(--apagado)}
.pie{margin-top:64px;background:var(--rosa);border-radius:28px 28px 0 0;padding:40px 16px 24px}
.pie .cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;max-width:1216px;margin:0 auto}
.pie h3{font-size:15px;margin:0 0 4px}
.pie a{display:flex;align-items:center;min-height:44px;color:var(--apagado)}
.pie .boletin{grid-column:1 / -1}
.pie .boletin p{color:var(--apagado);margin:0 0 12px}
.campo{display:flex;gap:8px;background:var(--sup);border-radius:999px;padding:5px;border:1px solid var(--linea);max-width:440px}
.campo input{flex:1;min-width:0;border:0;background:transparent;padding:0 14px;color:var(--tinta)}
.campo .boton{min-height:46px;padding:0 18px}
.pie .fin{max-width:1216px;margin:24px auto 0;padding-top:16px;border-top:1px solid var(--linea);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:13px;color:var(--apagado)}
.cab-col{text-align:center;padding:28px 0 6px}
.cab-col h1{font-size:44px;margin:0;line-height:1}
.cab-col p{color:var(--apagado);margin:10px auto 0;max-width:46ch}
.chips{display:flex;gap:8px;overflow-x:auto;padding:18px 0;scrollbar-width:none;justify-content:flex-start}
.chip{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 18px;border-radius:999px;background:var(--sup);border:1px solid var(--linea);font-weight:500;white-space:nowrap}
.chip i{width:12px;height:12px;border-radius:50%}
.chip.activo{background:var(--ciruela);color:#fff;border-color:var(--ciruela)}
.barra-col{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:16px;color:var(--apagado)}
.barra-col button{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid var(--linea);background:var(--sup);color:var(--tinta);font-weight:500;white-space:nowrap}
.ficha{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;padding:16px 0 8px}
.galeria .principal{border-radius:28px;overflow:hidden}
.miniaturas{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:8px}
.miniaturas a{display:block;border-radius:16px;overflow:hidden;border:2px solid transparent}
.miniaturas a.activa{border-color:var(--ciruela)}
.migas{font-size:13px;color:var(--apagado)}
.migas a{display:inline-flex;align-items:center;min-height:44px}
.info h1{font-size:44px;line-height:1.02;margin:2px 0 10px}
.cosas{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}
.cosas span{background:var(--rosa);border-radius:999px;padding:4px 12px;font-size:13px;font-weight:500}
.info .desc{color:var(--apagado);margin:0 0 18px}
.etq{font-weight:600;font-size:14px;margin-bottom:8px}
.tamanos{display:flex;gap:8px;margin-bottom:16px}
.tamanos button{min-height:48px;padding:0 20px;border-radius:999px;border:1.5px solid var(--linea);background:var(--sup);color:var(--tinta);font-weight:600}
.tamanos button[aria-pressed=true]{border-color:var(--ciruela);background:var(--ciruela);color:#fff}
.compra{display:grid;gap:8px;margin-bottom:16px}
.compra label{display:flex;align-items:center;gap:12px;border:1.5px solid var(--linea);border-radius:18px;padding:12px 14px;background:var(--sup);min-height:64px}
.compra label.elegida{border-color:var(--ciruela)}
.compra input{width:20px;height:20px;accent-color:var(--ciruela);flex:none}
.compra b{font-weight:600}
.compra .p{margin-left:auto;text-align:right;white-space:nowrap}
.compra small{display:block;color:var(--verde);font-size:12.5px;font-weight:600}
details{background:var(--sup);border:1px solid var(--linea);border-radius:18px;padding:0 16px;margin-bottom:8px}
summary{list-style:none;display:flex;justify-content:space-between;align-items:center;min-height:56px;cursor:pointer;font-weight:600}
summary::-webkit-details-marker{display:none}
details p{color:var(--apagado);margin:0 0 16px}
.cesta{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;padding:20px 0 0}
.cesta h1{font-size:44px;margin:0 0 14px;line-height:1}
.caja{background:var(--sup);border:1px solid var(--linea);border-radius:24px;padding:8px 16px}
.linea{display:grid;grid-template-columns:84px minmax(0,1fr);gap:14px;padding:14px 0;border-bottom:1px solid var(--linea)}
.linea:last-child{border-bottom:0}
.linea .min{border-radius:16px;overflow:hidden;display:block}
.linea .nombre{display:inline-flex;align-items:center;min-height:44px;font-family:'DM Serif Display',Georgia,serif;font-size:19px;line-height:1.15}
.linea .det{color:var(--apagado);font-size:13px}
.linea .abajo{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px}
.cantidad{display:inline-flex;align-items:center;border:1px solid var(--linea);border-radius:999px}
.cantidad button{width:44px;height:44px;border:0;background:none;display:inline-flex;align-items:center;justify-content:center;color:var(--tinta)}
.cantidad span{min-width:22px;text-align:center}
.quitar{background:none;border:0;color:var(--apagado);min-height:44px;font-size:13px;text-decoration:underline;text-underline-offset:4px}
.muestras{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:6px 0 4px}
.muestras label{display:flex;flex-direction:column;align-items:center;gap:6px;border:1.5px solid var(--linea);border-radius:16px;padding:10px 6px;text-align:center;font-size:13px;line-height:1.2;min-height:44px}
.muestras label.elegida{border-color:var(--ciruela);background:#FBF0F3}
.muestras input{width:18px;height:18px;accent-color:var(--ciruela)}
.resumen dl{display:grid;grid-template-columns:1fr auto;gap:10px 0;margin:8px 0 16px}
.resumen dt{color:var(--apagado)}
.resumen dd{margin:0;text-align:right}
.resumen .total{color:var(--tinta);font-size:20px;font-weight:600;padding-top:12px;border-top:1px solid var(--linea)}
.nota{color:var(--apagado);font-size:13px;text-align:center;margin:12px 0}
@media (min-width:760px){
  .contenedor{padding:0 32px}
  .cab{min-height:80px}
  .heroe{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:center;margin-top:12px}
  .heroe .texto{padding:56px}
  .heroe h1{font-size:72px}
  .pieles{grid-template-columns:repeat(4,minmax(0,1fr))}
  .rejilla{grid-template-columns:repeat(4,minmax(0,1fr));gap:20px}
  .ingredientes{grid-template-columns:repeat(3,minmax(0,1fr));padding:36px}
  .rutina{grid-template-columns:repeat(3,minmax(0,1fr))}
  .titulo-sec h2{font-size:44px}
  .pie{padding:56px 32px 28px}
  .pie .cols{grid-template-columns:minmax(0,1.6fr) repeat(3,minmax(0,1fr))}
  .pie .boletin{grid-column:auto}
  .cab-col h1{font-size:64px}
  .ficha{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:48px}
  .info h1{font-size:56px}
  .cesta{grid-template-columns:minmax(0,1.5fr) minmax(320px,1fr);gap:32px}
  .cesta h1{font-size:60px}
}
@media (min-width:1100px){
  .cab nav{display:flex}
  .solo-movil,.cab .solo-movil{display:none}
  .solo-ord{display:inline-flex}
}
"""

COL = {"rosa": "#e8b4b8", "melocoton": "#f3d1c4", "cereza": "#b0274f", "azahar": "#e9a6a1", "menta": "#cfe0d4", "lila": "#c7b8e0", "teja": "#a8432c", "lavanda": "#b9a7d6"}
FONDO = ["#F7E6E1", "#F4EAE4", "#F2E7EC", "#EEF0EA"]
P = [("Sérum de rosa mosqueta", "bote", "rosa", 29, "Piel seca", "30 ml"), ("Crema de avena", "tarro", "melocoton", 24, "Piel sensible", "50 ml"),
     ("Bálsamo labial cereza", "pintalabios", "cereza", 12, "Con color", "4 g"), ("Agua de azahar", "perfume", "azahar", 38, "Nuevo", "100 ml"),
     ("Limpiador suave", "bote", "menta", 18, "Todo tipo", "200 ml"), ("Mascarilla de arcilla", "tarro", "lila", 21, "Piel grasa", "75 ml"),
     ("Labial teja", "pintalabios", "teja", 16, "Mate", "4 g"), ("Bruma de lavanda", "perfume", "lavanda", 32, "Para dormir", "100 ml")]

def _tarjeta(p, i, enlace):
    nombre, tipo, color, precio, cosa, cant = p
    return (f'<article class="tarjeta"><a class="foto" href="{enlace("producto")}">{dibujo(tipo, COL[color], FONDO[i % 4], nombre, "1 / 1")}<span class="cosa">{cosa}</span></a>'
            f'<div class="c"><a class="nombre" href="{enlace("producto")}">{nombre}</a><span class="det">{cant}</span>'
            f'<div class="abajo"><b class="num">{euros(precio)}</b><a class="add" href="{enlace("carrito")}" aria-label="Añadir {nombre}">{icono("mas", 20, 2)}</a></div></div></article>')

def _cabecera(enlace):
    return f'''<div class="aviso">Envío gratis desde 35 € · Muestras de regalo</div>
<header class="contenedor cab"><div><button class="icono-btn solo-movil" aria-label="Abrir el menú">{icono("menu")}</button>
<nav aria-label="Principal"><a href="{enlace("coleccion")}">Cara</a><a href="{enlace("coleccion")}">Labios</a><a href="{enlace("coleccion")}">Cuerpo</a><a href="{enlace("portada")}">Rutinas</a></nav></div>
<a class="logo" href="{enlace("portada")}">{icono("hoja", 24, 1.8)}brote</a>
<div class="der"><button class="icono-btn solo-ord" aria-label="Buscar">{icono("buscar")}</button><a class="icono-btn solo-ord" href="{enlace("portada")}" aria-label="Favoritos">{icono("corazon")}</a>
<a class="icono-btn" href="{enlace("carrito")}" aria-label="Tu cesta, 2 productos">{icono("cesta")}<span class="globo">2</span></a></div></header>'''

def _pie(enlace):
    return f'''<footer class="pie"><div class="cols"><div class="boletin"><h3 class="serif" style="font-size: 28px; font-weight: 400; margin: 0 0 6px">Consejos para tu piel</h3><p>Una carta al mes con rutinas sencillas y lo nuevo de Brote.</p>
<form class="campo"><label class="vis" for="correo-brote">Tu correo</label><input id="correo-brote" type="email" placeholder="Tu correo" autocomplete="email"><button class="boton ciruela" type="button">Apuntarme</button></form></div>
<div><h3>Tienda</h3><a href="{enlace("coleccion")}">Cara</a><a href="{enlace("coleccion")}">Labios</a><a href="{enlace("coleccion")}">Cuerpo</a></div>
<div><h3>Ayuda</h3><a href="{enlace("portada")}">Envíos</a><a href="{enlace("portada")}">Devoluciones</a><a href="{enlace("portada")}">Contacto</a></div>
<div><h3>Brote</h3><a href="{enlace("portada")}">Ingredientes</a><a href="{enlace("portada")}">Instagram</a></div></div>
<div class="fin"><span>© 2026 Brote · Tienda de ejemplo hecha con ZOCO</span><span>Hecho en Valencia, sin probar en animales</span></div></footer>'''

def construir(enlace):
    cab, pie = _cabecera(enlace), _pie(enlace)
    portada = f'''<div class="raiz">{cab}
<main class="contenedor"><section class="heroe"><div class="texto"><span class="etiqueta">{icono("hoja", 16, 2)}Cosmética natural</span><h1 class="serif">Tu piel, <em>sin prisas</em></h1>
<p>Fórmulas cortas, con ingredientes que se entienden. Pequeñas tandas hechas en Valencia.</p><div class="botones"><a class="boton ciruela" href="{enlace("coleccion")}">Descubrir</a><a class="boton borde" href="{enlace("portada")}">Encuentra tu rutina</a></div></div>
<div class="foto">{dibujo("perfume", COL["azahar"], "#F3E4DE", "Agua de azahar", "1 / 1", "xMidYMid meet")}</div></section>
<section class="seccion"><div class="titulo-sec"><h2 class="serif">¿Cómo es tu piel?</h2></div><div class="pieles">
<a class="piel" href="{enlace("coleccion")}"><i style="background: #F3D1C4"></i><span><b>Seca</b>Pide agua y grasa</span></a><a class="piel" href="{enlace("coleccion")}"><i style="background: #CFE0D4"></i><span><b>Mixta</b>Brilla en la zona T</span></a>
<a class="piel" href="{enlace("coleccion")}"><i style="background: #C7B8E0"></i><span><b>Grasa</b>Brillos y poros</span></a><a class="piel" href="{enlace("coleccion")}"><i style="background: #E8B4B8"></i><span><b>Sensible</b>Se enrojece fácil</span></a></div></section>
<section class="seccion"><div class="titulo-sec"><h2 class="serif">Los favoritos</h2><a class="ver" href="{enlace("coleccion")}">Ver todo {icono("flecha", 16)}</a></div><div class="rejilla">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate(P[:4]))}</div></section>
<section class="seccion"><div class="ingredientes">
<div class="ingrediente"><i style="background: #C9767E">{icono("hoja", 28)}</i><div><b>Rosa mosqueta</b><span>Aceite que ayuda a la piel seca y a las marcas.</span></div></div>
<div class="ingrediente"><i style="background: #B98A4E">{icono("hoja", 28)}</i><div><b>Avena</b><span>Calma la piel sensible y quita el picor.</span></div></div>
<div class="ingrediente"><i style="background: #3F6B55">{icono("hoja", 28)}</i><div><b>Azahar</b><span>Agua floral que refresca y huele a primavera.</span></div></div></div></section>
<section class="seccion"><div class="titulo-sec"><h2 class="serif">Tu rutina en tres pasos</h2></div><div class="rutina">
<a class="paso" href="{enlace("producto")}"><span class="foto">{dibujo("bote", COL["menta"], FONDO[3], "Limpiador suave", "1 / 1")}</span><span><em>Paso 1</em><b>Limpia</b><span>Limpiador suave, mañana y noche</span></span></a>
<a class="paso" href="{enlace("producto")}"><span class="foto">{dibujo("bote", COL["rosa"], FONDO[0], "Sérum de rosa mosqueta", "1 / 1")}</span><span><em>Paso 2</em><b>Trata</b><span>Tres gotas de sérum</span></span></a>
<a class="paso" href="{enlace("producto")}"><span class="foto">{dibujo("tarro", COL["melocoton"], FONDO[1], "Crema de avena", "1 / 1")}</span><span><em>Paso 3</em><b>Hidrata</b><span>Crema de avena para cerrar</span></span></a></div></section>
</main>{pie}</div>'''

    coleccion = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="cab-col"><h1 class="serif">Cuidado de la cara</h1><p>Limpiadores, sérums y cremas para cada tipo de piel. Todo con ingredientes de origen natural.</p></div>
<div class="chips"><a class="chip activo" href="{enlace("coleccion")}">Todo</a><a class="chip" href="{enlace("coleccion")}"><i style="background: #F3D1C4"></i>Piel seca</a><a class="chip" href="{enlace("coleccion")}"><i style="background: #CFE0D4"></i>Mixta</a><a class="chip" href="{enlace("coleccion")}"><i style="background: #C7B8E0"></i>Grasa</a><a class="chip" href="{enlace("coleccion")}"><i style="background: #E8B4B8"></i>Sensible</a></div>
<div class="barra-col"><span class="num">8 productos</span><button>Ordenar {icono("abajo", 16)}</button></div>
<div class="rejilla">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate(P))}</div></main>{pie}</div>'''

    producto = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="ficha"><div class="galeria"><div class="principal">{dibujo("bote", COL["rosa"], FONDO[0], "Sérum de rosa mosqueta", "1 / 1")}</div>
<div class="miniaturas">{"".join(f'<a class="{"activa" if i == 0 else ""}" href="{enlace("producto")}" aria-label="Foto {i + 1}">{dibujo(t, COL[c], FONDO[i], "Foto del sérum", "1 / 1")}</a>' for i, (t, c) in enumerate([("bote", "rosa"), ("bote", "azahar"), ("tarro", "rosa"), ("bote", "melocoton")]))}</div></div>
<div class="info"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a> · <a href="{enlace("coleccion")}">Cara</a> · Sérums</nav>
<h1 class="serif">Sérum de rosa mosqueta</h1><div class="cosas"><span>Piel seca</span><span>Marcas y manchas</span><span>Vegano</span></div>
<p class="desc">Un sérum ligero con aceite de rosa mosqueta y vitamina E. Se absorbe en un minuto y deja la piel suave, sin brillo.</p>
<div class="etq">Tamaño</div><div class="tamanos"><button aria-pressed="true">30 ml</button><button aria-pressed="false">50 ml</button></div>
<div class="compra"><label class="elegida"><input type="radio" name="compra" checked><span><b>Compra única</b></span><span class="p num">{euros(29)}</span></label>
<label><input type="radio" name="compra"><span><b>Cada 2 meses</b><small>Ahorras un 10 %</small></span><span class="p num">{euros(26.10)}</span></label></div>
<a class="boton ciruela ancho" href="{enlace("carrito")}">Añadir a la cesta</a><p class="nota">Envío gratis desde 35 € · Muestras de regalo</p>
<details open><summary>Cómo se usa {icono("abajo", 16)}</summary><p>Tres gotas por la noche sobre la piel limpia. Masajea hasta que se absorba.</p></details>
<details><summary>Ingredientes {icono("abajo", 16)}</summary><p>Aceite de rosa mosqueta, aceite de jojoba, vitamina E y aceite esencial de geranio.</p></details></div></div>
<section class="seccion" style="padding-top: 40px"><div class="titulo-sec"><h2 class="serif">Completa tu rutina</h2></div><div class="rejilla">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate([P[4], P[1], P[5], P[3]]))}</div></section>
</main>{pie}</div>'''

    def _linea(p, i):
        nombre, tipo, color, precio, _, cant = p
        return (f'<div class="linea"><a class="min" href="{enlace("producto")}">{dibujo(tipo, COL[color], FONDO[i], nombre, "1 / 1")}</a><div>'
                f'<div style="display: flex; justify-content: space-between; gap: 10px; align-items: center"><a class="nombre" href="{enlace("producto")}">{nombre}</a><span class="num">{euros(precio)}</span></div>'
                f'<div class="det">{cant}</div><div class="abajo"><div class="cantidad"><button aria-label="Una menos">{icono("menos", 16)}</button><span class="num">1</span><button aria-label="Una más">{icono("mas", 16)}</button></div>'
                f'<button class="quitar">Quitar</button></div></div></div>')
    carrito = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="cesta"><div><h1 class="serif">Tu cesta</h1><div class="caja">{_linea(P[0], 0)}{_linea(P[1], 1)}</div>
<div class="caja" style="margin-top: 12px; padding: 16px"><b style="display: block; margin-bottom: 4px">Elige tu muestra de regalo</b><div class="muestras">
<label class="elegida"><input type="radio" name="muestra" checked>Limpiador suave</label><label><input type="radio" name="muestra">Bruma de lavanda</label><label><input type="radio" name="muestra">Mascarilla de arcilla</label></div></div></div>
<aside class="caja resumen" style="padding: 20px; align-self: start" aria-label="Resumen"><h2 class="serif" style="font-size: 28px; font-weight: 400; margin: 0">Resumen</h2>
<dl><dt>Subtotal</dt><dd class="num">{euros(53)}</dd><dt>Envío</dt><dd>Gratis</dd><dt>Muestra</dt><dd>De regalo</dd><dt class="total">Total</dt><dd class="total num">{euros(53)}</dd></dl>
<a class="boton ciruela ancho" href="{enlace("carrito")}">Finalizar compra</a><p class="nota">Impuestos incluidos. Tarjeta, Bizum o PayPal.</p></aside></div></main>{pie}</div>'''
    return {"portada": ("Brote · Portada", portada), "coleccion": ("Brote · Cuidado de la cara", coleccion),
            "producto": ("Brote · Sérum de rosa mosqueta", producto), "carrito": ("Brote · Tu cesta", carrito)}
