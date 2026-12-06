#!/usr/bin/env python3
"""ZOCO · Recorrido de la tienda pública con un navegador de verdad.
Siembra «Casa Albar» (marca inventada), y en cinco anchos hace lo que haría quien compra: mirar la portada, buscar, ordenar,
entrar en una categoría y en un producto, elegir color, añadir a la cesta, cambiar cantidades, equivocarse al pagar, hacer el
pedido y abrir el enlace del correo. En cada pantalla mide (lo mismo que el control de diseño del panel) y guarda una captura.
Uso: lo arranca scripts/recorrido-tienda.sh, que levanta la API y la tienda sobre una base de datos recién creada.
"""
import asyncio, http.cookiejar, json, os, pathlib, re, subprocess, sys, urllib.parse, urllib.request
from playwright.async_api import async_playwright

BASE, API, SALIDA, BANDEJA, BD = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3]), pathlib.Path(sys.argv[4]), sys.argv[5]
SALIDA.mkdir(parents=True, exist_ok=True)
RAIZ = pathlib.Path(__file__).resolve().parent.parent
ANCHOS = [(360, 740), (390, 844), (768, 1024), (1100, 800), (1440, 900)]
if os.environ.get("ZOCO_ANCHOS"):
    ANCHOS = [tuple(int(n) for n in par.split("x")) for par in os.environ["ZOCO_ANCHOS"].split(",")]
MEDIR = re.search(r'MEDIR = r"""(.*?)"""', (RAIZ / "scripts" / "control-diseno.py").read_text(encoding="utf-8"), re.S).group(1)

fallos, vistas, comprobaciones = [], 0, 0


def comprobar(condicion, que, ancho):
    global comprobaciones
    comprobaciones += 1
    if not condicion:
        fallos.append((ancho, "prueba", [que]))


async def medir(pag, ancho, nombre, completa=True):
    global vistas
    await pag.wait_for_load_state("networkidle")
    if completa:  # las fotos de abajo se piden al acercarse: se baja hasta el final para que salgan en la captura
        await pag.evaluate("async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } scrollTo(0, 0); }")
        await pag.wait_for_load_state("networkidle")
    await pag.evaluate("document.fonts.ready")
    await pag.wait_for_timeout(150)
    encontrados = await pag.evaluate(MEDIR)
    # Las letras de la plantilla que está puesta (las dice la propia página en sus variables), ya cargadas.
    letras = await pag.evaluate("""() => { const r = document.querySelector('.raiz'); if (!r) return [true];
      const s = getComputedStyle(r), de = (v) => s.getPropertyValue(v).split(',')[0].trim(), peso = s.getPropertyValue('--peso-titulos').trim() || '500';
      return [document.fonts.check(peso + ' 20px ' + de('--titulos')), document.fonts.check('16px ' + de('--letra'))]; }""")
    if not all(letras):
        encontrados.append("No han cargado las tipografías de la plantilla")
    rotas = await pag.evaluate("[...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src)")
    if rotas:
        encontrados.append("Fotos que no cargan: " + ", ".join(rotas[:3]))
    await pag.screenshot(path=str(SALIDA / f"{ancho}-{nombre}.png"), full_page=completa)
    vistas += 1
    if encontrados:
        fallos.append((ancho, nombre, sorted(set(encontrados))))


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


def correos():
    return [json.loads(l) for l in BANDEJA.read_text(encoding="utf-8").splitlines()] if BANDEJA.exists() else []


