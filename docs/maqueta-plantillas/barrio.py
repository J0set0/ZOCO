# Plantilla «Alegre y de barrio»: colores vivos, formas redondas y pegatinas, con el horario y la recogida en tienda a la vista.
# Tienda de ejemplo: La Despensa de Rosa, tienda de barrio.
from comun import icono, dibujo, euros

CLAVE, NOMBRE = "barrio", "Alegre y de barrio"
FUENTES = "family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,800&family=Inter:wght@400;500;600"
TIENDA = "La Despensa de Rosa"

CSS = """
body{background:#2F7D5B}
.raiz{--fondo:#FFF7EA;--sup:#FFFFFF;--tinta:#2A1E14;--apagado:#6B5644;--linea:#EADCC4;--tomate:#C8381F;--mostaza:#F5B83D;--verde:#2F7D5B;--rosa:#F7C6C0;
  background:var(--fondo);color:var(--tinta);font:400 16px/1.55 Inter,system-ui,sans-serif}
.gordo{font-family:'Bricolage Grotesque',Inter,sans-serif;font-weight:800;letter-spacing:-.03em}
.contenedor{max-width:1240px;margin:0 auto;padding:0 16px}
.horario{background:var(--mostaza);text-align:center;font-weight:600;font-size:14px;padding:9px 16px;display:flex;justify-content:center;gap:8px;align-items:center}
.cab{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:72px}
.logo{display:inline-flex;align-items:center;gap:10px;min-height:44px;font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:19px;line-height:1;letter-spacing:-.02em}
.logo i{display:inline-grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--tomate);color:#fff;font-style:normal;font-size:20px;transform:rotate(-8deg);flex:none}
.cab nav{display:none;gap:4px}
.cab nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border-radius:999px;font-weight:600}
.cab nav a:hover{background:#FBE8C8}
.cesta-btn{display:inline-flex;align-items:center;gap:8px;min-height:46px;padding:0 16px;border-radius:999px;background:var(--tinta);color:#fff;font-weight:600;white-space:nowrap}
.cesta-btn b{background:var(--mostaza);color:var(--tinta);border-radius:999px;min-width:22px;height:22px;display:inline-grid;place-items:center;font-size:12px}
.heroe{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:center;padding:16px 0 8px}
.heroe h1{font-size:46px;line-height:.98;margin:0 0 14px}
.heroe h1 span{color:var(--tomate)}
.heroe p{color:var(--apagado);margin:0 0 20px;max-width:40ch;font-size:17px}
.botones{display:flex;gap:10px;flex-wrap:wrap}
.boton{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:52px;padding:0 24px;border-radius:999px;font-weight:700;white-space:nowrap;border:2px solid var(--tinta)}
.boton.tomate{background:var(--tomate);color:#fff;border-color:var(--tomate)}
.boton.claro{background:transparent;color:var(--tinta)}
.boton.verde{background:var(--verde);color:#fff;border-color:var(--verde)}
.boton.ancho{width:100%}
.mancha{position:relative}
.mancha .forma{position:absolute;inset:6% 4%;background:var(--rosa);border-radius:58% 42% 55% 45% / 48% 58% 42% 52%}
.mancha svg{position:relative}
.pegatina{position:absolute;right:6%;top:8%;width:118px;height:118px;border-radius:50%;background:var(--mostaza);display:grid;place-items:center;text-align:center;font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:15px;line-height:1.05;padding:12px;transform:rotate(10deg);box-shadow:0 2px 0 var(--tinta)}
.seccion{padding-top:48px}
.titulo-sec{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:18px}
.titulo-sec h2{font-size:34px;margin:0;line-height:1}
.ver{display:inline-flex;align-items:center;gap:6px;min-height:44px;font-weight:700;color:var(--tomate);white-space:nowrap}
.burbujas{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.burbuja{display:flex;flex-direction:column;align-items:center;gap:8px;font-weight:700;text-align:center;font-size:14px}
.burbuja span{width:100%;max-width:140px;aspect-ratio:1;border-radius:50%;overflow:hidden;display:block;border:2px solid var(--tinta)}
.rejilla{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 10px}
.tarjeta{display:flex;flex-direction:column;background:var(--sup);border:2px solid var(--tinta);border-radius:22px;overflow:hidden;position:relative}
.tarjeta .foto{display:block}
.tarjeta .peg{position:absolute;top:8px;right:8px;background:var(--mostaza);border:2px solid var(--tinta);border-radius:999px;padding:2px 10px;font-weight:700;font-size:12px;transform:rotate(4deg)}
.tarjeta .c{padding:10px 12px 12px;border-top:2px solid var(--tinta);display:flex;flex-direction:column;gap:2px;flex:1}
.tarjeta .nombre{font-family:'Bricolage Grotesque',sans-serif;font-weight:700;font-size:18px;line-height:1.15;display:flex;align-items:center;min-height:44px}
.tarjeta .det{font-size:13px;color:var(--apagado)}
.tarjeta .abajo{display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:8px;gap:8px}
.tarjeta .abajo b{font-size:18px}
.tarjeta .add{display:inline-grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--tomate);color:#fff;flex:none}
.entrega{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.entrega div{border:2px solid var(--tinta);border-radius:22px;padding:18px;display:flex;gap:14px;align-items:flex-start}
.entrega i{display:inline-grid;place-items:center;width:52px;height:52px;border-radius:50%;flex:none}
.entrega b{color:var(--tinta);display:block;font-family:'Bricolage Grotesque',sans-serif;font-size:21px;line-height:1.1;margin-bottom:2px}
.entrega span{color:var(--apagado)}
.visita{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;background:var(--sup);border:2px solid var(--tinta);border-radius:26px;padding:18px;overflow:hidden}
.visita h2{font-size:32px;margin:0 0 8px;line-height:1}
.visita address{font-style:normal;color:var(--apagado);margin-bottom:12px}
.horas{width:100%;border-collapse:collapse;font-size:14.5px;margin-bottom:16px}
.horas th,.horas td{padding:7px 0;border-bottom:1px dashed var(--linea);text-align:left}
.horas td{text-align:right}
.horas th{font-weight:600}
.mapa{border-radius:18px;min-height:220px;position:relative;overflow:hidden;background:#E8EFD9;border:2px solid var(--tinta)}
.mapa i{position:absolute;background:#fff;border-radius:3px}
.mapa .pin{position:absolute;left:52%;top:40%;width:44px;height:44px;border-radius:50% 50% 50% 0;background:var(--tomate);transform:rotate(-45deg);border:2px solid var(--tinta)}
.mapa .pin::after{content:"";position:absolute;inset:12px;border-radius:50%;background:#fff}
.pie{margin-top:56px;background:var(--verde);color:#E3F1E9;padding:40px 16px 24px;border-radius:32px 32px 0 0;font-size:14.5px}
.pie .cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;max-width:1176px;margin:0 auto}
.pie h3{color:#fff;font-family:'Bricolage Grotesque',sans-serif;font-size:19px;margin:0 0 4px}
.pie a{display:flex;align-items:center;min-height:44px}
.pie .grande{grid-column:1 / -1;font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:40px;line-height:1;color:#fff;letter-spacing:-.03em}
.pie .fin{max-width:1176px;margin:20px auto 0;padding-top:16px;border-top:1px solid rgba(255,255,255,.25);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
.cab-col{display:flex;align-items:center;gap:14px;padding:18px 0 6px}
.cab-col h1{font-size:44px;margin:0;line-height:1}
.cab-col .sello{flex:none;width:72px;height:72px;border-radius:50%;background:var(--mostaza);border:2px solid var(--tinta);display:grid;place-items:center;transform:rotate(-8deg)}
.cab-col p{margin:4px 0 0;color:var(--apagado)}
.chips{display:flex;gap:8px;overflow-x:auto;padding:16px 0;scrollbar-width:none}
.chip{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:999px;border:2px solid var(--tinta);font-weight:700;white-space:nowrap;background:var(--sup)}
.chip.activo{background:var(--tinta);color:#fff}
.chip.t{background:#FDE3DE}.chip.m{background:#FDEBC4}.chip.v{background:#DDEEE5}
.ficha{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;padding:12px 0 8px}
.migas{font-size:13px;color:var(--apagado)}
.migas a{display:inline-flex;align-items:center;min-height:44px;font-weight:600;color:var(--tomate)}
.info h1{font-size:44px;line-height:1;margin:0 0 8px}
.info .precio{font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:30px;margin-bottom:12px}
.info .desc{color:var(--apagado);margin:0 0 16px}
.etq{font-weight:700;margin-bottom:8px}
.tamanos{display:flex;gap:8px;margin-bottom:16px}
.tamanos button{min-height:48px;padding:0 20px;border-radius:999px;border:2px solid var(--tinta);background:var(--sup);font-weight:700;color:var(--tinta)}
.tamanos button[aria-pressed=true]{background:var(--mostaza)}
.como{display:grid;gap:8px;margin-bottom:16px}
.como label{display:flex;gap:12px;align-items:center;border:2px solid var(--linea);border-radius:18px;padding:10px 14px;min-height:60px;background:var(--sup)}
.como label.elegida{border-color:var(--tinta)}
.como input{width:20px;height:20px;accent-color:var(--tomate);flex:none}
.como small{display:block;color:var(--apagado)}
.productor{display:flex;gap:14px;align-items:center;border:2px dashed var(--verde);border-radius:20px;padding:14px;margin-top:16px;background:#F1F7F2}
.productor i{display:inline-grid;place-items:center;width:52px;height:52px;border-radius:50%;background:var(--verde);color:#fff;flex:none}
.cesta{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;padding-top:16px}
.cesta h1{font-size:44px;margin:0 0 12px;line-height:1}
.caja{background:var(--sup);border:2px solid var(--tinta);border-radius:22px;padding:6px 16px}
.linea{display:grid;grid-template-columns:84px minmax(0,1fr);gap:14px;padding:14px 0;border-bottom:2px dashed var(--linea)}
.linea:last-child{border-bottom:0}
.linea .min{border-radius:16px;overflow:hidden;display:block;border:2px solid var(--tinta);align-self:start}
.linea .nombre{display:inline-flex;align-items:center;min-height:44px;font-family:'Bricolage Grotesque',sans-serif;font-weight:700;font-size:18px;line-height:1.15}
.linea .det{color:var(--apagado);font-size:13px}
.linea .abajo{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px}
.cantidad{display:inline-flex;align-items:center;border:2px solid var(--tinta);border-radius:999px}
.cantidad button{width:44px;height:44px;border:0;background:none;display:inline-flex;align-items:center;justify-content:center;color:var(--tinta)}
.cantidad span{min-width:22px;text-align:center;font-weight:700}
.quitar{background:none;border:0;color:var(--apagado);min-height:44px;font-size:13px;text-decoration:underline;text-underline-offset:4px}
.nota-campo label{display:block;font-weight:700;margin-bottom:6px}
.nota-campo textarea{width:100%;min-height:88px;border:2px solid var(--linea);border-radius:16px;padding:10px 12px;font:inherit;font-size:16px;color:var(--tinta);background:var(--sup);resize:vertical}
.resumen dl{display:grid;grid-template-columns:1fr auto;gap:10px 0;margin:10px 0 16px}
.resumen dt{color:var(--apagado)}
.resumen dd{margin:0;text-align:right}
.resumen .total{color:var(--tinta);font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:24px;padding-top:12px;border-top:2px dashed var(--linea)}
.nota{color:var(--apagado);font-size:13px;text-align:center;margin:12px 0}
@media (min-width:760px){
  .contenedor{padding:0 32px}
  .heroe{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:40px;padding:32px 0 16px}
  .heroe h1{font-size:76px}
  .pegatina{width:150px;height:150px;font-size:19px}
  .rejilla{grid-template-columns:repeat(4,minmax(0,1fr));gap:20px}
  .entrega{grid-template-columns:repeat(2,minmax(0,1fr))}
  .visita{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);padding:28px;gap:28px}
  .mapa{min-height:100%}
  .titulo-sec h2{font-size:44px}
  .pie{padding:56px 32px 28px}
  .pie .cols{grid-template-columns:minmax(0,1.4fr) repeat(3,minmax(0,1fr))}
  .pie .grande{grid-column:auto;font-size:44px}
  .cab-col h1{font-size:64px}
  .ficha{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:48px}
  .info h1{font-size:60px}
  .cesta{grid-template-columns:minmax(0,1.5fr) minmax(320px,1fr);gap:24px}
  .cesta h1{font-size:64px}
}
@media (min-width:1100px){
  .cab nav{display:flex}
  .solo-movil{display:none}
}
"""

