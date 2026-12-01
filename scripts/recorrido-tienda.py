#!/usr/bin/env python3
"""ZOCO · Recorrido de la tienda pública con un navegador de verdad.
Siembra «Casa Albar» (marca inventada), y en cinco anchos hace lo que haría quien compra: mirar la portada, buscar, ordenar,
entrar en una categoría y en un producto, elegir color, añadir a la cesta, cambiar cantidades, equivocarse al pagar, hacer el
pedido y abrir el enlace del correo. En cada pantalla mide (lo mismo que el control de diseño del panel) y guarda una captura.
Uso: lo arranca scripts/recorrido-tienda.sh, que levanta la API y la tienda sobre una base de datos recién creada.
"""
import asyncio, json, os, pathlib, re, subprocess, sys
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
    letras = await pag.evaluate("""[document.fonts.check('500 20px "Cormorant Garamond"'), document.fonts.check('16px "Jost Variable"')]""")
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
    await medir(pag, ancho, "producto-anadido")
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
    comprobar(await sale("248,00 €"), "Contra reembolso suma su recargo al total antes de pagar", ancho)
    await pag.click("label.opcion-radio:has-text('Transferencia bancaria')")
    await pag.click("label.marca-casilla:has-text('novedades')")
    await pag.click("button.comprar"); await pag.wait_for_url(re.compile(r"/pedido/[A-Za-z0-9_-]{43}\?nuevo=1$"), timeout=15000); await pag.wait_for_load_state("networkidle")
    comprobar(await sale("Gracias por tu compra", "Cómo pagar", "ES12 3456", "Bolso Alba · Negro", "245,00 €", "Calle Mayor, 3"), "Hecho el pedido, se da las gracias con las instrucciones de la transferencia y el resumen", ancho)
    comprobar(await pag.locator(".cuenta-cesta").count() == 0, "Hecho el pedido, la cesta queda vacía", ancho)
    await medir(pag, ancho, "pedido-hecho")
    enlace = pag.url.split("?")[0]
    aviso = next((m for m in reversed(correos()) if m["para"] == correo), None)
    comprobar(aviso is not None and aviso["asunto"].startswith("Tu pedido #") and enlace.replace(BASE, "") in aviso["texto"] and aviso.get("responderA") == "hola@casaalbar.es",
              "Llega el correo del pedido con el enlace para seguirlo y las respuestas van a la tienda", ancho)
    await pag.goto(enlace, wait_until="networkidle")
    comprobar(await sale("Pedido #", "Recibido", "Transferencia bancaria · Sin pagar") and "Gracias por tu compra" not in await texto(), "El enlace del correo abre el pedido con su estado", ancho)
    await medir(pag, ancho, "pedido")

    # ───── Legales, vacía y lo que no existe ─────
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


async def main():
    async with async_playwright() as p:
        nav = await p.chromium.launch()
        carpeta = pathlib.Path(subprocess.check_output(["mktemp", "-d"], text=True).strip())
        await fotos_de_ejemplo(nav, carpeta)
        entorno = {**os.environ, "ZOCO_PRUEBAS_ADMIN_URL": BD}
        salida = subprocess.check_output(["node", "pruebas/sembrar-tienda.mjs", API, str(carpeta)], cwd=RAIZ / "apps" / "api", env=entorno, text=True)
        tienda = json.loads(salida.strip().splitlines()[-1])["tienda"]
        for ancho, alto in ANCHOS:
            subprocess.run(["redis-cli", "-u", os.environ["ZOCO_PRUEBAS_REDIS_URL"], "flushdb"], stdout=subprocess.DEVNULL)  # cada ancho empieza sin intentos gastados
            await recorrido(nav, tienda, ancho, alto)
        await nav.close()
    for ancho, nombre, lista in fallos:
        print(f"\n[{ancho}px · {nombre}]")
        for f in lista:
            print("  - " + f)
    print(f"\nVistas medidas: {vistas} · comprobaciones del recorrido: {comprobaciones} · con fallos: {len(fallos)}")
    sys.exit(1 if fallos else 0)


asyncio.run(main())