async def recorrido(nav, tienda, ancho, alto):
    ctx = await nav.new_context(viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
    pag = await ctx.new_page()
    errores = []
    # Las 404 que se piden a propósito (un producto o una tienda que no existen) también salen en la consola: esas no cuentan.
    pag.on("console", lambda m: errores.append(m.text) if m.type == "error" and "status of 404" not in m.text else None)
    pag.on("pageerror", lambda e: errores.append(str(e)))
    T = f"{BASE}/{tienda}"
    texto = lambda: pag.inner_text("main")

    async def sale(*textos, donde="body"):
        try:
            # Sin distinguir mayúsculas: los botones y los avisos se escriben en versalitas con CSS, y el navegador las devuelve así.
            await pag.wait_for_function("([ts, d]) => { const t = document.querySelector(d).innerText.split(/\\s+/).join(' ').toLowerCase(); return ts.every((x) => t.includes(x.toLowerCase())); }", arg=[list(textos), donde], timeout=6000)
            return True
        except Exception:
            return False

    async def sin(*textos):
        """Espera a que esos textos ya no estén en la pantalla."""
        try:
            await pag.wait_for_function("ts => { const t = document.querySelector('main').innerText.toLowerCase(); return ts.every((x) => !t.includes(x.toLowerCase())); }", arg=list(textos), timeout=6000)
            return True
        except Exception:
            return False

    # ───── Portada ─────
    await pag.goto(T, wait_until="networkidle")
    comprobar(await sale("Piel que se queda contigo", "Bolsos · Cinturones · Pequeña piel", "Lo más querido", "Envío gratuito desde 150,00 €", "Lo recibes en 2 a 4 días laborables"),
              "La portada enseña su titular, sus categorías, los destacados y lo que promete de los envíos", ancho)
    comprobar(await pag.locator("[data-seccion=rejilla-productos] .tarjeta").count() == 4 and await pag.locator(".categoria").count() == 3, "Cuatro destacados y tres categorías", ancho)
    comprobar(await pag.title() == "Piel que se queda contigo", "El título de la portada es el de la tienda", ancho)
    await medir(pag, ancho, "portada")
    if ancho < 1100:
        await pag.click(".menu-movil summary"); await pag.wait_for_selector(".menu-movil nav a")
        comprobar(await pag.locator(".menu-movil nav a").count() >= 5, "El menú del móvil lleva a las categorías, la colección y el buscador", ancho)
        await medir(pag, ancho, "portada-menu", completa=False)
        await pag.click(".menu-movil summary")

    # ───── Colección: orden, búsqueda y categoría ─────
    await pag.goto(f"{T}/coleccion", wait_until="networkidle")
    comprobar(await sale("La colección", "6 piezas") and await pag.locator(".rejilla .tarjeta").count() == 6, "La colección enseña las seis piezas a la venta", ancho)
    comprobar(await sale("Agotado", "Desde 245,00 €") or await sale("Agotado", "245,00 €"), "Lo agotado lo dice; lo que tiene varios precios dice «desde»", ancho)
    await medir(pag, ancho, "coleccion")
    await pag.select_option("#orden", "precio_asc"); await pag.wait_for_url("**orden=precio_asc**"); await pag.wait_for_load_state("networkidle")
    primera = await pag.locator(".rejilla .tarjeta .nombre").first.inner_text()
    comprobar(primera == "Tarjetero Brisa", "Ordenar por precio pone primero lo más barato", ancho)
    await pag.fill("#q", "cartera"); await pag.press("#q", "Enter"); await pag.wait_for_url("**q=cartera**"); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Resultados de «cartera»", "1 pieza", "Cartera Duna"), "Buscar encuentra lo que se llama así", ancho)
    await pag.fill("#q", "paraguas"); await pag.press("#q", "Enter"); await pag.wait_for_url("**q=paraguas**"); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("No hay nada que se llame «paraguas».", "Ver toda la colección"), "Una búsqueda sin resultados lo dice y ofrece ver todo", ancho)
    await medir(pag, ancho, "coleccion-sin-resultados")
    await pag.goto(f"{T}/coleccion/bolsos", wait_until="networkidle")
    comprobar(await sale("Bolsos", "3 piezas", "Bolsos de mano, bandoleras") and await pag.title() == "Bolsos · Casa Albar", "Una categoría enseña su nombre, su descripción y sus productos", ancho)
    await medir(pag, ancho, "categoria")

    # ───── Ficha: elegir color y añadir ─────
    await pag.goto(f"{T}/producto/bolso-alba", wait_until="networkidle")
    comprobar(await sale("Bolso Alba", "245,00 €", "Impuestos incluidos", "Color: Coñac", "Lo recibes en 2 a 4 días laborables"), "La ficha enseña nombre, precio con impuestos, la opción elegida y el plazo de entrega", ancho)
    foto_antes = await pag.locator(".galeria .foto img").get_attribute("src")
    await medir(pag, ancho, "producto")
    await pag.click(".valor:has-text('Arena')")
    comprobar(await sale("Color: Arena", "Quedan pocas unidades") and await pag.locator(".galeria .foto img").get_attribute("src") != foto_antes, "Al elegir otro color cambia la foto y avisa si quedan pocas", ancho)
    await pag.click(".valor:has-text('Negro')")
    await pag.click("form button.boton.ancho"); await pag.wait_for_selector(".resultado .bien")
    comprobar(await sale("Añadido a tu cesta.", "Ver la cesta") and await pag.locator(".cuenta-cesta").inner_text() == "1", "Añadir lo confirma y la cesta de la cabecera cuenta una pieza", ancho)
    # Al añadir se abre la cesta desde un lado, con lo añadido y los botones para pagar o ver la cesta entera.
    cesta_lado = pag.locator("dialog.cesta-lado"); await cesta_lado.locator(".cesta-lado-lineas li").first.wait_for(timeout=15000); await pag.wait_for_timeout(450)
    caja = await cesta_lado.evaluate("(d) => { const r = d.getBoundingClientRect(); return [d.open, Math.round(innerWidth - r.right), Math.round(r.height - innerHeight), r.width <= 420.5 && r.width <= innerWidth * .93]; }")
    dentro = await cesta_lado.inner_text()
    comprobar(caja == [True, 0, 0, True] and all(x in dentro for x in ["Tu cesta", "Bolso Alba", "Color: Negro", "1 pieza", "Seguir comprando"]) and await cesta_lado.locator("a.boton").count() == 2,
              f"Al añadir se abre la cesta desde un lado, con lo añadido y los botones de pagar y de ver la cesta: {caja}", ancho)
    await medir(pag, ancho, "producto-anadido")
    await cesta_lado.locator("[aria-label='Cerrar la cesta']").click()
    comprobar(not await cesta_lado.evaluate("(d) => d.open"), "La cesta de al lado se cierra con su botón", ancho)
    await pag.goto(f"{T}/producto/bolso-lienzo", wait_until="networkidle")
    comprobar(await pag.locator("form button.boton.ancho").is_disabled() and await sale("Agotado", "Antes:"), "Lo agotado no se puede añadir y enseña el precio anterior tachado", ancho)
    await medir(pag, ancho, "producto-agotado")
    await pag.goto(f"{T}/producto/cinturon-ronda", wait_until="networkidle")
    await pag.click(".valor:has-text('90')"); await pag.click("form button.boton.ancho"); await pag.wait_for_selector(".resultado .bien")

    # ───── Cesta ─────
    await pag.goto(f"{T}/cesta", wait_until="networkidle")
    comprobar(await sale("Tu cesta", "Bolso Alba", "Color: Negro", "Cinturón Ronda", "Talla: 90", "314,00 €", "Gratis"), "La cesta enseña cada pieza con su opción, el subtotal y el envío gratis", ancho)
    await medir(pag, ancho, "cesta")
    linea = pag.locator(".linea", has_text="Cinturón Ronda")
    await linea.locator("button[aria-label='Una más']").click(); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("383,00 €", "69,00 € cada una"), "Sumar una unidad cambia la línea y el total", ancho)
    await pag.locator(".linea", has_text="Cinturón Ronda").locator("button.quitar").click(); await pag.wait_for_load_state("networkidle")
    comprobar(await sin("Cinturón") and await sale("245,00 €"), "Quitar saca la línea de la cesta", ancho)
    # Un cupón: uno que no existe se dice; el bueno rebaja el total.
    await pag.fill("#codigo-cupon", "NOVALE"); await pag.click(".cupon button[type=submit]"); await pag.wait_for_selector("#cupon-error")
    comprobar(await sale("Ese código no existe en esta tienda"), "Un código que no existe se dice debajo del campo", ancho)
    await pag.fill("#codigo-cupon", "bienvenida10"); await pag.click(".cupon button[type=submit]"); await pag.wait_for_selector(".cupon-puesto")
    comprobar(await sale("Cupón BIENVENIDA10", "Descuento (BIENVENIDA10)", "−24,50 €", "220,50 €"), "El cupón bueno se aplica: el descuento y el total rebajado en el resumen", ancho)
    await medir(pag, ancho, "cesta-cupon")

    # ───── Hacer el pedido ─────
    await pag.click("text=Tramitar el pedido"); await pag.wait_for_url("**/pago"); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Tus datos", "Adónde lo enviamos", "Cómo te llega", "Envío estándar", "Gratis", "Cómo pagas", "Transferencia bancaria", "Contra reembolso", "Pedido con obligación de pago"),
              "El pago pide los datos, la dirección, la forma de envío y la de pago", ancho)
    await medir(pag, ancho, "pago")
    await pag.click("button.comprar"); await pag.wait_for_selector(".campo .error")
    comprobar(await pag.locator(".campo .error").count() >= 4 and await pag.evaluate("document.activeElement.id") == "correo", "Sin datos se señala cada campo y el cursor va al primero", ancho)
    await medir(pag, ancho, "pago-errores")
    correo = f"lucia.{ancho}@ejemplo.es"
    for campo, valor in [("#correo", correo), ("#telefono", "600 123 456"), ("#nombre", "Lucía Martín Ortega"), ("#direccion", "Calle Mayor, 3"), ("#postal", "13240"), ("#ciudad", "La Solana"), ("#provincia", "Ciudad Real")]:
        await pag.fill(campo, valor)
    await pag.click("label.opcion-radio:has-text('Contra reembolso')")
    comprobar(await sale("223,50 €", "−24,50 €"), "Contra reembolso suma su recargo al total ya rebajado antes de pagar", ancho)
    await pag.click("label.opcion-radio:has-text('Transferencia bancaria')")
    await pag.click("label.marca-casilla:has-text('novedades')")
    await pag.click("button.comprar"); await pag.wait_for_url(re.compile(r"/pedido/[A-Za-z0-9_-]{43}\?nuevo=1$"), timeout=15000); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Gracias por tu compra", "Cómo pagar", "ES12 3456", "Bolso Alba · Negro", "245,00 €", "Descuento (BIENVENIDA10)", "220,50 €", "Calle Mayor, 3"), "Hecho el pedido, se da las gracias con las instrucciones de la transferencia y el resumen con el descuento", ancho)
    comprobar(await pag.locator(".cuenta-cesta").count() == 0, "Hecho el pedido, la cesta queda vacía", ancho)
    await medir(pag, ancho, "pedido-hecho")
    enlace = pag.url.split("?")[0]
    aviso = next((m for m in reversed(correos()) if m["para"] == correo), None)
    comprobar(aviso is not None and aviso["asunto"].startswith("Tu pedido #") and enlace.replace(BASE, "") in aviso["texto"] and aviso.get("responderA") == "hola@casaalbar.es",
              "Llega el correo del pedido con el enlace para seguirlo y las respuestas van a la tienda", ancho)
    await pag.goto(enlace, wait_until="networkidle")
    comprobar(await sale("Pedido #", "Recibido", "Transferencia bancaria · Sin pagar") and "Gracias por tu compra" not in await texto(), "El enlace del correo abre el pedido con su estado", ancho)
    await medir(pag, ancho, "pedido")

    # ───── Mi cuenta: entrar con un código, ver el pedido, ponerse contraseña, salir y entrar con ella ─────
    await pag.goto(f"{T}/cuenta", wait_until="networkidle")
    comprobar(await sale("Mi cuenta", "Mandarme un código", "Entrar con contraseña") and await pag.locator("header a[aria-label='Mi cuenta']").count() == 1, "Mi cuenta pide el correo para mandar un código, y está en la cabecera", ancho)
    await medir(pag, ancho, "cuenta-entrar")
    await pag.fill("#correo-cuenta", "no-es-un-correo"); await pag.click("text=Mandarme un código"); await pag.wait_for_selector("#error-entrar")
    comprobar(await sale("Escribe un correo válido"), "Un correo mal escrito se dice", ancho)
    await pag.fill("#correo-cuenta", correo.upper()); await pag.click("text=Mandarme un código"); await pag.wait_for_selector("#codigo-cuenta")
    comprobar(await sale("Te hemos mandado un código de 6 cifras", correo), "Pedido el código, se dice adónde ha ido", ancho)
    await medir(pag, ancho, "cuenta-codigo")
    mensaje = next((m for m in reversed(correos()) if m["para"] == correo and "código" in m["asunto"]), None)
    codigo = re.search(r"\n(\d{6})\n", mensaje["texto"]).group(1) if mensaje else "000000"
    await pag.fill("#codigo-cuenta", "000000" if codigo != "000000" else "111111"); await pag.click("button:has-text('Entrar')"); await pag.wait_for_selector("#error-entrar")
    comprobar(await sale("Ese código no es el que te hemos mandado"), "Un código equivocado se dice sin entrar", ancho)
    await pag.fill("#codigo-cuenta", codigo); await pag.click("button:has-text('Entrar')"); await pag.wait_for_selector(".cab-cuenta"); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Hola,", "Tus pedidos", "Pedido #", "Tus datos", "Poner una contraseña"), "Dentro: sus pedidos, sus datos y la opción de ponerse contraseña", ancho)
    await medir(pag, ancho, "cuenta")
    await pag.click(".lista-cuenta a"); await pag.wait_for_url(re.compile(r"/cuenta/pedido/\d+$")); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Pedido #", "Bolso Alba", "Mi cuenta"), "Desde la cuenta se abre el pedido, con vuelta a la cuenta", ancho)
    await medir(pag, ancho, "cuenta-pedido")
    await pag.goto(f"{T}/cuenta", wait_until="networkidle")
    await pag.fill("#nombre-cuenta", "Lucía"); await pag.click("button:has-text('Guardar'):not(:has-text('contraseña'))"); await pag.wait_for_selector("text=Datos guardados.")
    await pag.fill("#nueva-cuenta", "corta"); await pag.click("text=Guardar la contraseña"); await pag.wait_for_selector(".mis-datos p.error")
    comprobar(await sale("al menos 10 caracteres"), "Una contraseña corta se rechaza diciendo por qué", ancho)
    await pag.fill("#nueva-cuenta", "una frase larga para mi cuenta"); await pag.click("text=Guardar la contraseña"); await pag.wait_for_selector("text=Contraseña guardada")
    await pag.click(".cab-cuenta button:has-text('Salir')"); await pag.wait_for_selector("#correo-cuenta")
    await pag.click("text=Entrar con contraseña"); await pag.fill("#correo-clave", correo); await pag.fill("#clave-cuenta", "una frase larga para mi cuenta")
    await pag.click("button:has-text('Entrar')"); await pag.wait_for_selector(".cab-cuenta")
    comprobar(await sale("Hola, Lucía"), "Con la contraseña también se entra, y se ve el nombre puesto", ancho)
    await pag.click(".cab-cuenta button:has-text('Salir')"); await pag.wait_for_selector("#correo-cuenta")

    # ───── Legales, vacía y lo que no existe ─────
    # Una página propia: enlazada en el pie, con sus apartados, párrafos y lista.
    await pag.goto(T, wait_until="networkidle")
    comprobar(await pag.locator("header a[href$='/pagina/envios-y-devoluciones']", has_text="Envíos").count() >= 1, "El menú propio de arriba lleva también a la página de envíos", ancho)
    enlace = pag.locator("footer a", has_text="Envíos y devoluciones")
    comprobar(await enlace.count() == 1, "La página propia publicada sale en el pie", ancho)
    await enlace.click(); await pag.wait_for_url(re.compile(r"/pagina/envios-y-devoluciones$")); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Envíos y devoluciones", "Plazos de entrega", "Preparamos cada pedido", "Te mandamos la etiqueta de vuelta") and await pag.locator("main li").count() >= 2 and await pag.locator("main h2").count() >= 2,
              "La página propia se lee con sus apartados, párrafos y lista", ancho)
    comprobar("Envíos y devoluciones" in await pag.title(), "La página propia lleva su título en la pestaña", ancho)
    await medir(pag, ancho, "pagina-propia")
    r = await pag.goto(f"{T}/pagina/no-existe", wait_until="networkidle")
    comprobar(r.status == 404 and await sale("Esta página no existe"), "Una página propia que no existe da 404 dentro de la tienda", ancho)
    await pag.goto(f"{T}/aviso-legal", wait_until="networkidle")
    comprobar(await sale("Casa Albar Marroquinería, S. L.", "B12345674", "Ubrique", "hola@casaalbar.es", "14 días naturales"), "El aviso legal lleva los datos de quien vende y el desistimiento", ancho)
    await medir(pag, ancho, "aviso-legal")
    await pag.goto(f"{T}/privacidad", wait_until="networkidle")
    comprobar(await sale("Quién trata tus datos", "solo usa una cookie"), "La privacidad cuenta quién trata los datos y la única cookie", ancho)
    await medir(pag, ancho, "privacidad")
    await pag.goto(f"{T}/cesta", wait_until="networkidle")
    comprobar(await sale("Todavía no has añadido nada.", "Ver la colección"), "La cesta vacía lo dice y lleva a la colección", ancho)
    await medir(pag, ancho, "cesta-vacia")
    await pag.goto(f"{T}/pago", wait_until="networkidle")
    comprobar(await sale("Tu cesta está vacía."), "Sin nada en la cesta no se puede pagar", ancho)
    r = await pag.goto(f"{T}/producto/no-existe", wait_until="networkidle")
    comprobar(r.status == 404 and await sale("Esta página no existe", "Ver la colección") and await pag.locator(".marca").count() == 1, "Un producto que no existe da 404 dentro de la tienda", ancho)
    await medir(pag, ancho, "no-encontrada")
    r = await pag.goto(f"{BASE}/00000000-0000-4000-8000-000000000000", wait_until="networkidle")
    comprobar(r.status == 404 and await sale("Esta tienda no existe"), "Una tienda que no existe da 404", ancho)
    r = await pag.goto(f"{T}/pedido/{'x' * 43}", wait_until="networkidle")
    comprobar(r.status == 404, "Un enlace de pedido inventado da 404", ancho)

    if errores:
        fallos.append((ancho, "consola", sorted(set(errores))[:8]))
    await ctx.close()

