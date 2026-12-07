#!/usr/bin/env python3
"""ZOCO · Recorrido del asistente de IA del panel con un navegador de verdad.
Siembra «Casa Albar» (marca inventada) y, en cinco anchos, hace lo que haría quien lleva la tienda: abrir el asistente desde
Análisis, hacerle una pregunta y ver qué consulta y qué contesta; pedirle desde la ficha de un producto que mejore sus textos,
ver la propuesta con su antes y su después y aprobarla; dejar otra pendiente, verla en Configuración › IA, mirar lo que ha
trabajado, parar la IA y reanudarla. La IA es de mentira y sigue el guion que se le manda desde aquí (apps/api/pruebas/_ia-de-mentira.mjs).
En cada pantalla mide (lo mismo que el control de diseño del panel) y guarda una captura.
Uso: lo arranca scripts/recorrido-asistente.sh.
"""
import asyncio, http.cookiejar, json, os, pathlib, re, subprocess, sys, urllib.parse, urllib.request
from playwright.async_api import async_playwright

BASE, API, IA, SALIDA, BD = sys.argv[1], sys.argv[2], sys.argv[3], pathlib.Path(sys.argv[4]), sys.argv[5]
SALIDA.mkdir(parents=True, exist_ok=True)
RAIZ = pathlib.Path(__file__).resolve().parent.parent
ANCHOS = [(360, 740), (390, 844), (768, 1024), (1100, 800), (1440, 900)]
if os.environ.get("ZOCO_ANCHOS"):
    ANCHOS = [tuple(int(n) for n in par.split("x")) for par in os.environ["ZOCO_ANCHOS"].split(",")]
MEDIR = re.search(r'MEDIR = r"""(.*?)"""', (RAIZ / "scripts" / "control-diseno.py").read_text(encoding="utf-8"), re.S).group(1)
SIN_PROXY = urllib.request.build_opener(urllib.request.ProxyHandler({}))

fallos, vistas, comprobaciones = [], 0, 0


def comprobar(condicion, que, ancho):
    global comprobaciones
    comprobaciones += 1
    if not condicion:
        fallos.append((ancho, "prueba", [que]))


async def medir(pag, ancho, nombre, completa=False):
    global vistas
    await pag.evaluate("document.fonts.ready")
    await pag.wait_for_timeout(350)
    encontrados = await pag.evaluate(MEDIR)
    await pag.screenshot(path=str(SALIDA / f"{ancho}-{nombre}.png"), full_page=completa)
    vistas += 1
    if encontrados:
        fallos.append((ancho, nombre, sorted(set(encontrados))))


def guion(pasos):
    """Le dice a la IA de mentira qué contestar a las próximas peticiones, una respuesta por petición."""
    SIN_PROXY.open(urllib.request.Request(IA + "/_guion", data=json.dumps(pasos).encode(), method="POST")).read()


class Panel:
    """Las llamadas a la API que hace el recorrido por su cuenta, con la sesión de la propietaria."""
    def __init__(self, correo, clave):
        self.tarro = http.cookiejar.CookieJar()
        self.abre = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(self.tarro))
        self.pedir("POST", "/auth/login", {"email": correo, "password": clave})

    def pedir(self, metodo, ruta, cuerpo=None):
        sello = next((urllib.parse.unquote(c.value) for c in self.tarro if c.name == "zoco_csrf"), None)
        cabeceras = {"content-type": "application/json", **({"x-zoco-csrf": sello} if sello else {})}
        r = self.abre.open(urllib.request.Request(API + "/api/v1" + ruta, data=json.dumps(cuerpo or {}).encode() if metodo != "GET" else None, headers=cabeceras, method=metodo))
        return json.loads(r.read() or b"null")


