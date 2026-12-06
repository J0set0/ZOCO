#!/usr/bin/env python3
"""ZOCO · Genera el diseño de la API de las fases 1 a 3 a partir de «definicion.py».

Uso (desde apps/api):  python3 diseno/generar.py
Escribe diseno/openapi-fases-1-3.json y docs/API.md.
"""
import json, pathlib, re, sys

AQUI = pathlib.Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent.parent
sys.path.insert(0, str(AQUI))
from definicion import RUTAS, SUCESOS, ERRORES, LIMITES  # noqa: E402

# Los permisos salen del diseño de la base de datos: la API no puede pedir uno que no exista.
import importlib.util
esp = importlib.util.spec_from_file_location("datos", RAIZ / "packages" / "database" / "diseno" / "definicion.py")
datos = importlib.util.module_from_spec(esp); esp.loader.exec_module(datos)
PERMISOS = datos.PERMISOS
ESPECIALES = {"publico": "Cualquiera", "sesion": "Quien haya entrado", "cliente": "El cliente, en su cuenta", "firma": "El proveedor de pagos, con su firma"}

for r in RUTAS:
    if r["quien"] not in PERMISOS and r["quien"] not in ESPECIALES:
        raise SystemExit(f'{r["metodo"]} {r["camino"]}: el permiso «{r["quien"]}» no existe')
vistos = set()
for r in RUTAS:
    forma = (r["metodo"], re.sub(r"\{[^}]+\}", "{}", r["camino"]))
    if forma in vistos:
        raise SystemExit(f'Dirección repetida: {r["metodo"]} {r["camino"]}')
    vistos.add(forma)

PROBLEMA = {"$ref": "#/components/responses/Problema"}
def operacion(r):
    params = [{"name": p, "in": "path", "required": True, "schema": {"type": "string"}} for p in re.findall(r"\{([^}]+)\}", r["camino"])]
    if "idem" in r["marcas"]:
        params.append({"$ref": "#/components/parameters/ClaveDeIdempotencia"})
    if "lista" in r["marcas"]:
        params += [{"$ref": "#/components/parameters/Limite"}, {"$ref": "#/components/parameters/Cursor"}]
    identificador = r["metodo"].lower() + "".join(x.capitalize() for x in re.findall(r"[A-Za-z0-9]+", r["camino"]))
    crea = r["metodo"] == "POST" and not re.search(r"/(login|logout|verify|accept|archive|restore|activate|read|read-all|acknowledge|resolve|cancel|send|complete|disable|enable|forgot|reset|change|switch-organization|revoke-others|primary|unpublish|events|consents|coupon|gift-card)$", r["camino"])
    exito = "204" if r["metodo"] == "DELETE" else ("201" if crea else "200")
    respuestas = {exito: {"description": "Hecho" if exito != "201" else "Creado"}}
    if exito != "204":
        respuestas[exito]["content"] = {"application/json": {"schema": {"$ref": "#/components/schemas/Pagina" if "lista" in r["marcas"] else "#/components/schemas/Ficha"}}}
    for codigo in (["400", "422"] if r["metodo"] in ("POST", "PUT", "PATCH") else []) + ([] if r["quien"] == "publico" else ["401", "403"]) + (["404"] if params else []) + (["409"] if "idem" in r["marcas"] else []) + ["429", "500"]:
        respuestas[codigo] = PROBLEMA
    op = {"operationId": identificador, "summary": r["que"], "tags": [r["grupo"]], "x-zoco-permiso": r["quien"], "x-zoco-fase": r["fase"],
          "parameters": params, "responses": dict(sorted(respuestas.items()))}
    if r["metodo"] in ("POST", "PUT", "PATCH"):
        op["requestBody"] = {"required": False, "content": {"application/json": {"schema": {"$ref": "#/components/schemas/Ficha"}}}}
    op["security"] = {"publico": [], "firma": [{"firmaDelProveedor": []}], "cliente": [{"sesionDeCliente": []}]}.get(r["quien"], [{"sesion": []}, {"claveDeApi": []}])
    if not params: del op["parameters"]
    return op

caminos = {}
for r in RUTAS:
    caminos.setdefault(r["camino"], {})[r["metodo"].lower()] = operacion(r)