async def pago_en_linea(nav, tienda, ancho, alto):
    """Pagar con tarjeta de punta a punta contra el simulador: Stripe (página de pago), Redsys (formulario firmado), cancelar y volver a intentar."""
    ctx = await nav.new_context(viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
    pag = await ctx.new_page()
    errores = []
    pag.on("console", lambda m: errores.append(m.text) if m.type == "error" else None)
    pag.on("pageerror", lambda e: errores.append(str(e)))
    T = f"{BASE}/{tienda}"

    async def sale(*textos):
        try:
            await pag.wait_for_function("ts => { const t = document.body.innerText.split(/\\s+/).join(' ').toLowerCase(); return ts.every((x) => t.includes(x.toLowerCase())); }", arg=list(textos), timeout=8000)
            return True
        except Exception:
            return False

    async def a_pagar(forma):
        await pag.goto(f"{T}/producto/tarjetero-brisa", wait_until="networkidle")
        await pag.click("form button.boton.ancho"); await pag.wait_for_selector(".resultado .bien")
        await pag.goto(f"{T}/pago", wait_until="networkidle")
        for campo, valor in [("#correo", f"pablo.{ancho}@ejemplo.es"), ("#nombre", "Pablo Ruiz Sánchez"), ("#direccion", "Calle Real, 8"), ("#postal", "13240"), ("#ciudad", "La Solana")]:
            await pag.fill(campo, valor)
        await pag.locator("label.opcion-radio").filter(has=pag.locator("b", has_text=re.compile(f"^{re.escape(forma)}$"))).click()

    # ───── Stripe ─────
    await a_pagar("Tarjeta")
    comprobar(await sale("Al terminar pagas con tu tarjeta en una página segura", "Después pagas en la página segura de Stripe"), "Al elegir tarjeta se explica que se paga en la página segura de Stripe", ancho)
    gc = pag.locator("label.opcion-radio", has_text="Pago desde tu banco")
    comprobar(await gc.locator("input").is_disabled() and await sale("No está disponible con bancos de España"), "El pago desde el banco no se puede elegir con una dirección de España, y lo dice", ancho)
    await medir(pag, ancho, "pago-con-tarjeta")
    await pag.click("button.comprar"); await pag.wait_for_url(re.compile(r"/pagar/cs_test_\d+$"), timeout=20000)
    comprobar(await sale("Stripe de pruebas", "51,90 €"), "Hecho el pedido, se va directo a la página de pago con el importe (45,00 € y 6,90 € de envío)", ancho)
    await pag.click("button:has-text('Pagar')"); await pag.wait_for_url(re.compile(r"/pedido/[A-Za-z0-9_-]{43}\?pago=vuelta$"), timeout=20000); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Pago recibido. Gracias.", "Tarjeta · Pagado", "Confirmado") and await pag.locator(".por-pagar").count() == 0, "Al volver de pagar, el pedido sale pagado y confirmado", ancho)
    await medir(pag, ancho, "pedido-pagado")

    # ───── Redsys: se cancela en el banco y se vuelve a intentar desde el pedido ─────
    await a_pagar("Tarjeta (Redsys)")
    comprobar(await sale("en la página segura de tu banco"), "Con Redsys se explica que se paga en la página del banco", ancho)
    await pag.click("button.comprar"); await pag.wait_for_url(re.compile(r"/sis/realizarPago$"), timeout=20000)
    comprobar(await sale("Redsys de pruebas", "51,90 €"), "El formulario firmado lleva a la página del banco con el importe", ancho)
    await pag.click("text=Cancelar y volver a la tienda"); await pag.wait_for_url(re.compile(r"\?pago=cancelado$"), timeout=20000); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("No se ha completado el pago. Puedes intentarlo otra vez.", "Falta pagar", "Intentar otra vez", "Sin pagar"), "Si se cancela en el banco, el pedido lo dice y deja volver a intentarlo", ancho)
    await medir(pag, ancho, "pedido-sin-pagar")
    await pag.click("button:has-text('Intentar otra vez')"); await pag.wait_for_url(re.compile(r"/sis/realizarPago$"), timeout=20000)
    await pag.click("button:has-text('Pagar')"); await pag.wait_for_url(re.compile(r"\?pago=vuelta$"), timeout=20000); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Pago recibido. Gracias.", "Tarjeta (Redsys) · Pagado"), "Al segundo intento se paga, y el pedido sale pagado", ancho)

    # ───── Desde «Mi cuenta»: un pedido que se quedó sin pagar se paga ahí mismo, sin buscar el correo ─────
    await a_pagar("Tarjeta")
    await pag.click("button.comprar"); await pag.wait_for_url(re.compile(r"/pagar/cs_test_\d+$"), timeout=20000)
    correo = f"pablo.{ancho}@ejemplo.es"
    await pag.goto(f"{T}/cuenta", wait_until="networkidle")
    await pag.fill("#correo-cuenta", correo); await pag.click("text=Mandarme un código"); await pag.wait_for_selector("#codigo-cuenta")
    mensaje = next((m for m in reversed(correos()) if m["para"] == correo and "código" in m["asunto"]), None)
    await pag.fill("#codigo-cuenta", re.search(r"\n(\d{6})\n", mensaje["texto"]).group(1) if mensaje else "000000"); await pag.click("button:has-text('Entrar')")
    await pag.wait_for_selector(".cab-cuenta"); await pag.wait_for_load_state("networkidle")
    await pag.locator(".lista-cuenta a").first.click(); await pag.wait_for_url(re.compile(r"/cuenta/pedido/\d+$")); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Falta pagar", "Pagar ahora", "Sin pagar", "Mi cuenta") and await pag.locator("text=abre el enlace del correo").count() == 0, "Desde la cuenta, un pedido sin pagar tiene su botón «Pagar ahora»", ancho)
    await medir(pag, ancho, "cuenta-pedido-sin-pagar")
    await pag.click("button:has-text('Pagar ahora')"); await pag.wait_for_url(re.compile(r"/pagar/cs_test_\d+$"), timeout=20000)
    await pag.click("button:has-text('Pagar')"); await pag.wait_for_url(re.compile(r"/cuenta/pedido/\d+\?pago=vuelta$"), timeout=20000); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Pago recibido. Gracias.", "Tarjeta · Pagado", "Mi cuenta") and await pag.locator(".por-pagar").count() == 0, "Pagado desde la cuenta, se vuelve al pedido en la cuenta y sale pagado", ancho)
    await medir(pag, ancho, "cuenta-pedido-pagado")

    if errores:
        fallos.append((ancho, "consola del pago", sorted(set(errores))[:8]))
    await ctx.close()