async def fotos_de_ejemplo(nav, carpeta):
    """Las fotos de los productos: los mismos dibujos de estudio de la maqueta aprobada, a 800 × 1000."""
    sys.path.insert(0, str(RAIZ / "docs" / "maqueta-plantillas"))
    from comun import dibujo  # noqa: E402
    colores = {"conac": "#9a5b34", "negro": "#2a2522", "arena": "#c9a77f", "oliva": "#5d6243", "burdeos": "#6e2f2f"}
    piezas = [("bolso", "conac", "#E8DFD3"), ("bolso", "negro", "#E3DACD"), ("bolso", "arena", "#ECE5DA"), ("bandolera", "arena", "#E6DED2"), ("bandolera", "negro", "#E8DFD3"),
              ("lienzo", "burdeos", "#ECE5DA"), ("cartera", "negro", "#E3DACD"), ("cartera", "oliva", "#E6DED2"), ("tarjetero", "arena", "#E8DFD3"), ("cinturon", "conac", "#ECE5DA")]
    pag = await nav.new_page(viewport={"width": 800, "height": 1000})
    for tipo, color, fondo in piezas:
        dibujo_de = {"lienzo": "bolso", "tarjetero": "cartera"}.get(tipo, tipo)
        await pag.set_content(f'<html><body style="margin:0">{dibujo(dibujo_de, colores[color], fondo, tipo)}</body></html>')
        await pag.screenshot(path=str(carpeta / f"{tipo}-{color}.png"), clip={"x": 0, "y": 0, "width": 800, "height": 1000})
    await pag.close()


RESPUESTA = ("En los últimos 30 días has vendido **1.284,60 €** en 13 pedidos cobrados.\n\n"
             "- Las ventas se concentran en la primera quincena.\n- Casi todo lo vendido no tiene coste puesto, así que el margen no se puede calcular bien.\n\n"
             "Lo primero que haría es poner el coste a los productos más vendidos: sin eso no sabrás cuánto ganas de verdad.")


