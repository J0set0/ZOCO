"""ZOCO · Ensayo de la instalación con un navegador de verdad. Lo lanza scripts/ensayo-servidor.sh.

Entra por https a través de Caddy, con el panel y las tiendas en dos dominios distintos, y hace lo primero que hará quien lo instale:
crear la cuenta con el código de instalación, crear y publicar una tienda, abrir el constructor visual y comprar.
Uso: python3 scripts/ensayo-servidor.py <código de instalación> <carpeta de capturas>
"""
import asyncio, json, re, sys
from playwright.async_api import async_playwright
CODIGO, CAPTURAS = sys.argv[1], sys.argv[2]
PANEL, TIENDAS = "https://panel.zoco.test", "https://tiendas.zoco.test"
hechas, fallos = 0, []
def comprobar(bien, que):
    global hechas; hechas += 1
    print(("  bien  " if bien else "  FALLO ") + que)
    if not bien: fallos.append(que)

async def main():
    async with async_playwright() as p:
        nav = await p.chromium.launch(args=["--host-resolver-rules=MAP *.zoco.test 127.0.0.1", "--no-proxy-server"])
        ctx = await nav.new_context(viewport={"width": 1440, "height": 900}, locale="es-ES", timezone_id="Europe/Madrid", ignore_https_errors=True)
        pag = await ctx.new_page(); consola = []
        pag.on("console", lambda m: consola.append(m.text) if m.type == "error" else None)
        pag.on("pageerror", lambda e: consola.append(str(e)))
        # 1 · La primera cuenta, con el código que da el instalador.
        await pag.goto(PANEL + "/", wait_until="networkidle")
        if pag.url.endswith("/entrar"):
            print("  (la cuenta ya estaba creada: se entra con ella)")
            await pag.fill("#email", "jose@ejemplo.es"); await pag.fill("#password", "una-clave-larga-de-ensayo-2026"); await pag.click("button[type=submit]"); await pag.wait_for_url(PANEL + "/")
        else:
            comprobar(pag.url == PANEL + "/instalar", "Recién instalado, el panel lleva a crear la primera cuenta")
            for campo, valor in [("code", "AAAA-BBBB-CCCC"), ("name", "Jose Tomas"), ("email", "jose@ejemplo.es"), ("password", "una-clave-larga-de-ensayo-2026"), ("organization", "Mis Tiendas")]:
                await pag.fill("#" + campo, valor)
            await pag.click("button[type=submit]"); await pag.wait_for_selector(".campo .err, .alerta")
            comprobar(pag.url.endswith("/instalar"), "Con un código de instalación equivocado no se crea la cuenta")
            consola.clear()  # el rechazo del código equivocado queda apuntado en la consola del navegador, y es lo esperado
            await pag.fill("#code", CODIGO); await pag.click("button[type=submit]"); await pag.wait_for_url(PANEL + "/")
            comprobar("Hola" in await pag.inner_text("h1"), "Con el código bueno se crea la cuenta y se entra en el panel")
        await pag.screenshot(path=f"{CAPTURAS}/1-panel.png")
        galletas = {c["name"]: c for c in await ctx.cookies(PANEL)}
        sesion = next((c for n, c in galletas.items() if "sesion" in n or "session" in n), None)
        comprobar(bool(galletas) and all(c["secure"] for c in galletas.values()), f"Todas las cookies del panel viajan solo por https ({', '.join(galletas)})")
        comprobar(sesion is not None and sesion["httpOnly"], "La cookie de la sesión no la puede leer ningún programa de la página")
        # 2 · Una tienda con un producto, por la API que pasa por el panel (como hace el panel).
        sello = re.sub(r"%([0-9A-Fa-f]{2})", lambda m: chr(int(m.group(1), 16)), galletas["zoco_csrf"]["value"])
        async def api(metodo, ruta, cuerpo=None):
            r = await pag.evaluate("""async ([metodo, ruta, cuerpo, sello]) => { const r = await fetch("/api/v1" + ruta, { method: metodo, credentials: "same-origin", headers: { "content-type": "application/json", "x-zoco-csrf": sello }, body: metodo === "GET" ? undefined : JSON.stringify(cuerpo ?? {}) }); return [r.status, await r.text()]; }""", [metodo, ruta, cuerpo, sello])
            if r[0] >= 300: raise RuntimeError(f"{metodo} {ruta}: {r[0]} {r[1]}")
            return json.loads(r[1]) if r[1] else None
        t = (await api("POST", "/stores", {"name": "Bici Sur", "kind": "physical", "shipping": {"price": "4,90", "freeOver": 60, "minDays": 1, "maxDays": 3}}))["id"]
        T = "/stores/" + t
        await api("PATCH", T + "/settings", {"branding": {"displayName": "Bici Sur", "supportEmail": "hola@bicisur.es"}})
        await api("PATCH", "/organizations/current", {"billing": {"legalName": "Mis Tiendas Online, S. L.", "taxId": "B12345674", "line1": "Calle Real, 1", "postalCode": "13240", "city": "La Solana", "country": "ES"}})
        formas = (await api("GET", T + "/payment-methods"))["data"]
        await api("PATCH", f"{T}/payment-methods/{next(f for f in formas if f['provider'] == 'transferencia')['id']}", {"isEnabled": True, "config": {"instructions": "Haz la transferencia a la cuenta ES12 3456 7890 1234 5678 9012."}})
        prod = await api("POST", T + "/products", {"title": "Timbre clásico", "description": "De latón, con el sonido de siempre.", "variant": {"sku": "TIM-1", "price": {"amount": "12,50"}}})
        almacen = (await api("GET", "/warehouses"))["data"][0]["id"]
        await api("POST", T + "/inventory/adjustments", {"variantId": prod["variants"][0]["id"], "warehouseId": almacen, "onHand": 5})
        await api("PATCH", f"{T}/products/{prod['id']}", {"status": "active"})
        await api("POST", T + "/publish")
        comprobar(True, "Por la API que pasa por el panel se crea una tienda, un producto con género y se publica")
        await pag.goto(f"{PANEL}/productos?tienda={t}", wait_until="networkidle")
        comprobar("Timbre clásico" in await pag.inner_text("main"), "El producto sale en el panel")
        # 3 · El constructor visual: el panel (un dominio) enseña la tienda (otro dominio) dentro de su pantalla.
        await pag.goto(f"{PANEL}/tiendas/{t}/constructor", wait_until="networkidle")
        await pag.wait_for_selector("iframe"); await pag.wait_for_timeout(2500)
        marco = next((f for f in pag.frames if f.url.startswith(TIENDAS)), None)
        dentro = (await marco.inner_text("body")) if marco else ""
        comprobar(marco is not None and "Bici Sur" in dentro, "El constructor del panel enseña la tienda dentro de su pantalla, estando cada uno en su dominio con https")
        await pag.screenshot(path=f"{CAPTURAS}/2-constructor.png")
        # 3b · Todas las pantallas del panel a las que se llega con dos toques, con la política de contenido puesta: ninguna debe
        # quejarse en la consola (un programa, un estilo o una foto que la política no dejara cargar saldría ahí).
        vistas, cola, quejas = set(), ["/", f"/tiendas/{t}", f"/productos?tienda={t}", f"/productos/{t}/{prod['id']}", f"/pedidos?tienda={t}", "/configuracion", "/clientes?tienda=" + t], []
        pag.on("console", lambda m: quejas.append(f"{pag.url}: {m.text}") if m.type == "error" else None)
        while cola and len(vistas) < 90:
            ruta = cola.pop(0)
            if ruta in vistas or "/salir" in ruta or "/constructor" in ruta or "/api/" in ruta: continue
            vistas.add(ruta)
            r = await pag.goto(PANEL + ruta, wait_until="networkidle")
            if r is None or r.status >= 400: quejas.append(f"{ruta}: responde {r.status if r else 'nada'}"); continue
            if len(vistas) <= 30:
                for h in await pag.eval_on_selector_all("a[href^='/']", "xs => xs.map((x) => x.getAttribute('href'))"):
                    if h not in vistas and h not in cola: cola.append(h)
        comprobar(len(vistas) >= 40 and not quejas, f"{len(vistas)} pantallas del panel se abren con la política de contenido puesta y ninguna se queja: {quejas[:4]}")
        # 4 · La tienda pública: ver, añadir a la cesta y comprar por transferencia.
        fuera = await nav.new_context(viewport={"width": 390, "height": 844}, locale="es-ES", timezone_id="Europe/Madrid", ignore_https_errors=True)
        tp = await fuera.new_page(); consola_t = []
        tp.on("console", lambda m: consola_t.append(m.text) if m.type == "error" else None); tp.on("pageerror", lambda e: consola_t.append(str(e)))
        r = await tp.goto(f"{TIENDAS}/{t}", wait_until="networkidle")
        comprobar(r.status == 200 and "Timbre clásico" in await tp.inner_text("body"), "La tienda publicada se ve en su dirección con https")
        comprobar(r.headers.get("strict-transport-security", "").startswith("max-age="), "La tienda dice al navegador que solo se entra por https")
        await tp.screenshot(path=f"{CAPTURAS}/3-tienda.png")
        await tp.goto(f"{TIENDAS}/{t}/producto/{prod['slug']}", wait_until="networkidle")
        await tp.click("form button.boton.ancho"); await tp.wait_for_selector(".resultado .bien")
        cesta = await fuera.cookies(TIENDAS)
        comprobar(bool(cesta) and all(c["secure"] and c["httpOnly"] for c in cesta), "La cookie de la cesta viaja solo por https y no se puede leer desde la página")
        await tp.goto(f"{TIENDAS}/{t}/pago", wait_until="networkidle")
        for campo, valor in [("#correo", "rosa.vidal@ejemplo.es"), ("#nombre", "Rosa Vidal Campos"), ("#direccion", "Calle Nueva, 5"), ("#postal", "13240"), ("#ciudad", "La Solana")]: await tp.fill(campo, valor)
        await tp.click("label.opcion-radio:has-text('Transferencia bancaria')")
        await tp.click("button.comprar"); await tp.wait_for_url(re.compile(r"/pedido/[A-Za-z0-9_-]{43}\?nuevo=1$"), timeout=20000); await tp.wait_for_load_state("networkidle")
        comprobar("Gracias por tu compra" in await tp.inner_text("main") and tp.url.startswith(TIENDAS), "Se compra por transferencia y se llega a la página del pedido")
        await tp.screenshot(path=f"{CAPTURAS}/4-pedido.png", full_page=True)
        await pag.goto(f"{PANEL}/pedidos?tienda={t}", wait_until="networkidle")
        comprobar("Rosa Vidal" in await pag.inner_text("main"), "El pedido aparece en el panel")
        comprobar(not consola and not consola_t, f"Ningún error en la consola del navegador (ni del panel ni de la tienda): {(consola + consola_t)[:4]}")
        print(json.dumps({"tienda": t}))
        await nav.close()
asyncio.run(main())
print(f"\nComprobaciones: {hechas} · con fallos: {len(fallos)}")
sys.exit(1 if fallos else 0)