FONDO = ["#FDE3DE", "#FDEBC4", "#DDEEE5", "#F6E7D5"]
P = [("Hogaza de masa madre", "pan", "#c98a3c", 3.80, "1 kg", "¡Recién hecha!"), ("Café de tueste local", "bolsa", "#c9a27a", 9.50, "250 g", ""),
     ("Miel de romero", "tarro", "#f5b83d", 7.90, "500 g", "De Ruidera"), ("Taza de barro", "taza", "#d4573a", 14.00, "Hecha a mano", ""),
     ("Aceite de oliva virgen extra", "bote", "#6b8e3d", 12.50, "1 litro", "Cosecha nueva"), ("Pan de pueblo", "pan", "#b5763a", 2.40, "500 g", ""),
     ("Cesta del sábado", "bolsa", "#e2c290", 25.00, "Para 4 personas", "¡Vuela!"), ("Mermelada de tomate", "tarro", "#d4573a", 4.90, "300 g", "")]

def _tarjeta(p, i, enlace):
    nombre, tipo, color, precio, det, peg = p
    return (f'<article class="tarjeta"><a class="foto" href="{enlace("producto")}">{dibujo(tipo, color, FONDO[i % 4], nombre, "1 / 1")}</a>{f"<span class=\"peg\">{peg}</span>" if peg else ""}'
            f'<div class="c"><a class="nombre" href="{enlace("producto")}">{nombre}</a><span class="det">{det}</span>'
            f'<div class="abajo"><b class="num">{euros(precio)}</b><a class="add" href="{enlace("carrito")}" aria-label="Añadir {nombre}">{icono("mas", 20, 2.4)}</a></div></div></article>')

