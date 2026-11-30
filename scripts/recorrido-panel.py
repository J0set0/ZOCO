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
CORREO, NOMBRE, ORG = "jose@ejemplo.es", "Jose Tomas Fernández de la Vega", "Mis Tiendas Online, Sociedad Limitada"
CLAVE, CLAVE_NUEVA = "una frase larga para entrar", "otra frase distinta y larga"
SECCIONES = ["tiendas", "productos", "pedidos", "clientes", "marketing", "automatizaciones", "analisis", "plantillas", "apps"]

# El medidor es el mismo que el de la maqueta: se toma de control-diseno.py sin ejecutarlo.
MEDIR = re.search(r'MEDIR = r"""(.*?)"""', (pathlib.Path(__file__).parent / "control-diseno.py").read_text(encoding="utf-8"), re.S).group(1)

fallos, vistas, comprobaciones = [], 0, 0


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


async def entrar(pag, clave=CLAVE):
    olvidar_topes()
    await pag.goto(BASE + "/entrar", wait_until="networkidle")
    await pag.fill("#email", CORREO); await pag.fill("#password", clave)
    await pag.click("button[type=submit]")


async def recorrido(nav, ancho, alto, primera):
    errores = []
    ctx = await nav.new_context(viewport={"width": ancho, "height": alto})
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
    otro = await nav.new_context(viewport={"width": ancho, "height": alto})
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
    nueva = await nav.new_context(viewport={"width": ancho, "height": alto})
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
    comprobar(await pag.locator(".hoja .opcion").count() == 1, "Solo se ofrece añadir la forma de pago que falta", ancho)
    await medir(pag, ancho, "hoja-anadir-pago", completa=False)
    await pag.click(".hoja .opcion"); await aviso("Contra reembolso: añadida")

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
    comprobar("Contra reembolso" not in await pag.inner_text("main") and await pag.locator("main >> text=Añadir").count() == 0, "Una tienda digital no tiene ni puede añadir contra reembolso", ancho)
    await pag.goto(BASE + "/tiendas", wait_until="networkidle")
    await medir(pag, ancho, "tiendas-con-varias")
    await pag.goto(BASE + "/tiendas/00000000-0000-4000-8000-000000000000", wait_until="networkidle")
    comprobar("Página no encontrada" in await pag.inner_text("body"), "Una tienda que no existe da «no encontrado»", ancho)
    await pag.goto(BASE + "/", wait_until="networkidle")
    comprobar("Mis tiendas (" in await pag.inner_text("main") and 1 <= await pag.locator("main a.fila").count() <= 6 and "Aún no tienes tiendas" not in await pag.inner_text("main"), "La portada enseña las tiendas que hay, seis como mucho", ancho)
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
    producto = pag.url.rsplit("/", 1)[1]
    comprobar(await sale(nombre_producto, "Borrador", "Única · 59,90 €", "79,90 €", f"Ref. MAI-{ancho}", "180 g", "Principal"), "El producto creado se abre con su variante, su precio y su referencia", ancho)
    await medir(pag, ancho, "producto")
    await pag.click("text=Poner a la venta"); await aviso("Producto a la venta")
    comprobar(await sale("Está a la venta"), "Con precio, el producto se puede poner a la venta", ancho)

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
    await pag.click("text=Archivar"); await pag.wait_for_selector(".hoja"); await pag.click(".hoja .btn.principal"); await aviso("Producto archivado")
    comprobar(await sale("Está archivado"), "Archivado lo dice y ofrece recuperarlo", ancho)
    await medir(pag, ancho, "producto-archivado")
    await pag.click("text=Borrar el producto"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-borrar-producto", completa=False)
    await pag.click(".hoja .btn.principal"); await pag.wait_for_url(re.compile(r"/productos\?tienda="))
    await pag.wait_for_selector("#lista-productos")
    en_lista = " ".join((await pag.inner_text("#lista-productos")).split())
    comprobar(nombre_producto in en_lista and "Copia de" not in en_lista and "64,50 €" in en_lista, "La lista enseña el producto con su precio, y no la copia borrada", ancho)
    await medir(pag, ancho, "productos")
    await pag.fill("#busca-productos", f"mai-{ancho}-l"); await pag.press("#busca-productos", "Enter"); await pag.wait_for_url("**q=mai-**")
    comprobar(nombre_producto in await pag.inner_text("#lista-productos"), "Se encuentra por la referencia", ancho)
    await pag.fill("#busca-productos", "esto no existe"); await pag.click("form[role=search] button"); await pag.wait_for_selector("text=Ningún producto coincide")
    await medir(pag, ancho, "productos-sin-coincidencias")
    await pag.click(".pestanas >> text=Archivados"); await pag.wait_for_url("**estado=archivados**")
    await medir(pag, ancho, "productos-archivados")

    # Un producto digital: sin peso, y se entrega por descarga
    await pag.goto(f"{BASE}/productos/nuevo?tienda={digital}", wait_until="networkidle")
    comprobar(await pag.locator("#weightGrams").count() == 0 and await pag.locator("#delivery").count() == 0, "En una tienda digital no se pregunta el peso ni cómo llega", ancho)
    await medir(pag, ancho, "crear-producto-digital")
    await pag.fill("#title", f"Control de gastos 2027 · edición {ancho}"); await pag.fill("#amount", "9,99"); await pag.click("main form button[type=submit]")
    await pag.wait_for_url(re.compile(r"/productos/[0-9a-f-]{36}/[0-9a-f-]{36}$")); await pag.wait_for_selector("#slug")
    comprobar(await sale("Se entrega por descarga", "Única · 9,99 €"), "El producto digital dice que se entrega por descarga", ancho)
    await medir(pag, ancho, "producto-digital")
    await pag.goto(BASE + "/productos", wait_until="networkidle")
    comprobar(await pag.locator("#tienda").count() == 1, "Con varias tiendas, el catálogo deja elegir de cuál", ancho)
    await medir(pag, ancho, "productos-con-selector")
    await pag.goto(f"{BASE}/productos/{tienda}/00000000-0000-4000-8000-000000000000", wait_until="networkidle")
    comprobar("Página no encontrada" in await pag.inner_text("body"), "Un producto que no existe da «no encontrado»", ancho)

    # ───── Existencias: ajustar, crear otro almacén, traspasar y avisar de que quedan pocas ─────
    await pag.goto(f"{BASE}/productos/existencias?tienda={tienda}", wait_until="networkidle")
    comprobar(await sale(nombre_producto + " · L · Rojo · 0 unidades", "Agotado", "Almacén principal"), "Lo que se envía aparece en existencias, a cero y como agotado", ancho)
    await medir(pag, ancho, "existencias")
    linea = pag.locator("#lista-existencias .fila").first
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
    await pag.goto(ficha_cliente, wait_until="networkidle")
    async with pag.expect_download() as bajada:
        await pag.click("text=Descargar todos sus datos")
    archivo = await (await bajada.value).path()
    datos_del_cliente = json.loads(pathlib.Path(archivo).read_text(encoding="utf-8"))
    comprobar(datos_del_cliente["customer"]["email"] == correo_cliente and len(datos_del_cliente["addresses"]) == 1 and datos_del_cliente["segments"] == ["Clientes del club"] and len(datos_del_cliente["consents"]) == 3,
              "El archivo descargado trae sus datos, su dirección, su grupo y sus tres permisos", ancho)
    await pag.click("text=Borrar sus datos personales"); await pag.wait_for_selector(".hoja")
    await medir(pag, ancho, "hoja-borrar-datos", completa=False)
    await pag.click(".hoja .btn.principal"); await aviso("Datos personales borrados")
    comprobar(await sale("Cliente sin datos", "Este cliente pidió que se borraran sus datos personales") and "Ortega" not in await pag.inner_text("main") and await pag.locator("main button").count() == 0,
              "Tras borrar sus datos no queda su nombre ni ningún botón para cambiarlo", ancho)
    await medir(pag, ancho, "cliente-borrado")
    await pag.goto(f"{BASE}/clientes?tienda={tienda}", wait_until="networkidle")
    comprobar("Aún no hay clientes" in await pag.inner_text("main"), "El cliente borrado ya no sale en la lista", ancho)
    await pag.goto(f"{BASE}/clientes/{tienda}/00000000-0000-4000-8000-000000000000", wait_until="networkidle")
    comprobar("Página no encontrada" in await pag.inner_text("body"), "Un cliente que no existe da «no encontrado»", ancho)

    # ───── Recuperar la contraseña por correo (solo en el primer ancho: cambia la contraseña de verdad) ─────
    anonimo = await nav.new_context(viewport={"width": ancho, "height": alto})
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
