#!/usr/bin/env python3
"""ZOCO · Control de diseño de la maqueta.
Abre cada pantalla en cuatro anchos, mide y guarda capturas.
Uso: python3 scripts/control-diseno.py docs/maqueta/index.html carpeta_de_capturas
"""
import asyncio, json, sys, pathlib
from playwright.async_api import async_playwright

ARCHIVO = pathlib.Path(sys.argv[1]).resolve().as_uri()
SALIDA = pathlib.Path(sys.argv[2]); SALIDA.mkdir(parents=True, exist_ok=True)
ANCHOS = [(360, 740), (390, 844), (768, 1024), (1440, 900)]
PANTALLAS = ["mando", "tiendas", "plantillas", "ia"]

MEDIR = r"""() => {
  const fallos = [];
  const visible = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const quien = (e) => (e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ').join('.') : '') + ' «' + (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40) + '»');
  const de = document.documentElement;
  if (de.scrollWidth > de.clientWidth + 1) fallos.push('La página desborda a lo ancho: ' + de.scrollWidth + ' > ' + de.clientWidth);
  const ancho = de.clientWidth;
  for (const e of document.querySelectorAll('body *')) {
    if (!visible(e) || e.classList.contains('oculto')) continue;
    const r = e.getBoundingClientRect();
    const enDesplazable = e.closest('.chips');
    if (!enDesplazable && (r.right > ancho + 1 || r.left < -1)) fallos.push('Se sale de la pantalla: ' + quien(e));
  }
  // Texto cortado sin puntos suspensivos
  for (const e of document.querySelectorAll('h1,h2,h3,p,b,span,dd,dt,label,button,a,div.val,div.et')) {
    if (!visible(e) || e.classList.contains('oculto') || e.children.length > 0 && !['B','SPAN','BUTTON','A'].includes(e.tagName)) continue;
    const s = getComputedStyle(e);
    if (e.scrollWidth > e.clientWidth + 1 && s.textOverflow !== 'ellipsis' && s.overflowX !== 'auto' && s.display !== 'inline' && !e.closest('.chips')) fallos.push('Texto cortado sin puntos suspensivos: ' + quien(e));
  }
  // Tamaño de lo que se toca
  const tocables = [...document.querySelectorAll('button, a[href], input, select, textarea')].filter(visible);
  for (const e of tocables) {
    const r = e.getBoundingClientRect();
    if (r.height < 43.5 || r.width < 43.5) fallos.push('Menos de 44 px (' + Math.round(r.width) + '×' + Math.round(r.height) + '): ' + quien(e));
  }
  // Tarjetas: nada sale de su tarjeta
  for (const t of document.querySelectorAll('.tarjeta, .hoja')) {
    if (!visible(t)) continue;
    const rt = t.getBoundingClientRect();
    for (const e of t.querySelectorAll('*')) {
      if (!visible(e) || e.closest('.chips')) continue;
      const r = e.getBoundingClientRect();
      if (r.right > rt.right + 1 || r.left < rt.left - 1) { fallos.push('Se sale de su tarjeta: ' + quien(e)); break; }
    }
  }
  // Textos prohibidos
  const texto = document.body.innerText;
  for (const malo of ['undefined', 'NaN', 'null', 'Lorem', '[object']) if (texto.includes(malo)) fallos.push('Aparece el texto «' + malo + '»');
  // Contraste de los textos
  const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const rgba = (t) => { const m = t.match(/[\d.]+/g); return m ? m.map(Number) : null; };
  const fondoDe = (e) => { let base = [14, 15, 18]; const pila = []; for (let x = e; x; x = x.parentElement) { const c = rgba(getComputedStyle(x).backgroundColor); if (c && (c[3] === undefined || c[3] > 0)) { pila.push(c); if (c[3] === undefined || c[3] === 1) break; } } let col = pila.length && (pila[pila.length - 1][3] === undefined || pila[pila.length - 1][3] === 1) ? pila.pop().slice(0, 3) : rgba(getComputedStyle(document.body).backgroundColor).slice(0, 3); while (pila.length) { const c = pila.pop(); const a = c[3]; col = col.map((v, i) => v * (1 - a) + c[i] * a); } return col; };
  const vistos = new Set();
  for (const e of document.querySelectorAll('body *')) {
    if (!visible(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(e); const c = rgba(s.color); if (!c) continue;
    const f = fondoDe(e); const l1 = lum(c.slice(0, 3)), l2 = lum(f); const razon = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
    const grande = parseFloat(s.fontSize) >= 18.5 || (parseFloat(s.fontSize) >= 14 && parseInt(s.fontWeight) >= 700);
    const clave = s.color + '|' + f.map(Math.round).join(',');
    if (razon < (grande ? 3 : 4.5) && !vistos.has(clave) && !e.disabled && !e.closest('[disabled]')) { vistos.add(clave); fallos.push('Contraste bajo (' + razon.toFixed(2) + '): ' + quien(e)); }
  }
  // La barra inferior no tapa el final
  const barra = document.querySelector('.inferior');
  if (barra && visible(barra)) {
    window.scrollTo(0, de.scrollHeight);
    const ult = [...document.querySelectorAll('#cuerpo .tarjeta, #cuerpo .btn')].filter(visible).pop();
    if (ult && ult.getBoundingClientRect().bottom > barra.getBoundingClientRect().top - 4) fallos.push('La barra inferior tapa el último elemento');
    window.scrollTo(0, 0);
  }
  // El menú lateral ocupa toda la altura
  const lat = document.querySelector('.lateral');
  if (lat && visible(lat) && Math.abs(lat.getBoundingClientRect().height - innerHeight) > 2) fallos.push('El menú lateral no ocupa toda la altura');
  return fallos;
}"""