def _cabecera(enlace):
    return f'''<div class="horario">{icono("reloj", 18, 2)}Hoy abrimos de 8:00 a 14:00 y de 17:30 a 20:30</div>
<header class="contenedor cab"><a class="logo" href="{enlace("portada")}"><i>R</i><span>La Despensa<br>de Rosa</span></a>
<nav aria-label="Principal"><a href="{enlace("coleccion")}">Panadería</a><a href="{enlace("coleccion")}">Despensa</a><a href="{enlace("coleccion")}">Café</a><a href="{enlace("coleccion")}">Cerámica</a><a href="{enlace("portada")}">Dónde estamos</a></nav>
<a class="cesta-btn" href="{enlace("carrito")}" aria-label="Tu cesta, 3 productos">{icono("cesta", 20)}<span class="solo-ord-txt">Cesta</span><b>3</b></a></header>'''

def _pie(enlace):
    return f'''<footer class="pie"><div class="cols"><div class="grande">La Despensa de Rosa</div>
<div><h3>Tienda</h3><a href="{enlace("coleccion")}">Panadería</a><a href="{enlace("coleccion")}">Despensa</a><a href="{enlace("coleccion")}">Café</a></div>
<div><h3>Visítanos</h3><a href="{enlace("portada")}">Calle Mayor, 12</a><a href="{enlace("portada")}">926 00 00 00</a></div>
<div><h3>Síguenos</h3><a href="{enlace("portada")}">Instagram</a><a href="{enlace("portada")}">WhatsApp</a></div></div>
<div class="fin"><span>© 2026 La Despensa de Rosa · Tienda de ejemplo hecha con ZOCO</span><span>Con cariño, desde el barrio</span></div></footer>'''