grupos = list(dict.fromkeys(r["grupo"] for r in RUTAS))
doc = {
    "openapi": "3.1.0",
    "info": {"title": "ZOCO · API (diseño de las fases 1 a 3)", "version": "1.0.0-diseno",
             "description": "Contrato diseñado antes de construir. Los datos de cada petición y respuesta se detallan al construir cada módulo; hasta entonces figuran como «Ficha»."},
    "servers": [{"url": "/api/v1"}],
    "tags": [{"name": g} for g in grupos],
    "paths": caminos,
    "components": {
        "securitySchemes": {
            "sesion": {"type": "apiKey", "in": "cookie", "name": "zoco_sesion", "description": "Sesión del panel. En las peticiones que cambian algo hace falta además la cabecera X-ZOCO-CSRF."},
            "claveDeApi": {"type": "http", "scheme": "bearer", "description": "Clave de la API de la organización."},
            "sesionDeCliente": {"type": "apiKey", "in": "cookie", "name": "zoco_cliente", "description": "Sesión de un cliente en la tienda pública."},
            "firmaDelProveedor": {"type": "apiKey", "in": "header", "name": "X-Signature", "description": "Firma del proveedor de pagos. El nombre exacto de la cabecera depende de cada proveedor."},
        },
        "parameters": {
            "ClaveDeIdempotencia": {"name": "Idempotency-Key", "in": "header", "required": True, "schema": {"type": "string", "minLength": 16, "maxLength": 128},
                                    "description": "Texto único por operación. Repetir la petición con la misma clave devuelve la misma respuesta sin hacerla dos veces."},
            "Limite": {"name": "limit", "in": "query", "schema": {"type": "integer", "minimum": 1, "maximum": 100, "default": 50}},
            "Cursor": {"name": "cursor", "in": "query", "schema": {"type": "string"}, "description": "El valor «nextCursor» de la página anterior."},
        },
        "schemas": {
            "Ficha": {"type": "object", "description": "Datos de la petición o de la respuesta. Se detallan al construir el módulo."},
            "Pagina": {"type": "object", "required": ["data"], "properties": {"data": {"type": "array", "items": {"$ref": "#/components/schemas/Ficha"}},
                                                                             "nextCursor": {"type": ["string", "null"]}}},
            "Problema": {"type": "object", "required": ["status", "code", "title"], "properties": {
                "type": {"type": "string"}, "status": {"type": "integer"}, "code": {"type": "string", "enum": sorted({c for _, c, _ in ERRORES})},
                "title": {"type": "string", "description": "Qué ha pasado, en español"}, "detail": {"type": "string", "description": "Qué se puede hacer"},
                "errors": {"type": "array", "items": {"type": "object", "properties": {"field": {"type": "string"}, "message": {"type": "string"}}}},
                "requestId": {"type": "string"}}},
        },
        "responses": {"Problema": {"description": "Error, siempre con la misma forma", "content": {"application/problem+json": {"schema": {"$ref": "#/components/schemas/Problema"}}}}},
    },
    "x-zoco-sucesos": [{"nombre": n, "fase": f, "cuando": c} for n, f, c in SUCESOS],
}
(AQUI / "openapi-fases-1-3.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

# ───────────────────────── Documento para leer ─────────────────────────
total = len(RUTAS)
por_fase = {f: sum(1 for r in RUTAS if r["fase"] == f) for f in (0, 1, 2, 3)}
M = ["# API · Diseño de las fases 1 a 3", "",
     "Documento generado a partir de `apps/api/diseno/definicion.py`. El contrato completo, en formato OpenAPI 3.1, está en `apps/api/diseno/openapi-fases-1-3.json`.", "",
     f"**{total} direcciones**: {por_fase[0]} ya construida, {por_fase[1]} de la fase 1, {por_fase[2]} de la fase 2 y {por_fase[3]} de la fase 3. "
     "Todas empiezan por `/api/v1`. Lo que aquí figura es el contrato; los datos exactos de cada petición se detallan al construir cada módulo.", "",
     "## Normas comunes", "",
     "- **Versión:** va en la dirección (`/api/v1`). Un cambio que rompa algo sale como `/api/v2`; la anterior sigue funcionando un tiempo anunciado.",
     "- **Quién llama:** el panel entra con una sesión guardada en una cookie protegida, y en todo lo que cambia datos envía además una cabecera contra peticiones falsas. Otros programas usan una clave de la API. La tienda pública no necesita entrar, salvo la cuenta del cliente.",
     "- **Organización y tienda:** la organización sale de la sesión o de la clave, nunca de lo que envía quien llama. La tienda va en la dirección (`/stores/{storeId}/…`).",
     "- **Permisos:** se comprueban siempre en el servidor. Además, la base de datos impide ver datos de otra organización aunque la API se equivocara.",
     "- **No repetir operaciones:** lo que mueve dinero o crea pedidos exige la cabecera `Idempotency-Key`. Repetir la petición con la misma clave devuelve la misma respuesta sin hacerla dos veces.",
     "- **Listas por páginas:** `?limit=50&cursor=…`. La respuesta trae `data` y `nextCursor`. Se filtra con parámetros (`status`, `q`, `created_from`…) y se ordena con `sort` (`-created_at`).",
     "- **Fechas e importes:** fechas en formato ISO 8601 y en UTC. Los importes viajan como texto decimal (`\"49.90\"`) con su moneda, nunca como número con coma flotante.",
     "- **Nombres de los datos:** en inglés y sin guiones (`createdAt`, `storeId`), como en la base de datos. Los textos que lee una persona (títulos y explicaciones de los errores) van en español.",
     "- **Idioma de la tienda pública:** lo que empieza por `/storefront/{storeId}` contesta en el idioma que diga la cabecera `X-ZOCO-Idioma` (`en`, `fr`…), si la tienda lo tiene; si no, en su idioma principal. Salen traducidos los textos de la tienda (solo lo revisado), los avisos de error y los correos que se manden; la respuesta de la tienda dice en qué idioma va (`language`) y trae los textos fijos traducidos (`ui`). El resto de la API contesta siempre en español.",
     "- **Errores:** todos con la misma forma (`application/problem+json`): código, título en español, qué se puede hacer, los campos que fallan y un identificador para localizarlo.",
     "- **Avisos del proveedor de pagos:** se comprueba la firma, se apunta cada aviso y uno repetido no se atiende dos veces.", ""]
anterior = None
MARCA = {"idem": "No se repite", "lista": "Por páginas"}
for g in grupos:
    M += [f"## {g}", "", "| Método | Dirección | Qué hace | Quién puede | Fase | Notas |", "| --- | --- | --- | --- | --- | --- |"]
    for r in [x for x in RUTAS if x["grupo"] == g]:
        quien = ESPECIALES.get(r["quien"]) or f'`{r["quien"]}`'
        fase = "Hecha" if r["fase"] == 0 else str(r["fase"])
        M.append(f'| {r["metodo"]} | `{r["camino"]}` | {r["que"]} | {quien} | {fase} | {", ".join(MARCA[m] for m in sorted(r["marcas"]))} |')
    M.append("")
M += ["## Errores", "", "| Número | Código | Qué significa |", "| --- | --- | --- |"] + [f"| {n} | `{c}` | {q} |" for n, c, q in ERRORES] + [""]
M += ["## Límite de peticiones", "", "Por minuto. Son valores de partida, que se ajustarán con el uso real. Al superarlo se responde con el error 429 y cuándo volver a intentarlo.", "",
      "| Qué | Límite |", "| --- | --- |"] + [f"| {q} | {l} |" for q, l in LIMITES] + [""]
M += ["## Sucesos", "", "Lo que la plataforma anuncia por dentro cuando pasa algo, para que otras partes reaccionen (avisos, analítica, agentes de IA). Se apuntan en la misma operación que el cambio, así no se pierde ninguno.", "",
      "| Suceso | Cuándo | Fase |", "| --- | --- | --- |"] + [f"| `{n}` | {c} | {f} |" for n, f, c in SUCESOS] + [""]
(RAIZ / "docs" / "API.md").write_text("\n".join(M), encoding="utf-8")
print(f"API diseñada: {total} direcciones en {len(grupos)} grupos, {len(SUCESOS)} sucesos.")
