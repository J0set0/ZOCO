# Mide cada pantalla en cuatro anchos: desbordes, textos que se salen, botones pequeños, y saca una captura.
import asyncio, json, pathlib, sys, http.server, threading, functools
from playwright.async_api import async_playwright

ANCHOS = [360, 390, 768, 1440]
filtro = sys.argv[1] if len(sys.argv) > 1 else ""
LOCAL = pathlib.Path("local"); CAPTURAS = pathlib.Path("capturas"); CAPTURAS.mkdir(exist_ok=True)

MEDIR = """() => {
  const fallos = [], doc = document.documentElement;
  if (doc.scrollWidth > innerWidth + 1) fallos.push('La página se sale a lo ancho: ' + doc.scrollWidth + ' px');
  const caja = (e) => e.getBoundingClientRect();
  for (const e of document.querySelectorAll('body *')) {
    const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || e.closest('svg') && e.tagName !== 'svg') continue;
    const r = caja(e); if (!r.width) continue;
    const enCaja = (() => { for (let a = e.parentElement; a; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; })();
    if (r.right > innerWidth + 1 && s.position !== 'fixed' && !enCaja) fallos.push('Se sale por la derecha: ' + e.tagName + '.' + e.className + ' «' + (e.innerText||'').slice(0,40) + '»');
    if ((e.tagName === 'A' || e.tagName === 'BUTTON' || e.tagName === 'SUMMARY') && !e.closest('p')) {
      if (r.height < 43.5 && !e.closest('.migas')) fallos.push('Toque pequeño (' + Math.round(r.width) + '×' + Math.round(r.height) + '): ' + e.tagName + ' «' + (e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,30) + '»');
    }
    if (e.children.length === 0 && !e.classList.contains('vis') && e.scrollWidth > e.clientWidth + 1 && s.overflow !== 'visible' && s.textOverflow !== 'ellipsis') fallos.push('Texto cortado: «' + e.innerText.slice(0,40) + '»');
  }
  for (const t of document.querySelectorAll('a, button, .num, .boton')) {
    const s = getComputedStyle(t); if (s.display === 'none') continue;
    if (s.whiteSpace === 'nowrap' && t.scrollWidth > t.clientWidth + 1) fallos.push('Botón o cifra que no cabe: «' + t.innerText.slice(0,40) + '»');
  }
  return { fallos: [...new Set(fallos)], alto: doc.scrollHeight };
}"""

async def main():
    Manejador = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(LOCAL))
    Manejador.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8765), Manejador)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    altos, total = {}, 0
    async with async_playwright() as p:
        nav = await p.chromium.launch()
        for f in sorted(LOCAL.glob(f"{filtro}*.html")):
            disp = "movil" if f.stem.endswith("-movil") else "ordenador"
            for ancho in ([360, 390] if disp == "movil" else [768, 1440]):
                pag = await nav.new_page(viewport={"width": ancho, "height": 900})
                errores = []
                pag.on("console", lambda m: errores.append(m.text) if m.type == "error" and "fonts.g" not in m.text else None)
                pag.on("pageerror", lambda e: errores.append(str(e)))
                await pag.route("**/fonts.googleapis.com/**", lambda r: r.abort())
                await pag.goto(f"http://127.0.0.1:8765/{f.name}", wait_until="load")
                r = await pag.evaluate(MEDIR)
                fallos = r["fallos"] + [e for e in errores if "net::ERR" not in e]
                if ancho in (390, 1440): altos[f.stem] = r["alto"]
                await pag.screenshot(path=str(CAPTURAS / f"{f.stem}-{ancho}.png"), full_page=True)
                if fallos:
                    total += len(fallos); print(f"\n[{f.stem} · {ancho}]"); [print("  -", x) for x in fallos[:15]]
                await pag.close()
        await nav.close()
    pathlib.Path("altos.json").write_text(json.dumps({**(json.loads(pathlib.Path("altos.json").read_text()) if pathlib.Path("altos.json").exists() else {}), **altos}, indent=1))
    srv.shutdown()
    print(f"\nFallos: {total}")

asyncio.run(main())