def construir(enlace):
    cab, pie = _cabecera(enlace), _pie(enlace)
    portada = f'''<div class="raiz">{cab}
<main class="contenedor"><section class="heroe"><div><h1 class="gordo">Lo bueno del pueblo, <span>a un clic</span></h1>
<p>Pan del horno de al lado, miel de Ruidera y café tostado en la plaza. Lo recoges en la tienda o te lo llevamos a casa.</p>
<div class="botones"><a class="boton tomate" href="{enlace("coleccion")}">Hacer mi pedido</a><a class="boton claro" href="{enlace("portada")}">Ver dónde estamos</a></div></div>
<div class="mancha"><span class="forma"></span>{dibujo("pan", "#c98a3c", "transparent", "Hogaza de masa madre", "1 / 1", "xMidYMid meet")}<span class="pegatina">¡Pan recién hecho cada mañana!</span></div></section>
<section class="seccion"><div class="burbujas">
<a class="burbuja" href="{enlace("coleccion")}"><span>{dibujo("pan", "#b5763a", "#FDE3DE", "Panadería", "1 / 1")}</span>Panadería</a>
<a class="burbuja" href="{enlace("coleccion")}"><span>{dibujo("tarro", "#f5b83d", "#FDEBC4", "Despensa", "1 / 1")}</span>Despensa</a>
<a class="burbuja" href="{enlace("coleccion")}"><span>{dibujo("bolsa", "#c9a27a", "#DDEEE5", "Café", "1 / 1")}</span>Café</a>
<a class="burbuja" href="{enlace("coleccion")}"><span>{dibujo("taza", "#d4573a", "#F6E7D5", "Cerámica", "1 / 1")}</span>Cerámica</a></div></section>
<section class="seccion"><div class="titulo-sec"><h2 class="gordo">Lo de esta semana</h2><a class="ver" href="{enlace("coleccion")}">Ver todo {icono("flecha", 18, 2)}</a></div>
<div class="rejilla">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate(P[:4]))}</div></section>
<section class="seccion"><div class="entrega"><div><i style="background: var(--mostaza)">{icono("tienda", 26, 2)}</i><span><b>Recógelo en la tienda</b><span>Pídelo y lo tienes listo en una hora. Sin pagar envío.</span></span></div>
<div><i style="background: var(--rosa)">{icono("camion", 26, 2)}</i><span><b>Te lo llevamos</b><span>Reparto por el pueblo de lunes a sábado. Gratis desde 20 €.</span></span></div></div></section>
<section class="seccion"><div class="visita"><div><h2 class="gordo">Ven a vernos</h2><address>Calle Mayor, 12 · al lado de la plaza</address>
<table class="horas"><tbody><tr><th scope="row">Lunes a viernes</th><td>8:00–14:00 y 17:30–20:30</td></tr><tr><th scope="row">Sábado</th><td>8:30–14:00</td></tr><tr><th scope="row">Domingo</th><td>Cerrado</td></tr></tbody></table>
<a class="boton verde" href="{enlace("portada")}">{icono("flecha", 18, 2)}Cómo llegar</a></div>
<div class="mapa" role="img" aria-label="Mapa de la calle Mayor con la tienda marcada"><i style="left: 0; right: 0; top: 46%; height: 16px"></i><i style="top: 0; bottom: 0; left: 30%; width: 14px"></i><i style="top: 0; bottom: 0; left: 72%; width: 12px"></i><i style="left: 0; right: 0; top: 18%; height: 10px"></i><span class="pin"></span></div></div></section>
</main>{pie}</div>'''

    coleccion = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="cab-col"><span class="sello">{icono("hoja", 30, 2)}</span><div><h1 class="gordo">La despensa</h1><p>Lo que hay hoy en la tienda. Si se acaba, se acaba.</p></div></div>