async def main():
    resumen, total = [], 0
    async with async_playwright() as p:
        nav = await p.chromium.launch()
        for ancho, alto in ANCHOS:
            pag = await nav.new_page(viewport={"width": ancho, "height": alto})
            errores = []
            pag.on("console", lambda m: errores.append(m.text) if m.type == "error" and "ERR_TUNNEL" not in m.text and "ERR_INTERNET" not in m.text and "ERR_NAME" not in m.text else None)
            pag.on("pageerror", lambda e: errores.append(str(e)))
            pasos = []
            for nombre in PANTALLAS:
                pasos.append((nombre, f"location.hash='{nombre}'", None))
            pasos += [
                ("tiendas-vacia", "location.hash='tiendas'", "document.querySelector('#busca-tiendas').value='zzz';document.querySelector('#busca-tiendas').dispatchEvent(new Event('input',{bubbles:true}))"),
                ("plantillas-favoritas-vacia", "location.hash='plantillas'", "document.querySelector('[data-accion=f-pl][data-valor=favoritas]').click()"),
                ("hoja-nueva-tienda", "location.hash='tiendas'", "document.querySelector('#b-crear').click();document.querySelector('.opcion[data-accion=nueva-tienda]').click();document.querySelector('#f-tienda button[type=submit]').click()"),
                ("hoja-tienda-nombre-largo", "location.hash='tiendas'", "document.querySelector('[data-accion=ver-tienda][data-valor=mimbre]').click()"),
                ("hoja-plantilla", "location.hash='plantillas'", "document.querySelector('[data-accion=ver-pl]').click()"),
                ("hoja-importar", "location.hash='plantillas'", "document.querySelector('#b-crear').click();document.querySelector('.opcion[data-accion=importar]').click()"),
                ("hoja-aspecto", "location.hash='mando'", "document.querySelector('[data-accion=aspecto]').click()"),
                ("ia-en-pausa", "location.hash='ia'", "document.querySelector('[data-accion=parar]').click();document.querySelector('[data-accion=confirmar-parar]').click()"),
                ("mando-claro", "location.hash='mando'", "document.documentElement.dataset.tema='claro'"),
                ("ia-claro", "location.hash='ia'", "document.documentElement.dataset.tema='claro'"),
            ]
            for nombre, ir, despues in pasos:
                await pag.goto(ARCHIVO); await pag.evaluate("try{localStorage.clear()}catch(e){}"); await pag.goto(ARCHIVO)
                await pag.wait_for_timeout(350)
                await pag.evaluate(ir); await pag.wait_for_timeout(120)
                if despues:
                    await pag.evaluate(despues); await pag.wait_for_timeout(200)
                fallos = await pag.evaluate(MEDIR)
                await pag.screenshot(path=str(SALIDA / f"{ancho}-{nombre}.png"), full_page=not nombre.startswith("hoja"))
                total += 1
                if fallos:
                    resumen.append((ancho, nombre, sorted(set(fallos))))
            if errores:
                resumen.append((ancho, "consola", sorted(set(errores))))
            await pag.close()
        await nav.close()
    for ancho, nombre, fallos in resumen:
        print(f"\n[{ancho}px · {nombre}]")
        for f in fallos[:12]: print("  -", f)
    print(f"\nVistas revisadas: {total} · con fallos: {len(resumen)}")
    sys.exit(1 if resumen else 0)

asyncio.run(main())