PLANTILLAS = ["lujo-sereno", "vende-rapido", "gran-catalogo", "moda-editorial", "imagen-y-movimiento", "belleza", "tecnologia", "alegre-y-de-barrio"]


class Panel:
    """Quien lleva la tienda, hablando con la API como lo hace el panel: con su sesión y su sello contra peticiones falsas."""
    def __init__(self, correo, clave):
        self.tarro = http.cookiejar.CookieJar()
        self.abre = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.tarro))
        self.pedir("POST", "/auth/login", {"email": correo, "password": clave})

    def pedir(self, metodo, ruta, cuerpo=None):
        sello = next((urllib.parse.unquote(c.value) for c in self.tarro if c.name == "zoco_csrf"), None)
        cab = {"content-type": "application/json", **({"x-zoco-csrf": sello} if sello else {})}
        r = self.abre.open(urllib.request.Request(API + "/api/v1" + ruta, data=json.dumps(cuerpo or {}).encode() if metodo != "GET" else None, headers=cab, method=metodo))
        return json.loads(r.read() or b"null")


async def plantillas(nav, tienda, panel):
    """Cada plantilla, activada de verdad desde la API, en cada ancho: portada, colección, ficha, cesta y pago."""
    temas = {}
    for clave in PLANTILLAS:
        temas[clave] = panel.pedir("POST", f"/stores/{tienda}/themes", {"templateKey": clave})["id"]
    for clave in PLANTILLAS:
        panel.pedir("POST", f"/stores/{tienda}/themes/{temas[clave]}/activate")
        for ancho, alto in ANCHOS:
            subprocess.run(["redis-cli", "-u", os.environ["ZOCO_PRUEBAS_REDIS_URL"], "flushdb"], stdout=subprocess.DEVNULL)
            ctx = await nav.new_context(viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
            pag = await ctx.new_page()
            errores = []
            pag.on("console", lambda m: errores.append(m.text) if m.type == "error" and "status of 404" not in m.text else None)
            T = f"{BASE}/{tienda}"
            await pag.goto(T, wait_until="networkidle")
            comprobar(await pag.locator(f".raiz.p-{clave}").count() == 1, f"La tienda se pinta con la plantilla activa ({clave})", ancho)
            await medir(pag, ancho, f"{clave}-portada")
            await pag.goto(f"{T}/coleccion", wait_until="networkidle"); await medir(pag, ancho, f"{clave}-coleccion")
            await pag.goto(f"{T}/producto/bolso-alba", wait_until="networkidle"); await medir(pag, ancho, f"{clave}-producto")
            await pag.click("form button.boton.ancho"); await pag.wait_for_selector(".resultado .bien")
            await pag.goto(f"{T}/cesta", wait_until="networkidle"); await medir(pag, ancho, f"{clave}-cesta")
            await pag.goto(f"{T}/pago", wait_until="networkidle"); await medir(pag, ancho, f"{clave}-pago")
            if errores:
                fallos.append((ancho, f"{clave}-consola", sorted(set(errores))[:8]))
            await ctx.close()
    panel.pedir("POST", f"/stores/{tienda}/themes/{temas['lujo-sereno']}/activate")
    # Lo que cada tienda ajusta de su plantilla: logo, titular, color y sin aviso de envíos.
    from PIL import Image, ImageDraw
    logo = Image.new("RGB", (600, 160), (245, 241, 234)); d = ImageDraw.Draw(logo)
    d.ellipse([20, 20, 140, 140], fill=(31, 92, 74)); d.rectangle([170, 60, 560, 100], fill=(34, 30, 26))
    ruta = pathlib.Path(subprocess.check_output(["mktemp", "--suffix=.png"], text=True).strip()); logo.save(ruta)
    bytes_ = ruta.read_bytes()
    apunte = panel.pedir("POST", f"/stores/{tienda}/assets", {"name": "logo.png", "kind": "image", "byteSize": len(bytes_)})
    sello = next(urllib.parse.unquote(c.value) for c in panel.tarro if c.name == "zoco_csrf")
    panel.abre.open(urllib.request.Request(API + "/api/v1" + apunte["upload"]["url"], data=bytes_, headers={"content-type": "application/octet-stream", "x-zoco-csrf": sello}, method="PUT")).read()
    panel.pedir("PATCH", f"/stores/{tienda}/themes/{temas['lujo-sereno']}", {"designTokens": {"logo": apunte["id"], "acento": "#1F5C4A", "anuncio": False, "portada": {"titular": "Hecho a mano en Ubrique", "boton": "Ver las piezas"}}})
    for ancho, alto in ANCHOS:
        ctx = await nav.new_context(viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
        pag = await ctx.new_page()
        await pag.goto(f"{BASE}/{tienda}", wait_until="networkidle")
        comprobar(await pag.locator(".marca.con-logo img").count() == 1 and await pag.locator(".aviso").count() == 0 and (await pag.inner_text(".heroe h1")) == "Hecho a mano en Ubrique"
                  and "ver las piezas" in (await pag.inner_text(".heroe .boton")).lower(), "Lo ajustado en el aspecto sale en la tienda: logo, titular, botón y sin aviso", ancho)
        acento = await pag.evaluate("getComputedStyle(document.querySelector('.raiz')).getPropertyValue('--acento').trim()")
        comprobar(acento.upper() == "#1F5C4A", "El color de acento ajustado es el de la tienda", ancho)
        await medir(pag, ancho, "lujo-ajustado-portada")
        await ctx.close()


def subir_foto(panel, tienda, nombre, imagen):
    """Sube una foto a la tienda como lo hace el panel: se apunta, se mandan los bytes y queda su número."""
    ruta = pathlib.Path(subprocess.check_output(["mktemp", "--suffix=.png"], text=True).strip()); imagen.save(ruta)
    bytes_ = ruta.read_bytes()
    apunte = panel.pedir("POST", f"/stores/{tienda}/assets", {"name": nombre, "kind": "image", "byteSize": len(bytes_)})
    sello = next(urllib.parse.unquote(c.value) for c in panel.tarro if c.name == "zoco_csrf")
    panel.abre.open(urllib.request.Request(API + "/api/v1" + apunte["upload"]["url"], data=bytes_, headers={"content-type": "application/octet-stream", "x-zoco-csrf": sello}, method="PUT")).read()
    return apunte["id"]


async def constructor(nav, tienda, panel):
    """El constructor visual por dentro: un borrador con secciones nuevas se ve en la vista previa y no en público; al publicarlo, en público."""
    from PIL import Image, ImageDraw
    temas = panel.pedir("GET", f"/stores/{tienda}/themes")
    activo = next((t for t in temas["data"] if t["isActive"]), None)
    if not activo:
        activo = panel.pedir("POST", f"/stores/{tienda}/themes", {"templateKey": "lujo-sereno"})
        panel.pedir("POST", f"/stores/{tienda}/themes/{activo['id']}/activate")
    taller = Image.new("RGB", (1200, 900), (214, 200, 182)); d = ImageDraw.Draw(taller)
    d.rectangle([120, 520, 1080, 600], fill=(120, 84, 52)); d.ellipse([480, 200, 720, 440], fill=(160, 110, 70))
    invierno = Image.new("RGB", (1800, 800), (58, 52, 46)); d = ImageDraw.Draw(invierno)
    d.rounded_rectangle([1150, 180, 1550, 640], 30, fill=(140, 86, 52)); d.arc([1230, 60, 1470, 300], 180, 360, fill=(90, 56, 34), width=26)
    f_taller, f_invierno = subir_foto(panel, tienda, "taller.png", taller), subir_foto(panel, tienda, "invierno.png", invierno)
    borrador = {"inicio": [
        {"id": "portada", "tipo": "heroe", "visible": True, "props": {"titular": "Piel que dura toda la vida", "boton": "Ver los bolsos", "lado": "izquierda"}},
        {"id": "taller", "tipo": "texto-y-foto", "visible": True, "props": {"titulo": "Nuestro taller", "texto": "Cortamos y cosemos cada pieza a mano.\n\nUsamos piel curtida con extractos vegetales.", "foto": f_taller, "lado": "derecha", "boton": "Ver la colección", "enlace": "/coleccion"}},
        {"id": "invierno", "tipo": "banner", "visible": True, "props": {"titulo": "Bolsos para el invierno", "texto": "Piel gruesa y forro de lana.", "foto": f_invierno, "boton": "Ver los bolsos", "enlace": "/coleccion/bolsos"}},
        {"id": "bolsos", "tipo": "rejilla-productos", "visible": True, "props": {"titulo": "Bolsos", "cantidad": 3, "categoria": "bolsos"}},
        {"id": "dudas", "tipo": "preguntas", "visible": True, "props": {"titulo": "Preguntas frecuentes", "lista": [{"pregunta": "¿Cómo cuido la piel?", "respuesta": "Límpiala con un paño seco y dale crema neutra dos veces al año."}, {"pregunta": "¿Puedo devolverlo?", "respuesta": "Sí, en 14 días desde que lo recibes."}]}},
        {"id": "intro", "tipo": "intro", "visible": False, "props": {}},
        {"id": "promesa", "tipo": "promesa", "visible": True, "props": {}},
    ], "letras": {"titulos": "DM Serif Display"}}
    panel.pedir("PUT", f"/stores/{tienda}/themes/{activo['id']}/draft", borrador)
    enlace = panel.pedir("POST", f"/stores/{tienda}/preview-links")["url"].replace("http://localhost:3100", BASE)
    orden = ["heroe", "texto-y-foto", "banner", "rejilla-productos", "preguntas", "promesa"]
    for ancho, alto in [(390, 844), (1440, 900)]:
        subprocess.run(["redis-cli", "-u", os.environ["ZOCO_PRUEBAS_REDIS_URL"], "flushdb"], stdout=subprocess.DEVNULL)
        ctx = await nav.new_context(viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
        pag = await ctx.new_page()
        await pag.goto(f"{BASE}/{tienda}", wait_until="networkidle")
        comprobar(await pag.locator("[data-seccion=texto-y-foto]").count() == 0, "El borrador del constructor no lo ve el público", ancho)
        await pag.goto(enlace, wait_until="networkidle")
        secciones = await pag.eval_on_selector_all("main [data-seccion]", "l => l.map((x) => x.dataset.seccion)")
        comprobar(secciones == orden, f"La vista previa enseña el borrador, en su orden y sin la sección oculta ({secciones})", ancho)
        comprobar("cambios sin publicar" in await pag.inner_text(".vista-previa"), "El aviso de arriba dice que son cambios sin publicar", ancho)
        fotos = await pag.eval_on_selector_all("[data-seccion=texto-y-foto] img, [data-seccion=banner] img", "l => l.map((i) => i.complete && i.naturalWidth > 0)")
        comprobar(fotos == [True, True], "Las fotos del borrador se ven en la vista previa", ancho)
        letra = await pag.evaluate("getComputedStyle(document.querySelector('.raiz')).getPropertyValue('--titulos')")
        comprobar("DM Serif Display" in letra, "La letra de los títulos elegida se aplica", ancho)
        await pag.click("[data-seccion=preguntas] summary >> nth=0")
        comprobar("crema neutra" in await pag.inner_text("[data-seccion=preguntas]"), "Las preguntas se abren al tocarlas", ancho)
        await medir(pag, ancho, "constructor-vista-previa")
        await ctx.close()
    panel.pedir("POST", f"/stores/{tienda}/themes/{activo['id']}/draft/publish")
    panel.pedir("DELETE", f"/stores/{tienda}/preview-links")
    for ancho, alto in ANCHOS:
        ctx = await nav.new_context(viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
        pag = await ctx.new_page()
        await pag.goto(f"{BASE}/{tienda}", wait_until="networkidle")
        secciones = await pag.eval_on_selector_all("main [data-seccion]", "l => l.map((x) => x.dataset.seccion)")
        comprobar(secciones == orden and await pag.locator(".vista-previa").count() == 0 and (await pag.inner_text(".heroe h1")) == "Piel que dura toda la vida",
                  "Publicado, el público ve la portada nueva", ancho)
        await medir(pag, ancho, "constructor-portada")
        await ctx.close()
    # Se deja la portada como estaba, para lo que se recorre después.
    panel.pedir("PUT", f"/stores/{tienda}/themes/{activo['id']}/draft", {k: v for k, v in activo.get("designTokens", {}).items()})
    panel.pedir("POST", f"/stores/{tienda}/themes/{activo['id']}/draft/publish")


async def packs(nav, tienda, panel):
    """Un pack (un bolso y dos tarjeteros): la ficha dice lo que lleva, se compra y el pedido lo cuenta. Después se deja todo como estaba."""
    T = f"/stores/{tienda}"
    pack = panel.pedir("POST", T + "/products", {"title": "Regalo Alba", "description": "Un bolso y dos tarjeteros, en su caja.", "variant": {"price": {"amount": "260"}}})
    opciones = panel.pedir("GET", f"{T}/products/{pack['id']}/bundle/options")["data"]
    bolso = next(o for o in opciones if o["title"].startswith("Bolso Alba"))
    tarjetero = next(o for o in opciones if o["title"].startswith("Tarjetero Brisa"))
    panel.pedir("PUT", f"{T}/products/{pack['id']}/bundle", {"items": [{"variantId": bolso["variantId"], "quantity": 1}, {"variantId": tarjetero["variantId"], "quantity": 2}]})
    panel.pedir("PATCH", f"{T}/products/{pack['id']}", {"status": "active"})
    for ancho, alto in [(390, 844), (1440, 900)]:
        subprocess.run(["redis-cli", "-u", os.environ["ZOCO_PRUEBAS_REDIS_URL"], "flushdb"], stdout=subprocess.DEVNULL)
        ctx = await nav.new_context(viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
        pag = await ctx.new_page()
        errores = []
        pag.on("pageerror", lambda e: errores.append(str(e)))
        await pag.goto(f"{BASE}/{tienda}/producto/{pack['slug']}", wait_until="networkidle")
        lleva = " ".join((await pag.inner_text("details.lleva")).split()) if await pag.locator("details.lleva").count() else ""
        comprobar(f"1 × {bolso['title']}" in lleva and f"2 × {tarjetero['title']}" in lleva and "260,00" in await pag.inner_text("main"),
                  "La ficha del pack dice lo que lleva y su precio", ancho)
        await medir(pag, ancho, "pack-ficha")
        await pag.click("form button.boton.ancho"); await pag.wait_for_selector(".resultado .bien")
        await pag.goto(f"{BASE}/{tienda}/pago", wait_until="networkidle")
        for campo, valor in [("#correo", f"marta.{ancho}@ejemplo.es"), ("#nombre", "Marta Gil Romero"), ("#direccion", "Calle Nueva, 5"), ("#postal", "13240"), ("#ciudad", "La Solana")]:
            await pag.fill(campo, valor)
        await pag.click("label.opcion-radio:has-text('Transferencia bancaria')")
        await pag.click("button.comprar"); await pag.wait_for_url(re.compile(r"/pedido/[A-Za-z0-9_-]{43}\?nuevo=1$"), timeout=15000); await pag.wait_for_load_state("networkidle")
        linea = " ".join((await pag.inner_text("main")).split())
        comprobar("1 × Regalo Alba" in linea and f"Lleva 1 × {bolso['title']}, 2 × {tarjetero['title']}" in linea, "El pedido dice lo que lleva el pack", ancho)
        await medir(pag, ancho, "pack-pedido")
        if errores:
            fallos.append((ancho, "consola del pack", sorted(set(errores))[:8]))
        await ctx.close()
    # Se cancelan esos pedidos (lo apartado vuelve a la venta) y se archiva el pack, para lo que se recorre después.
    for p in panel.pedir("GET", T + "/orders?limit=20")["data"]:
        if p["email"].startswith("marta."):
            panel.pedir("POST", f"{T}/orders/{p['id']}/cancel", {})
    panel.pedir("POST", f"{T}/products/{pack['id']}/archive")


async def tarjetas_regalo(nav, tienda, panel):
    """Tarjetas regalo: usar una que paga una parte y otra que lo paga todo, y comprar una y recibir su código. Después se deja todo como estaba."""
    T = f"/stores/{tienda}"
    regalo = panel.pedir("POST", T + "/products", {"title": "Tarjeta regalo", "description": "Para regalar lo que quiera. Vale para toda la tienda.", "isGiftCard": True, "variant": {"title": "25 €", "price": {"amount": "25"}}})
    panel.pedir("PATCH", f"{T}/products/{regalo['id']}", {"status": "active"})
    for ancho, alto in [(390, 844), (1440, 900)]:
        subprocess.run(["redis-cli", "-u", os.environ["ZOCO_PRUEBAS_REDIS_URL"], "flushdb"], stdout=subprocess.DEVNULL)
        corta, larga = (panel.pedir("POST", T + "/gift-cards", {"amount": importe})["code"] for importe in ("30", "400"))
        ctx = await nav.new_context(viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
        pag = await ctx.new_page()
        errores = []
        pag.on("pageerror", lambda e: errores.append(str(e)))
        texto = lambda selector="main": pag.inner_text(selector)
        async def a_la_cesta(slug):
            await pag.goto(f"{BASE}/{tienda}/producto/{slug}", wait_until="networkidle")
            await pag.click("form button.boton.ancho"); await pag.wait_for_selector(".resultado .bien")
        async def pagar(correo, forma="Transferencia bancaria"):
            await pag.goto(f"{BASE}/{tienda}/pago", wait_until="networkidle")
            for campo, valor in [("#correo", correo), ("#nombre", "Rosa Vidal Campos"), ("#direccion", "Calle Nueva, 5"), ("#postal", "13240"), ("#ciudad", "La Solana")]:
                if await pag.locator(campo).count(): await pag.fill(campo, valor)
            if forma: await pag.click(f"label.opcion-radio:has-text('{forma}')")
        async def confirmar():
            await pag.click("button.comprar"); await pag.wait_for_url(re.compile(r"/pedido/[A-Za-z0-9_-]{43}\?nuevo=1$"), timeout=15000); await pag.wait_for_load_state("networkidle")
        # Una tarjeta de 30 € paga parte de un bolso de 245 €.
        await a_la_cesta("bolso-alba"); await pag.goto(f"{BASE}/{tienda}/cesta", wait_until="networkidle")
        await pag.fill("#codigo-tarjeta", "AAAA-BBBB-CCCC-DDDD"); await pag.click("form.cupon:has(#codigo-tarjeta) button"); await pag.wait_for_selector("#tarjeta-error")
        comprobar("no es de ninguna tarjeta regalo" in await texto("#tarjeta-error"), "Un código de tarjeta regalo que no existe se dice debajo del campo", ancho)
        await medir(pag, ancho, "cesta-tarjeta-error")
        await pag.fill("#codigo-tarjeta", corta.lower()); await pag.click("form.cupon:has(#codigo-tarjeta) button"); await pag.wait_for_selector(".cupon-puesto:has-text('Tarjeta regalo')")
        resumen = " ".join((await texto(".resumen")).split())
        comprobar(f"Tarjeta regalo (····{corta[-4:]}) −30,00 €" in resumen and "Te queda por pagar 215,00 €" in resumen, f"La cesta dice lo que paga la tarjeta y lo que queda: {resumen[:150]}", ancho)
        await medir(pag, ancho, "cesta-con-tarjeta")
        await pagar(f"regalo.parte.{ancho}@ejemplo.es")
        comprobar("Elige cómo pagar los 215,00 € que faltan" in " ".join((await texto("section:has(#t-pago)")).split()) and "A pagar 215,00 €" in " ".join((await texto(".resumen")).split()), "El pago dice lo que paga la tarjeta y lo que falta", ancho)
        await medir(pag, ancho, "pago-con-tarjeta")
        await confirmar()
        hecho = " ".join((await texto()).split())
        comprobar("Tarjeta regalo y Transferencia bancaria" in hecho and "Tu tarjeta regalo ya ha pagado 30,00 €: quedan 215,00 €" in hecho and "Queda por pagar 215,00 €" in hecho, "El pedido dice lo que pagó la tarjeta y lo que queda por transferencia", ancho)
        partida = await pag.locator(".estado dt").evaluate_all("xs => xs.some((x) => { const r = document.createRange(); r.selectNodeContents(x); return new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size > 1; })")
        comprobar(not partida, "En la ficha del pedido ninguna etiqueta se parte en dos líneas", ancho)
        await medir(pag, ancho, "pedido-con-tarjeta")
        # Una de 400 € lo paga todo: no se pregunta cómo pagar y el pedido queda pagado.
        await a_la_cesta("bolso-alba"); await pag.goto(f"{BASE}/{tienda}/cesta", wait_until="networkidle")
        await pag.fill("#codigo-tarjeta", larga); await pag.click("form.cupon:has(#codigo-tarjeta) button"); await pag.wait_for_selector(".cupon-puesto:has-text('Tarjeta regalo')")
        await pagar(f"regalo.todo.{ancho}@ejemplo.es", forma=None)
        comprobar(await pag.locator("[role=radiogroup][aria-labelledby=t-pago]").is_hidden() and "paga todo el pedido" in await texto("section:has(#t-pago)") and "A pagar 0,00 €" in " ".join((await texto(".resumen")).split()),
                  "Si la tarjeta lo paga todo, no se pregunta por la forma de pago", ancho)
        await medir(pag, ancho, "pago-todo-con-tarjeta")
        await confirmar()
        hecho = " ".join((await texto()).split())
        comprobar("Gracias por tu compra" in hecho and "Tarjeta regalo · Pagado" in hecho and "falta pagarlo" not in hecho, "Pagado entero con la tarjeta, el pedido queda pagado al momento", ancho)
        await medir(pag, ancho, "pedido-todo-con-tarjeta")
        # Comprar una tarjeta regalo: su ficha lo explica, y al cobrarse el pedido su página enseña el código.
        await pag.goto(f"{BASE}/{tienda}/producto/{regalo['slug']}", wait_until="networkidle")
        comprobar("Recibes el código por correo" in await texto() and "25,00" in await texto(), "La ficha de la tarjeta regalo dice cómo llega y cuánto vale", ancho)
        await medir(pag, ancho, "tarjeta-ficha")
        await pag.click("form button.boton.ancho"); await pag.wait_for_selector(".resultado .bien")
        await pagar(f"regalo.compra.{ancho}@ejemplo.es")
        await confirmar()
        comprobar("El código de tu tarjeta regalo aparecerá aquí" in await texto(), "Comprada una tarjeta, su pedido dice que el código llegará al pagar", ancho)
        del_pedido = pag.url.split("?")[0]
        pedido = next(p for p in panel.pedir("GET", T + "/orders?limit=20")["data"] if p["email"] == f"regalo.compra.{ancho}@ejemplo.es")
        cobro = panel.pedir("GET", f"{T}/orders/{pedido['id']}")["payments"][0]
        panel.pedir("POST", f"{T}/payments/{cobro['id']}/capture")
        await pag.goto(del_pedido, wait_until="networkidle")
        codigo = await pag.locator(".codigo-regalo").first.inner_text() if await pag.locator(".codigo-regalo").count() else ""
        comprobar(bool(re.fullmatch(r"[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){3}", codigo)) and "Tu tarjeta regalo" in await texto(), "Cobrado el pedido, su página enseña el código de la tarjeta comprada", ancho)
        await medir(pag, ancho, "pedido-con-codigo")
        if errores:
            fallos.append((ancho, "consola de las tarjetas regalo", sorted(set(errores))[:8]))
        await ctx.close()
    # Se devuelven y se cancelan esos pedidos (lo apartado vuelve a la venta) y se archiva la tarjeta, para lo que se recorre después.
    for p in panel.pedir("GET", T + "/orders?limit=30")["data"]:
        if not p["email"].startswith("regalo."):
            continue
        entero = panel.pedir("GET", f"{T}/orders/{p['id']}")
        cobrado = next((g for g in entero["payments"] if g["status"] == "captured"), None)
        if cobrado: panel.pedir("POST", f"{T}/payments/{cobrado['id']}/refunds", {})
        elif entero["paymentStatus"] == "paid": panel.pedir("POST", f"{T}/orders/{p['id']}/gift-card/refund", {})
        panel.pedir("POST", f"{T}/orders/{p['id']}/cancel", {})
    panel.pedir("POST", f"{T}/products/{regalo['id']}/archive")


async def idiomas(nav, tienda, panel):
    """La tienda en varios idiomas: en inglés (con el inglés de serie y lo que la tienda ha traducido), en francés (solo lo revisado) y el cambio
    de idioma. Se compra en inglés y el correo llega en inglés. Después la tienda se deja otra vez solo en español."""
    T, R = f"/stores/{tienda}", f"/stores/{tienda}/translations"
    panel.pedir("PUT", T + "/languages", {"languages": ["es", "en", "fr"], "default": "es"})
    def traducir(idioma, grupo, original, valor):
        x = next(x for x in panel.pedir("GET", f"{R}/{idioma}?group={grupo}&limit=100&q={urllib.parse.quote(original)}")["data"] if x["source"] == original)
        panel.pedir("PUT", f"{R}/{idioma}", {"key": x["key"], "value": valor})
    for grupo, original, valor in [("categorias", "Bolsos", "Bags"), ("categorias", "Pequeña piel", "Small leather goods"), ("categorias", "Cinturones", "Belts"), ("opciones", "Color", "Colour"),
                                   ("opciones", "Arena", "Sand"), ("opciones", "Negro", "Black"), ("productos", "Bolso Alba", "Alba handbag"), ("compra", "Transferencia bancaria", "Bank transfer")]:
        traducir("en", grupo, original, valor)
    for grupo, original, valor in [("categorias", "Bolsos", "Sacs"), ("fijos", "Buscar", "Rechercher"), ("fijos", "Añadir a la cesta", "Ajouter au panier")]:
        traducir("fr", grupo, original, valor)
    await asyncio.sleep(21)  # la tienda recuerda las traducciones unos segundos: se espera a que las vuelva a leer
    en = f"{BASE}/{tienda}/en"
    for ancho, alto in [(390, 844), (1440, 900)]:
        subprocess.run(["redis-cli", "-u", os.environ["ZOCO_PRUEBAS_REDIS_URL"], "flushdb"], stdout=subprocess.DEVNULL)
        ctx = await nav.new_context(viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
        pag = await ctx.new_page()
        errores = []
        pag.on("pageerror", lambda e: errores.append(str(e)))
        pag.on("console", lambda m: errores.append(m.text) if m.type == "error" else None)
        r = await pag.goto(en, wait_until="networkidle")
        await medir(pag, ancho, "idiomas-en-portada")
        comprobar(r.status == 200 and await pag.evaluate("document.documentElement.lang") == "en", "la portada en inglés responde y dice que está en inglés", ancho)
        alternos = dict(await pag.evaluate("[...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => [l.hreflang, l.href])"))
        comprobar(sorted(alternos) == ["en", "es", "fr", "x-default"] and alternos.get("en") == en and alternos.get("es") == f"{BASE}/{tienda}", f"dice a los buscadores dónde está en cada idioma: {alternos}", ancho)
        comprobar(await pag.locator("a[aria-label='Search']").count() >= 1 and await pag.locator(".pie a", has_text="Legal notice").count() == 1, "la cabecera y el pie están en inglés", ancho)
        enlaces = await pag.evaluate(f"[...document.querySelectorAll('header a[href^=\"/{tienda}\"], .pie .cols a[href^=\"/{tienda}\"]')].map((a) => a.getAttribute('href'))")
        comprobar(len(enlaces) > 5 and all(h.startswith(f"/{tienda}/en") for h in enlaces), "todos los enlaces de la cabecera y del pie siguen en inglés", ancho)
        await pag.goto(en + "/coleccion", wait_until="networkidle"); await medir(pag, ancho, "idiomas-en-coleccion")
        await pag.locator("a", has_text="Alba handbag").first.click(); await pag.wait_for_url(re.compile("/en/producto/")); await medir(pag, ancho, "idiomas-en-producto")
        boton = pag.locator("form button[type=submit].boton")
        comprobar((await boton.inner_text()).lower().startswith("add to basket · €"), f"el botón de comprar, en inglés y con el precio a la inglesa: «{await boton.inner_text()}»", ancho)
        comprobar(await pag.locator("legend", has_text="Colour").count() == 1 and await pag.locator(".impuestos", has_text="Taxes included.").count() == 1, "las opciones y los rótulos del producto, en inglés", ancho)
        await boton.click(); await pag.locator("text=Added to your basket.").first.wait_for(timeout=15000)
        await pag.goto(en + "/cesta", wait_until="networkidle"); await medir(pag, ancho, "idiomas-en-cesta")
        comprobar(await pag.locator("h1", has_text="Your basket").count() == 1 and "Alba handbag" in await pag.inner_text("main"), "la cesta, en inglés", ancho)
        await pag.goto(en + "/pago", wait_until="networkidle"); await medir(pag, ancho, "idiomas-en-pago")
        await pag.fill("#correo", f"emma-{ancho}@example.com"); await pag.fill("#nombre", "Emma Clarke"); await pag.fill("#direccion", "Calle Mayor, 3"); await pag.fill("#postal", "123"); await pag.fill("#ciudad", "La Solana")
        await pag.locator("label.opcion-radio", has_text="Bank transfer").click()
        enviar = pag.locator("button[type=submit]", has_text="Order with obligation to pay")
        await enviar.click()
        await pag.locator("text=In Spain the postcode has five digits, for example 13300").first.wait_for(timeout=15000)
        await medir(pag, ancho, "idiomas-en-pago-error", completa=False)
        await pag.fill("#postal", "13240"); await enviar.click()
        await pag.wait_for_url(re.compile("/en/pedido/"), timeout=30000); await medir(pag, ancho, "idiomas-en-pedido")
        comprobar(await pag.locator("h1", has_text="Thank you for your order").count() == 1, "la página del pedido, en inglés", ancho)
        correo = next((c for c in reversed(correos()) if c["para"] == f"emma-{ancho}@example.com"), None)
        comprobar(bool(correo) and correo["asunto"].startswith("Your order #") and "Hello Emma," in correo["texto"] and f"/{tienda}/en/pedido/" in correo["texto"] and "Hola" not in correo["texto"],
            f"el correo del pedido llega en inglés y su enlace abre el pedido en inglés: {correo and correo['asunto']}", ancho)
        for pagina in ("aviso-legal", "privacidad", "cuenta"):
            await pag.goto(f"{en}/{pagina}", wait_until="networkidle"); await medir(pag, ancho, f"idiomas-en-{pagina}")
        # El cambio de idioma del pie lleva a la misma página en el otro idioma.
        await pag.goto(en + "/coleccion/bolsos", wait_until="networkidle")
        comprobar(await pag.locator("h1", has_text="Bags").count() == 1, "la categoría, con su nombre en inglés", ancho)
        await pag.locator(".idiomas a", has_text="Español").click(); await pag.wait_for_url(f"{BASE}/{tienda}/coleccion/bolsos"); await pag.wait_for_load_state("networkidle")
        comprobar(await pag.locator("h1", has_text="Bolsos").count() == 1 and await pag.locator("a[aria-label='Buscar']").count() >= 1, "al cambiar a español se ve la misma página en español", ancho)
        await pag.locator(".idiomas a", has_text="Français").click(); await pag.wait_for_url(f"{BASE}/{tienda}/fr/coleccion/bolsos"); await medir(pag, ancho, "idiomas-fr-coleccion")
        comprobar(await pag.locator("h1", has_text="Sacs").count() == 1 and await pag.locator("a[aria-label='Rechercher']").count() >= 1 and await pag.locator("a[aria-label='Mi cuenta']").count() == 1,
            "en francés sale lo que la tienda ha traducido y revisado, y lo demás sigue en español", ancho)
        comprobar(not errores, f"sin errores en la consola: {errores[:3]}", ancho)
        # Un idioma que la tienda no tiene, o el principal con su código delante, no existen.
        for malo in ("de", "es"):
            r = await pag.goto(f"{BASE}/{tienda}/{malo}/coleccion")
            comprobar(r.status == 404, f"/{malo}/coleccion responde {r.status} y debería ser 404", ancho)
        await ctx.close()
    panel.pedir("PUT", T + "/languages", {"languages": ["es"], "default": "es"})
    await asyncio.sleep(21)


async def vista_previa(nav, tienda, panel):
    """Una tienda retirada se ve con un enlace privado: aviso arriba, productos, cesta, y en el pago se dice que no se compra."""
    panel.pedir("POST", f"/stores/{tienda}/unpublish")
    enlace = panel.pedir("POST", f"/stores/{tienda}/preview-links")["url"].replace("http://localhost:3100", BASE)
    for ancho, alto in ANCHOS:
        subprocess.run(["redis-cli", "-u", os.environ["ZOCO_PRUEBAS_REDIS_URL"], "flushdb"], stdout=subprocess.DEVNULL)
        ctx = await nav.new_context(viewport={"width": ancho, "height": alto}, locale="es-ES", timezone_id="Europe/Madrid")
        pag = await ctx.new_page()
        T = f"{BASE}/{tienda}"
        r = await pag.goto(T, wait_until="networkidle")
        comprobar(r.status == 404, "Retirada, sin enlace la tienda no existe", ancho)
        await pag.goto(enlace, wait_until="networkidle")
        comprobar(pag.url.rstrip("/") == T and await pag.locator(".vista-previa").count() == 1 and "Vista previa" in await pag.inner_text(".vista-previa")
                  and await pag.locator("a.tarjeta").count() >= 1, "Con el enlace se ve la tienda sin publicar, con el aviso de vista previa", ancho)
        robots = await pag.locator("meta[name=robots]").get_attribute("content")
        comprobar(robots is not None and "noindex" in robots, "La vista previa no la guardan los buscadores", ancho)
        await medir(pag, ancho, "vista-previa-portada")
        await pag.goto(f"{T}/producto/bolso-alba", wait_until="networkidle")
        comprobar(await pag.locator("img").first.evaluate("i => i.complete && i.naturalWidth > 0"), "En vista previa también se ven las fotos", ancho)
        await pag.click("form button.boton.ancho"); await pag.wait_for_selector(".resultado .bien")
        await pag.goto(f"{T}/pago", wait_until="networkidle")
        comprobar(await pag.locator(".aviso-vista").count() == 1 and "no se crea" in await pag.inner_text(".aviso-vista"), "En el pago de la vista previa se avisa de que el pedido no se crea", ancho)
        await medir(pag, ancho, "vista-previa-pago")
        await ctx.close()
    panel.pedir("DELETE", f"/stores/{tienda}/preview-links")
    ctx = await nav.new_context(locale="es-ES")
    pag = await ctx.new_page()
    await pag.goto(enlace, wait_until="networkidle")
    r = await pag.goto(f"{BASE}/{tienda}", wait_until="networkidle")
    comprobar(r.status == 404, "Anulados los enlaces, la tienda sin publicar ya no se ve ni con el enlace", 1440)
    await ctx.close()
    panel.pedir("POST", f"/stores/{tienda}/publish")


def dominios(tienda):
    """Por un dominio propio comprobado, la tienda se ve con direcciones limpias; por otro de la tienda, lleva al principal; uno ajeno, no existe.
    El DNS de verdad no se puede usar aquí: los dominios se dan por comprobados directamente en la base de datos."""
    sql = (f"INSERT INTO store_domains (organization_id, store_id, hostname, is_primary, verified_at, verification_token) "
           f"SELECT organization_id, id, 'www.casaalbar.test', true, now(), 'x' FROM stores WHERE id = '{tienda}'; "
           f"INSERT INTO store_domains (organization_id, store_id, hostname, is_primary, verified_at, verification_token) "
           f"SELECT organization_id, id, 'casaalbar.test', false, now(), 'x' FROM stores WHERE id = '{tienda}';")
    subprocess.run(["psql", BD, "-q", "-c", sql], check=True, stdout=subprocess.DEVNULL)
    sin_seguir = urllib.request.build_opener(type("NoSeguir", (urllib.request.HTTPRedirectHandler,), {"redirect_request": lambda *a, **k: None}))
    def pedir(host, ruta="/"):
        try:
            r = sin_seguir.open(urllib.request.Request(BASE + ruta, headers={"Host": host, "x-zoco-tienda": "00000000-0000-4000-8000-000000000000"}))
            return r.status, dict(r.headers), r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            return e.code, dict(e.headers), e.read().decode("utf-8", "replace")
    estado, _, html = pedir("www.casaalbar.test")
    comprobar(estado == 200 and "Casa Albar" in html and 'href="/producto/' in html and f'href="/{tienda}' not in html,
              "Por su dominio propio, la tienda se ve con direcciones limpias (sin el número de la tienda)", 1440)
    estado, _, html = pedir("www.casaalbar.test", "/producto/bolso-alba")
    comprobar(estado == 200 and "Bolso Alba" in html, "Por su dominio propio se abre también la ficha de un producto", 1440)
    estado, cab, _ = pedir("casaalbar.test", "/coleccion?orden=precio")
    comprobar(estado == 308 and cab.get("location") == "https://www.casaalbar.test/coleccion?orden=precio", "Por otro dominio de la tienda, lleva al principal con la misma página", 1440)
    r = urllib.request.urlopen(urllib.request.Request(f"{BASE}/{tienda}", headers={"x-zoco-tienda": tienda}))
    comprobar(f'href="/{tienda}/producto/' in r.read().decode(), "Por la dirección de ZOCO nadie puede fingir que entra por un dominio propio", 1440)
    estado, _, _ = pedir("otra-tienda.test")
    comprobar(estado == 404, "Un dominio que no es de ninguna tienda no existe", 1440)
    subprocess.run(["psql", BD, "-q", "-c", f"DELETE FROM store_domains WHERE store_id = '{tienda}'"], check=True, stdout=subprocess.DEVNULL)


async def main():
    async with async_playwright() as p:
        nav = await p.chromium.launch()
        carpeta = pathlib.Path(subprocess.check_output(["mktemp", "-d"], text=True).strip())
        await fotos_de_ejemplo(nav, carpeta)
        entorno = {**os.environ, "ZOCO_PRUEBAS_ADMIN_URL": BD}
        salida = subprocess.check_output(["node", "pruebas/sembrar-tienda.mjs", API, str(carpeta)], cwd=RAIZ / "apps" / "api", env=entorno, text=True)
        sembrada = json.loads(salida.strip().splitlines()[-1])
        tienda = sembrada["tienda"]
        for ancho, alto in ANCHOS:
            subprocess.run(["redis-cli", "-u", os.environ["ZOCO_PRUEBAS_REDIS_URL"], "flushdb"], stdout=subprocess.DEVNULL)  # cada ancho empieza sin intentos gastados
            await recorrido(nav, tienda, ancho, alto)
        for ancho, alto in [(390, 844), (1440, 900)]:
            subprocess.run(["redis-cli", "-u", os.environ["ZOCO_PRUEBAS_REDIS_URL"], "flushdb"], stdout=subprocess.DEVNULL)
            await pago_en_linea(nav, tienda, ancho, alto)
        await constructor(nav, tienda, Panel(sembrada["correo"], sembrada["clave"]))
        await packs(nav, tienda, Panel(sembrada["correo"], sembrada["clave"]))
        await tarjetas_regalo(nav, tienda, Panel(sembrada["correo"], sembrada["clave"]))
        await idiomas(nav, tienda, Panel(sembrada["correo"], sembrada["clave"]))
        if os.environ.get("ZOCO_SOLO_LUJO") != "1":
            await plantillas(nav, tienda, Panel(sembrada["correo"], sembrada["clave"]))
        await vista_previa(nav, tienda, Panel(sembrada["correo"], sembrada["clave"]))
        dominios(tienda)
        await nav.close()
    for ancho, nombre, lista in fallos:
        print(f"\n[{ancho}px · {nombre}]")
        for f in lista:
            print("  - " + f)
    print(f"\nVistas medidas: {vistas} · comprobaciones del recorrido: {comprobaciones} · con fallos: {len(fallos)}")
    sys.exit(1 if fallos else 0)


asyncio.run(main())