<div class="chips"><a class="chip activo" href="{enlace("coleccion")}">Todo</a><a class="chip t" href="{enlace("coleccion")}">Panadería</a><a class="chip m" href="{enlace("coleccion")}">Miel y mermeladas</a><a class="chip v" href="{enlace("coleccion")}">Aceite</a><a class="chip" href="{enlace("coleccion")}">Café</a></div>
<div class="rejilla">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate(P))}</div></main>{pie}</div>'''

    producto = f'''<div class="raiz">{cab}
<main class="contenedor"><nav class="migas" aria-label="Estás en"><a href="{enlace("portada")}">Inicio</a> · <a href="{enlace("coleccion")}">Despensa</a> · Miel de romero</nav>
<div class="ficha"><div class="mancha"><span class="forma" style="background: #FDEBC4"></span>{dibujo("tarro", "#f5b83d", "transparent", "Miel de romero", "1 / 1", "xMidYMid meet")}<span class="pegatina">De Ruidera</span></div>
<div class="info"><h1 class="gordo">Miel de romero</h1><div class="precio num">{euros(7.90)}</div>
<p class="desc">Miel cruda de un colmenar de las lagunas de Ruidera. Clarita, suave y con olor a monte. Se cristaliza con el frío: es buena señal.</p>
<div class="etq">Tamaño</div><div class="tamanos"><button aria-pressed="true">500 g</button><button aria-pressed="false">1 kg</button></div>
<div class="etq">¿Cómo lo quieres?</div><div class="como"><label class="elegida"><input type="radio" name="como" checked><span><b>Recoger en la tienda</b><small>Listo en una hora</small></span></label><label><input type="radio" name="como"><span><b>Que me lo traigáis</b><small>Mañana, gratis desde 20 €</small></span></label></div>
<a class="boton tomate ancho" href="{enlace("carrito")}">{icono("cesta", 20)}Añadir a la cesta</a>
<div class="productor"><i>{icono("hoja", 26, 2)}</i><span><b>De dónde viene</b><br><span style="color: var(--apagado)">De un colmenar familiar a 30 km de la tienda. Lo traemos cada quince días.</span></span></div></div></div>
<section class="seccion"><div class="titulo-sec"><h2 class="gordo">Va bien con</h2></div><div class="rejilla">{"".join(_tarjeta(p, i, enlace) for i, p in enumerate([P[0], P[1], P[7], P[3]]))}</div></section>
</main>{pie}</div>'''

    def _linea(p, n, i):
        nombre, tipo, color, precio, det, _ = p
        return (f'<div class="linea"><a class="min" href="{enlace("producto")}">{dibujo(tipo, color, FONDO[i], nombre, "1 / 1")}</a><div>'
                f'<div style="display: flex; justify-content: space-between; gap: 10px; align-items: center"><a class="nombre" href="{enlace("producto")}">{nombre}</a><b class="num">{euros(precio * n)}</b></div>'
                f'<div class="det">{det}</div><div class="abajo"><div class="cantidad"><button aria-label="Una menos">{icono("menos", 16)}</button><span class="num">{n}</span><button aria-label="Una más">{icono("mas", 16)}</button></div>'
                f'<button class="quitar">Quitar</button></div></div></div>')
    carrito = f'''<div class="raiz">{cab}
