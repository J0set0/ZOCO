#!/usr/bin/env python3
"""ZOCO · Control de diseño de la maqueta.
Abre cada pantalla y cada estado en cinco anchos, mide y guarda capturas.
Uso: python3 scripts/control-diseno.py docs/maqueta/index.html carpeta_de_capturas
El panel real se mide con scripts/recorrido-panel.sh, que además lo prueba de principio a fin.
"""
import asyncio, json, sys, pathlib
from playwright.async_api import async_playwright

ARCHIVO = pathlib.Path(sys.argv[1]).resolve().as_uri()
SALIDA = pathlib.Path(sys.argv[2]); SALIDA.mkdir(parents=True, exist_ok=True)
ANCHOS = [(360, 740), (390, 844), (768, 1024), (1100, 800), (1440, 900)]  # 1100: el ordenador más estrecho, donde menos sitio hay
import os
if os.environ.get("ZOCO_ANCHOS"):  # para repasar un ancho concreto, por ejemplo ZOCO_ANCHOS=1600x900
    ANCHOS = [tuple(int(n) for n in par.split("x")) for par in os.environ["ZOCO_ANCHOS"].split(",")]
PANTALLAS = ["inicio", "tiendas", "crear", "productos", "producto", "pedidos", "clientes", "marketing", "automatizaciones", "analisis", "plantillas", "apps", "configuracion", "editor", "vista"]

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
    const enDesplazable = e.closest('.chips,.pestanas,.ed-menu,.pasos');
    if (!enDesplazable && (r.right > ancho + 1 || r.left < -1)) fallos.push('Se sale de la pantalla: ' + quien(e));
  }
  // La página se adapta al ancho del aparato y deja ampliar con los dedos a quien lo necesite
  const vista = document.querySelector('meta[name=viewport]')?.content || '';
  if (!/width=device-width/.test(vista)) fallos.push('La página no dice que se adapte al ancho del aparato (viewport): «' + vista + '»');
  if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/.test(vista)) fallos.push('La página impide ampliar con los dedos: «' + vista + '»');
  // En el móvil, el iPhone amplía la pantalla sola al tocar un campo con letra de menos de 16 px (y ya no vuelve a su sitio)
  if (innerWidth < 900) for (const c of document.querySelectorAll('input, select, textarea')) {
    if (!visible(c) || ['checkbox', 'radio', 'hidden', 'range', 'file', 'color', 'submit', 'button'].includes(c.type)) continue;
    const letra = parseFloat(getComputedStyle(c).fontSize);
    if (letra < 16) fallos.push('Campo con letra de ' + letra + ' px: el iPhone ampliaría la pantalla al tocarlo (' + (c.id || c.name || c.getAttribute('aria-label') || c.placeholder || c.tagName) + ')');
  }
  // Las fotos no se deforman: se ven con la misma proporción con la que se recortan
  for (const f of document.querySelectorAll('img')) {
    if (!visible(f) || !f.naturalWidth || !f.naturalHeight) continue;
    const r = f.getBoundingClientRect(), ajuste = getComputedStyle(f).objectFit;
    if ((ajuste === 'fill' || ajuste === '') && r.width > 24 && Math.abs(r.width / r.height - f.naturalWidth / f.naturalHeight) > 0.06 * (f.naturalWidth / f.naturalHeight)) fallos.push('Imagen deformada: ' + (f.alt || f.getAttribute('src')));
  }
  // Texto cortado sin puntos suspensivos
  for (const e of document.querySelectorAll('h1,h2,h3,p,b,span,dd,dt,label,button,a,div.val,div.et')) {
    if (!visible(e) || e.classList.contains('oculto') || e.children.length > 0 && !['B','SPAN','BUTTON','A'].includes(e.tagName)) continue;
    const s = getComputedStyle(e);
    if (e.scrollWidth > e.clientWidth + 1 && s.textOverflow !== 'ellipsis' && s.overflowX !== 'auto' && s.display !== 'inline' && !e.closest('.chips,.pestanas,.ed-menu,.pasos')) fallos.push('Texto cortado sin puntos suspensivos: ' + quien(e));
  }
  // Texto estrujado: una columna tan estrecha que el texto baja letra a letra
  for (const e of document.querySelectorAll('h1,h2,h3,p,b,span,dd,dt,label,td,th')) {
    if (!visible(e) || e.classList.contains('oculto') || e.children.length > 0) continue;
    const texto = (e.innerText || '').trim(), s = getComputedStyle(e), r = e.getBoundingClientRect(), letra = parseFloat(s.fontSize) || 16;
    if (texto.length >= 6 && r.width < letra * 2.5 && r.height > letra * 4) fallos.push('Texto estrujado en una columna demasiado estrecha: ' + quien(e));
  }
  // Tamaño de lo que se toca
  // Una casilla se toca por su etiqueta: es la etiqueta la que debe medir 44 px, no el cuadradito.
  const tocables = [...document.querySelectorAll('button, a[href], input, select, textarea, label.casilla')].filter((e) => visible(e) && !e.classList.contains('oculto') && !(e.matches('input[type=checkbox], input[type=radio]') && e.closest('label.casilla')));
  for (const e of tocables) {
    const r = e.getBoundingClientRect();
    if (r.height < 43.5 || r.width < 43.5) fallos.push('Menos de 44 px (' + Math.round(r.width) + '×' + Math.round(r.height) + '): ' + quien(e));
  }
  // Tarjetas: nada sale de su tarjeta
  for (const t of document.querySelectorAll('.tarjeta, .hoja')) {
    if (!visible(t)) continue;
    const rt = t.getBoundingClientRect();
    for (const e of t.querySelectorAll('*')) {
      if (!visible(e) || e.closest('.chips,.pestanas,.ed-menu,.pasos')) continue;
      const r = e.getBoundingClientRect();
      if (r.right > rt.right + 1 || r.left < rt.left - 1) { fallos.push('Se sale de su tarjeta: ' + quien(e)); break; }
    }
  }
  // Textos prohibidos
  const texto = document.body.innerText;
  // Como palabra suelta: una clave al azar (la de comprobar un dominio, por ejemplo) puede llevar «NaN» o «null» dentro sin que sea un fallo.
  for (const malo of ['undefined', 'NaN', 'null', 'Lorem']) if (new RegExp('(^|[^A-Za-z0-9_-])' + malo + '($|[^A-Za-z0-9_-])').test(texto)) fallos.push('Aparece el texto «' + malo + '»');
  if (texto.includes('[object')) fallos.push('Aparece el texto «[object»');
  // Contraste de los textos
  const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const rgba = (t) => { const m = t.match(/[\d.]+/g); return m ? m.map(Number) : null; };
  const fondoDe = (e) => { const pila = []; for (let x = e; x; x = x.parentElement) { if (getComputedStyle(x).backgroundImage !== 'none') return null; const c = rgba(getComputedStyle(x).backgroundColor); if (c && (c[3] === undefined || c[3] > 0)) { pila.push(c); if (c[3] === undefined || c[3] === 1) break; } } let col = pila.length && (pila[pila.length - 1][3] === undefined || pila[pila.length - 1][3] === 1) ? pila.pop().slice(0, 3) : rgba(getComputedStyle(document.body).backgroundColor).slice(0, 3); while (pila.length) { const c = pila.pop(); const a = c[3]; col = col.map((v, i) => v * (1 - a) + c[i] * a); } return col; };
  const vistos = new Set();
  for (const e of document.querySelectorAll('body *')) {
    if (!visible(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(e); const c = rgba(s.color); if (!c) continue;
    const f = fondoDe(e); if (!f) continue; /* fondo con degradado: se revisa a ojo */ const l1 = lum(c.slice(0, 3)), l2 = lum(f); const razon = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
    const grande = parseFloat(s.fontSize) >= 18.5 || (parseFloat(s.fontSize) >= 14 && parseInt(s.fontWeight) >= 700);
    const clave = s.color + '|' + f.map(Math.round).join(',');
    if (razon < (grande ? 3 : 4.5) && !vistos.has(clave) && !e.disabled && !e.closest('[disabled]')) { vistos.add(clave); fallos.push('Contraste bajo (' + razon.toFixed(2) + '): ' + quien(e)); }
  }
  // La barra inferior no tapa el final
  const barra = document.querySelector('.inferior');
  if (barra && visible(barra)) {
    window.scrollTo(0, de.scrollHeight);
    const ult = [...document.querySelectorAll('#cuerpo .tarjeta, #cuerpo .btn, main.cuerpo .tarjeta, main.cuerpo .btn')].filter(visible).pop();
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
                ("tiendas-vacia", "location.hash='tiendas'", "var b=Q('#busca-tiendas');b.value='zzz';b.dispatchEvent(new Event('input',{bubbles:true}))"),
                ("inicio-7-dias", "location.hash='inicio'", "var s=Q('#periodo');s.value='7';s.dispatchEvent(new Event('change',{bubbles:true}))"),
                ("crear-paso2", "location.hash='crear'", "Q('[data-accion=paso-sig]').click()"),
                ("crear-paso2-errores", "location.hash='crear'", "Q('[data-accion=paso-sig]').click();Q('[data-accion=paso-sig]').click()"),
                ("crear-paso3-digital", "location.hash='crear'", "Q('[data-accion=paso-sig]').click();Q('#n-nombre').value='Papelería Azahar · Láminas, agendas y plantillas para imprimir en casa';Q('[data-accion=tipo][data-valor=digital]').click();Q('[data-accion=paso-sig]').click()"),
                ("crear-paso4-creando", "location.hash='crear'", "Q('[data-accion=paso-sig]').click();Q('#n-nombre').value='Bici Sur';Q('[data-accion=tipo][data-valor=fisico]').click();Q('[data-accion=paso-sig]').click();Q('[data-accion=paso-sig]').click()", 2600),
                ("crear-paso4-fin", "location.hash='crear'", "Q('[data-accion=paso-sig]').click();Q('#n-nombre').value='Bici Sur';Q('[data-accion=tipo][data-valor=fisico]').click();Q('[data-accion=paso-sig]').click();Q('[data-accion=paso-sig]').click()", 4800),
                ("productos-digitales", "location.hash='productos'", "Q('[data-accion=f-prod][data-valor=digital]').click()"),
                ("analisis-ventas", "location.hash='analisis'", "Q('[data-accion=tab-an][data-valor=ventas]').click()"),
                ("analisis-clientes", "location.hash='analisis'", "Q('[data-accion=tab-an][data-valor=clientes]').click()"),
                ("plantillas-importar", "location.hash='plantillas'", "Q('[data-accion=vista-pl][data-valor=importar]').click()"),
                ("plantillas-importar-url", "location.hash='plantillas'", "Q('[data-accion=vista-pl][data-valor=importar]').click();Q('[data-accion=imp-pl][data-valor=url]').click();Q('#f-url button').click()"),
                ("plantillas-importar-otro", "location.hash='plantillas'", "Q('[data-accion=vista-pl][data-valor=importar]').click();Q('[data-accion=imp-pl][data-valor=otro]').click()"),
                ("plantillas-vacia", "location.hash='plantillas'", "var b=Q('#busca-pl');b.value='zzz';b.dispatchEvent(new Event('input',{bubbles:true}))"),
                ("hoja-tienda-nombre-largo", "location.hash='tiendas'", "Q('[data-accion=ver-tienda][data-valor=cursos]').click()"),
                ("hoja-nuevo-producto-digital", "location.hash='productos'", "Q('#b-crear').click();Q('.opcion[data-accion=nuevo-producto]').click();Q('[data-accion=tipo-prod][data-valor=digital]').click();Q('#f-prod button[type=submit]').click()"),
                ("hoja-pedido", "location.hash='pedidos'", "Q('[data-accion=ver-pedido]').click()"),
                ("hoja-plantilla", "location.hash='plantillas'", "Q('[data-accion=ver-pl]').click()"),
                ("hoja-informe", "location.hash='plantillas'", "Q('[data-accion=vista-pl][data-valor=importar]').click();Q('[data-accion=imp-pl][data-valor=otro]').click();Q('[data-accion=informe-ejemplo]').click()"),
                ("hoja-ideas", "location.hash='inicio'", "Q('[data-accion=ver-ideas]').click()"),
                ("hoja-campana", "location.hash='marketing'", "Q('[data-accion=nueva-campana]').click();Q('#f-camp button[type=submit]').click()"),
                ("hoja-avisos", "location.hash='inicio'", "Q('[data-accion=avisos]').click()"),
                ("hoja-mas", "location.hash='inicio'", "Q('#b-menu').click()"),
                ("hoja-config-ia", "location.hash='configuracion'", "Q('[data-accion=cfg-ia]').click()"),
                ("config-en-pausa", "location.hash='configuracion'", "Q('[data-accion=cfg-ia]').click();Q('[data-accion=parar]').click();Q('[data-accion=confirmar-parar]').click()"),
                ("editor-movil", "location.hash='editor'", "Q('[data-accion=vista-ed][data-valor=\"1\"]').click()"),
                ("hoja-asistente-inicio", "location.hash='inicio'", "Q(innerWidth<1000?'#asis-btn':'#asis-lat').click()"),
                ("hoja-asistente-propuesta", "location.hash='productos'", "Q(innerWidth<1000?'#asis-btn':'#asis-lat').click();Q('[data-accion=as-idea][data-valor=\"2\"]').click()"),
                ("hoja-asistente-aprobada", "location.hash='pedidos'", "Q(innerWidth<1000?'#asis-btn':'#asis-lat').click();Q('[data-accion=as-idea][data-valor=\"0\"]').click();Q('[data-accion=as-si]').click()"),
                ("hoja-asistente-respuesta", "location.hash='analisis'", "Q(innerWidth<1000?'#asis-btn':'#asis-lat').click();Q('[data-accion=as-idea][data-valor=\"0\"]').click();Q('#asis-txt').value='Sube todos los precios un diez por ciento y avisa a los clientes por correo electrónico';Q('#f-asis button').click()"),
                ("hoja-asistente-editor", "location.hash='editor'", "Q(innerWidth<1000?'#asis-btn':'#asis-lat').click();Q('[data-accion=as-idea][data-valor=\"0\"]').click();Q('[data-accion=as-no]').click()"),
            ]
            # El asistente, abierto en cada pantalla: en ordenador el contenido se aparta y debe seguir cabiendo.
            pasos += [(f"hoja-asistente-en-{n}", f"location.hash='{n}'", "Q(innerWidth<1000?'#asis-btn':'#asis-lat').click()") for n in PANTALLAS if n != "vista"]
            for paso in pasos:
                nombre, ir, despues = paso[0], paso[1], paso[2]
                espera = paso[3] if len(paso) > 3 else 220
                await pag.goto(ARCHIVO); await pag.evaluate("try{localStorage.clear()}catch(e){}"); await pag.goto(ARCHIVO)
                await pag.wait_for_timeout(350)
                await pag.evaluate(ir); await pag.wait_for_timeout(120)
                if despues:
                    await pag.evaluate("window.Q=function(s){return document.querySelector(s)};" + despues); await pag.wait_for_timeout(espera)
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
