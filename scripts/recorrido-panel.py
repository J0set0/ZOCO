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
            await recorrido(nav, ancho, alto, primera=(i == 0))
        await nav.close()
    for ancho, nombre, lista in fallos:
        print(f"\n[{ancho}px · {nombre}]")
        for f in lista[:12]:
            print("  -", f)
    print(f"\nVistas medidas: {vistas} · comprobaciones del recorrido: {comprobaciones} · con fallos: {len(fallos)}")
    sys.exit(1 if fallos else 0)

asyncio.run(main())