async def recorrer(nav, ancho, alto, sembrada, p):
    tienda, T = sembrada["tienda"], "/stores/" + sembrada["tienda"]
    producto = p.pedir("GET", T + "/products?limit=20&status=live")["data"][0]
    ficha = f"/productos/{tienda}/{producto['id']}"
    movil = ancho < 1000
    ctx = await nav.new_context(viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
    pag = await ctx.new_page()
    errores = []
    pag.on("console", lambda m: errores.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: errores.append(str(e)))

    async def abrir():
        await pag.click(".asis-btn" if movil else ".asis-lat"); await pag.wait_for_selector(".asis.ver")

    async def cerrar():
        if await pag.locator(".asis.ver").count():
            await pag.click(".asis-cerrar"); await pag.wait_for_selector(".asis", state="detached")

    await pag.goto(BASE + "/entrar", wait_until="networkidle")
    await pag.fill("#email", sembrada["correo"]); await pag.fill("#password", sembrada["clave"]); await pag.click("button[type=submit]"); await pag.wait_for_url(BASE + "/", timeout=60000)

    # 1 · Desde Análisis: el botón, el saludo con sus preguntas, y una pregunta con lo que consulta y lo que contesta.
    await pag.goto(BASE + "/analisis", wait_until="networkidle")
    await medir(pag, ancho, "boton")
    await abrir()
    comprobar("Estás en: Análisis" in await pag.inner_text(".asis-cab") and await pag.locator(".asis-ideas .opcion").count() == 3 and "Estoy viendo tus cifras" in await pag.inner_text(".asis-hilo"),
              "El asistente dice dónde estás, saluda y ofrece tres preguntas de esa pantalla", ancho)
    if movil:
        comprobar(await pag.locator(".asis-btn").count() == 0, "Con el asistente abierto, el botón flotante se quita", ancho)
    await medir(pag, ancho, "saludo")
    guion([{"usar": [{"name": "ver_cifras", "input": {"periodo": "30"}}], "espera": 900}, {"texto": RESPUESTA, "espera": 900}])
    await pag.click(".asis-ideas .opcion >> nth=0"); await pag.wait_for_selector(".burbuja.pensando")
    comprobar(await pag.locator(".asis-pie >> text=Parar").count() == 1 and await pag.locator(".asis-ideas").count() == 0, "Mientras piensa se puede parar y no se ofrecen más preguntas", ancho)
    await medir(pag, ancho, "pensando")
    await pag.wait_for_selector(".asis-pasos li"); await pag.wait_for_selector(".asis-turno .burbuja.ia:not(.pensando)", timeout=30000)
    comprobar("Mira las cifras de los últimos 30 días" in await pag.inner_text(".asis-pasos"), "Se ve qué ha consultado la IA", ancho)
    comprobar(await pag.locator(".asis-turno .burbuja.ia b").count() >= 1 and await pag.locator(".asis-turno .burbuja.ia li").count() == 2 and "**" not in await pag.inner_text(".asis-hilo"),
              "La respuesta sale con su negrita y su lista, sin asteriscos a la vista", ancho)
    await medir(pag, ancho, "respuesta")
    # Una pregunta escrita a mano que la IA no puede contestar: lo dice la ejecución, con palabras llanas.
    guion([{"texto": "Se corta", "corte": "max_tokens"}])
    await pag.fill("#asis-txt", "Cuéntame todo lo que sepas de todas mis tiendas"); await pag.press("#asis-txt", "Enter")
    await pag.wait_for_selector(".burbuja.fallo", timeout=30000)
    comprobar("se ha quedado a medias" in await pag.inner_text(".burbuja.fallo"), "Cuando la IA no termina, el asistente dice por qué", ancho)
    await medir(pag, ancho, "fallo")
    if movil:
        await cerrar(); comprobar(await pag.locator(".asis-btn").is_visible(), "Al cerrar el asistente vuelve el botón", ancho)

    # 2 · Desde la ficha de un producto: una propuesta de textos con su antes y su después, y aprobarla.
    await pag.goto(BASE + ficha, wait_until="networkidle")
    if await pag.locator(".asis.ver").count() == 0: await abrir()
    nueva = f"{producto['title']} de piel curtida a mano en Ubrique, con costura reforzada. Dura años y gana color con el uso. ({ancho})"
    guion([{"usar": [{"name": "ver_producto", "input": {"tienda": tienda, "producto": producto["id"]}}], "espera": 200},
           {"usar": [{"name": "proponer_textos_de_producto", "input": {"tienda": tienda, "producto": producto["id"], "description": nueva, "seoTitle": f"{producto['title'][:40]} de piel hecho a mano · {ancho}",
                                                                      "motivo": "La descripción no decía de qué está hecho, y no tenía título para buscadores."}}], "espera": 200},
           {"texto": "Te he dejado preparada una descripción nueva y un título para buscadores. Míralos y aprueba la propuesta si te gustan.", "espera": 200}])
    await pag.click(".asis-ideas .opcion >> text=Mejora los textos de este producto")
    await pag.wait_for_selector(".propuesta", timeout=30000); await pag.wait_for_selector(".asis-turno .burbuja.ia:not(.pensando)")
    comprobar(await pag.locator(".propuesta .p-cambio").count() == 2 and await pag.locator(".propuesta >> text=Aprobar").count() == 1 and await pag.locator(".propuesta >> text=Descartar").count() == 1,
              "La propuesta enseña los dos textos con su antes y su después, y se puede aprobar o descartar", ancho)
    comprobar(nueva not in (p.pedir("GET", f"{T}/products/{producto['id']}")["description"] or ""), "Mientras no se aprueba, el producto sigue como estaba", ancho)
    await medir(pag, ancho, "propuesta")
    await pag.click(".propuesta >> text=Aprobar"); await pag.wait_for_selector(".propuesta >> text=Aprobada", timeout=30000)
    comprobar(p.pedir("GET", f"{T}/products/{producto['id']}")["description"] == nueva, "Al aprobar, el producto cambia", ancho)
    await medir(pag, ancho, "aprobada")
    if not movil:
        comprobar(await pag.input_value("#description") == nueva if await pag.locator("#description").count() else True, "La ficha de debajo se pone al día sola", ancho)
    # Otra propuesta, que se descarta, y otra que se queda pendiente.
    guion([{"usar": [{"name": "proponer_textos_de_producto", "input": {"tienda": tienda, "producto": producto["id"], "title": f"{producto['title']} (edición limitada {ancho})", "motivo": "Un nombre con más gancho."}}]}, {"texto": "Te propongo también otro nombre."}])
    await pag.fill("#asis-txt", "Proponme otro nombre"); await pag.press("#asis-txt", "Enter"); await pag.wait_for_selector(".propuesta >> nth=1", timeout=30000)
    await pag.click(".propuesta >> nth=1 >> text=Descartar"); await pag.wait_for_selector(".propuesta >> nth=1 >> text=Descartada", timeout=30000)
    comprobar("edición limitada" not in p.pedir("GET", f"{T}/products/{producto['id']}")["title"], "Al descartar no cambia nada", ancho)
    await medir(pag, ancho, "descartada")
    guion([{"usar": [{"name": "proponer_textos_de_producto", "input": {"tienda": tienda, "producto": producto["id"], "seoDescription": f"{producto['title']} de piel hecho a mano en Ubrique. Envío en 24 horas. ({ancho})", "motivo": "No tenía descripción para buscadores."}}]},
           {"texto": "También te dejo una descripción para buscadores."}])
    await pag.fill("#asis-txt", "Escribe también la descripción para buscadores"); await pag.press("#asis-txt", "Enter"); await pag.wait_for_selector(".propuesta >> nth=2", timeout=30000)
    await cerrar()

    # 3 · Configuración › IA: lo gastado, lo pendiente de aprobar, el agente y lo que ha trabajado. Parar y reanudar.
    await pag.goto(BASE + "/configuracion/ia", wait_until="networkidle")
    principal = await pag.inner_text("main")
    comprobar(all(t in principal for t in ("La IA está conectada", "En marcha", "Gasto y parada", "gastados este mes", "Pendiente de aprobar", "Director", "Lo que ha trabajado")) and await pag.locator(".propuestas-ia .propuesta").count() >= 1,
              "Configuración › IA: conectada, con lo gastado, lo pendiente de aprobar, el agente y lo que ha trabajado", ancho)
    await medir(pag, ancho, "config", completa=True)
    await pag.click(".lista .btn.mini >> nth=0"); await pag.wait_for_selector(".hoja")
    hoja = await pag.inner_text(".hoja")
    comprobar(all(t in hoja for t in ("Lo que se le pidió", "Lo que consultó", "Prepara una propuesta de textos", "Lo que dejó preparado", "tokens de entrada")), "El detalle de una ejecución: qué se le pidió, qué consultó, qué contestó y qué costó", ancho)
    await medir(pag, ancho, "config-detalle")
    await pag.click(".hoja .pie .btn")
    await pag.click(".parar-ia .btn"); await pag.wait_for_selector(".banda >> text=La IA está parada")
    await medir(pag, ancho, "config-parada", completa=True)
    await abrir(); await pag.wait_for_selector(".burbuja >> text=La IA está parada")
    comprobar(await pag.locator("#asis-txt").is_disabled(), "Con la IA parada, el asistente lo dice y no deja preguntar", ancho)
    await medir(pag, ancho, "asistente-parada")
    await cerrar()
    await pag.click("text=Reanudar la IA"); await pag.wait_for_selector(".pildora >> text=En marcha")
    # El nivel del agente y sus instrucciones propias.
    await pag.click(".elige-uno >> text=Recomienda"); await pag.wait_for_selector(".elige-uno [aria-checked=true] >> text=Recomienda")
    comprobar("ahora no: su nivel no llega" in await pag.inner_text(".agente-ia"), "Al bajarle el nivel, el agente ya no puede dejar cambios preparados, y se dice", ancho)
    await medir(pag, ancho, "config-nivel", completa=True)
    await pag.click(".elige-uno >> text=Prepara cambios"); await pag.wait_for_selector(".elige-uno [aria-checked=true] >> text=Prepara cambios")

    # 4 · El aspecto de la tienda: el director se lo encarga al agente de diseño, que deja una propuesta con sus colores a la vista.
    #     Al aprobarla queda un tema guardado, sin activar.
    temas_antes = p.pedir("GET", T + "/themes")["data"]
    await pag.goto(f"{BASE}/tiendas/{tienda}/aspecto", wait_until="networkidle")
    if await pag.locator(".asis.ver").count() == 0: await abrir()
    comprobar("Estoy viendo el aspecto de esta tienda" in await pag.inner_text(".asis-hilo"), "En Aspecto, el asistente ofrece preparar un aspecto nuevo", ancho)
    nombre = f"Azul de invierno {ancho}"
    guion([{"usar": [{"name": "encargar", "input": {"agente": "diseno", "encargo": f"La tienda con identificador {tienda} quiere sus colores en tonos azules, que se lean bien."}}], "espera": 200},
           {"usar": [{"name": "ver_aspecto", "input": {"tienda": tienda}}], "espera": 200},
           {"usar": [{"name": "proponer_aspecto", "input": {"tienda": tienda, "nombre": nombre, "acento": "#1F4E79", "fondo": "#F4F7FB", "texto": "#14213D", "botonFondo": "#1F4E79", "botonTexto": "#FFFFFF", "botonForma": "pildora",
                                                            "titulos": "DM Serif Display", "titular": "Piel para todo el invierno", "motivo": "Tonos azules y sobrios, con el texto bien legible sobre un fondo casi blanco."}}], "espera": 200},
           {"texto": "He dejado preparado un aspecto en azules, con botones en píldora.", "espera": 200},
           {"texto": "Te he dejado preparado un aspecto nuevo en tonos azules. Si lo apruebas se guarda como tema, sin cambiar lo que ve el público.", "espera": 200}])
    await pag.click(".asis-ideas .opcion >> text=Cambia los colores a tonos azules")
    await pag.wait_for_selector(".propuesta", timeout=30000); await pag.wait_for_selector(".asis-turno .burbuja.ia:not(.pensando)")
    pasos = await pag.inner_text(".asis-pasos")
    comprobar("Se lo encarga al agente de Diseño" in pasos and "Diseño: mira el aspecto de la tienda" in pasos and "Diseño: prepara una propuesta de aspecto" in pasos, "Se ve que el director se lo encarga al agente de diseño y qué hace cada uno", ancho)
    comprobar(await pag.locator(".propuesta .p-color").count() >= 8 and "Píldora" in await pag.inner_text(".propuesta") and "DM Serif Display" in await pag.inner_text(".propuesta"),
              "La propuesta de aspecto enseña cada color con su muestra, y las letras y los botones con su nombre", ancho)
    await medir(pag, ancho, "aspecto-propuesta")
    await pag.click(".propuesta >> text=Aprobar"); await pag.wait_for_selector(".propuesta >> text=Aprobada", timeout=30000)
    temas = p.pedir("GET", T + "/themes")["data"]
    nuevo = next((t for t in temas if t["name"] == nombre), None)
    comprobar(nuevo is not None and nuevo["isActive"] is False and len(temas) == len(temas_antes) + 1 and next((t["id"] for t in temas if t["isActive"]), None) == next((t["id"] for t in temas_antes if t["isActive"]), None),
              "Al aprobarla queda un tema guardado más, sin activar: el que ve el público es el de antes", ancho)
    comprobar("Lo que ve el público no cambia hasta que lo actives" in await pag.inner_text(".propuesta") and await pag.locator(".propuesta >> text=Verlo en Aspecto").count() == 1, "La propuesta aprobada dice que es un tema guardado y lleva a verlo", ancho)
    await medir(pag, ancho, "aspecto-aprobada")
    await cerrar()
    await pag.goto(f"{BASE}/tiendas/{tienda}/aspecto", wait_until="networkidle")
    comprobar(nombre in await pag.inner_text("main"), "El tema nuevo sale en el apartado «Aspecto» de la tienda", ancho)
    await medir(pag, ancho, "aspecto-con-el-tema", completa=True)

    # 5 · La memoria: lo que se le dice queda apuntado y se ve en Configuración › IA, donde también se escribe y se borra a mano.
    await abrir()
    nota = f"Trátame de tú y no uses exclamaciones ({ancho})"
    guion([{"usar": [{"name": "guardar_en_memoria", "input": {"texto": nota, "tipo": "preference"}}]}, {"texto": "Apuntado. A partir de ahora te trato de tú."}])
    await pag.fill("#asis-txt", "Trátame de tú y no uses exclamaciones"); await pag.press("#asis-txt", "Enter")
    await pag.wait_for_selector(".asis-pasos >> text=Apunta una nota en su memoria", timeout=30000); await pag.wait_for_selector(".asis-turno .burbuja.ia:not(.pensando)")
    await medir(pag, ancho, "memoria-apuntada")
    await cerrar()
    await pag.goto(BASE + "/configuracion/ia", wait_until="networkidle")
    principal = await pag.inner_text("main")
    comprobar(nota in principal and "La apuntó la IA hablando con" in principal and "Diseño" in principal and "Dejar preparado un aspecto nuevo para una tienda" in principal,
              "Configuración › IA: la nota que apuntó la IA, con quién hablaba, y los dos agentes", ancho)
    a_mano = f"No hacemos descuentos fuera de rebajas ({ancho})"
    await pag.fill("#nota-texto", a_mano); await pag.select_option("#nota-tipo", "decision"); await pag.click(".nota-ia .btn")
    await pag.wait_for_selector(f".lista >> text={a_mano}")
    comprobar("Una decisión tomada" in await pag.inner_text("main") and await pag.input_value("#nota-texto") == "", "Una nota escrita a mano queda en la lista y el campo se vacía", ancho)
    cortadas = await pag.evaluate("[...document.querySelectorAll('.fila.larga .txt b, .fila.larga .txt > span')].filter((x) => x.scrollWidth > x.clientWidth + 1).length")
    comprobar(cortadas == 0 and await pag.locator(".fila.larga").count() >= 2, "Las notas de la memoria se leen enteras, sin puntos suspensivos", ancho)
    await medir(pag, ancho, "config-memoria", completa=True)
    await pag.click(f"button[aria-label^='Borrar la nota «{a_mano[:30]}']"); await pag.wait_for_selector(".hoja")
    comprobar(a_mano in await pag.inner_text(".hoja"), "Antes de borrar una nota se pregunta, enseñándola", ancho)
    await medir(pag, ancho, "config-memoria-borrar")
    await pag.click(".hoja .btn.principal"); await pag.wait_for_selector(".hoja", state="detached")
    await pag.wait_for_function("t => !document.querySelector('main').innerText.includes(t)", arg=a_mano)
    comprobar(nota in await pag.inner_text("main"), "Se borra esa nota y las demás siguen", ancho)
    for e in errores:
        fallos.append((ancho, "consola", [e[:200]]))
    await ctx.close()


async def main():
    async with async_playwright() as pw:
        nav = await pw.chromium.launch()
        carpeta = pathlib.Path(subprocess.check_output(["mktemp", "-d"], text=True).strip())
        await fotos_de_ejemplo(nav, carpeta)
        salida = subprocess.check_output(["node", "pruebas/sembrar-tienda.mjs", API, str(carpeta)], cwd=RAIZ / "apps" / "api", env={**os.environ, "ZOCO_PRUEBAS_ADMIN_URL": BD}, text=True)
        sembrada = json.loads(salida.strip().splitlines()[-1])
        for ancho, alto in ANCHOS:
            subprocess.run(["redis-cli", "-u", os.environ["ZOCO_PRUEBAS_REDIS_URL"], "flushdb"], stdout=subprocess.DEVNULL)  # cada ancho empieza sin intentos gastados
            await recorrer(nav, ancho, alto, sembrada, Panel(sembrada["correo"], sembrada["clave"]))
        await nav.close()
    for ancho, donde, lista in fallos:
        print(f"[{ancho}] {donde}:")
        for f in lista:
            print("   · " + f)
    print(f"\nVistas medidas: {vistas} · comprobaciones del recorrido: {comprobaciones} · con fallos: {len(fallos)}")
    sys.exit(1 if fallos else 0)


asyncio.run(main())