<main class="contenedor"><div class="cesta"><div><h1 class="gordo">Tu cesta</h1><div class="caja">{_linea(P[0], 2, 0)}{_linea(P[2], 1, 1)}{_linea(P[1], 1, 2)}</div>
<div class="caja nota-campo" style="margin-top: 12px; padding: 16px"><label for="nota">¿Algo que debamos saber?</label><textarea id="nota" placeholder="Por ejemplo: el pan, bien tostadito"></textarea></div></div>
<aside class="caja resumen" style="padding: 18px; align-self: start" aria-label="Resumen"><h2 class="gordo" style="font-size: 28px; margin: 0 0 10px">Resumen</h2>
<div class="como"><label class="elegida"><input type="radio" name="como-c" checked><span><b>Recoger en la tienda</b><small>Hoy, listo en una hora</small></span></label><label><input type="radio" name="como-c"><span><b>Que me lo traigáis</b><small>Mañana, gratis desde 20 €</small></span></label></div>
<dl><dt>Productos</dt><dd class="num">{euros(25)}</dd><dt>Recogida</dt><dd>Gratis</dd><dt class="total">Total</dt><dd class="total num">{euros(25)}</dd></dl>
<a class="boton tomate ancho" href="{enlace("carrito")}">Hacer el pedido</a><p class="nota">Pagas con tarjeta o Bizum, o al recogerlo.</p></aside></div></main>{pie}</div>'''
    return {"portada": ("La Despensa de Rosa · Portada", portada), "coleccion": ("La Despensa de Rosa · La despensa", coleccion),
            "producto": ("La Despensa de Rosa · Miel de romero", producto), "carrito": ("La Despensa de Rosa · Tu cesta", carrito)}
