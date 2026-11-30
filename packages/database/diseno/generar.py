#!/usr/bin/env python3
"""ZOCO · Genera el diseño de la base de datos de las fases 1 a 3 a partir de «definicion.py».

Uso (desde packages/database):  python3 diseno/generar.py
Escribe diseno/fases-1-3.prisma, diseno/fases-1-3.reglas.sql y docs/BASE_DE_DATOS_FASES_1_3.md.
"""
import pathlib, re, sys

AQUI = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
from definicion import ENUMS, TABLAS, EXISTENTES, COLUMNAS_NUEVAS, PERMISOS  # noqa: E402

RAIZ = AQUI.parent.parent.parent
ACTUAL = (AQUI.parent / "prisma" / "schema.prisma").read_text(encoding="utf-8")

camel = lambda s: re.sub(r"_([a-z0-9])", lambda m: m.group(1).upper(), s)
pascal = lambda s: camel(s)[0].upper() + camel(s)[1:]
POR_TABLA = {t["tabla"]: t for t in TABLAS}
MODELO = {**{k: v[0] for k, v in EXISTENTES.items()}, **{t["tabla"]: t["modelo"] for t in TABLAS}}
AMBITO = {**{k: v[1] for k, v in EXISTENTES.items()}, **{t["tabla"]: t["ambito"] for t in TABLAS}}
CON_ORG = ("tienda", "tienda?", "org")

TIPOS = {
    "texto": "String", "entero": "Int", "grande": "BigInt", "si_no": "Boolean", "dinero": "Decimal @db.Decimal(14, 2)",
    "tasa": "Decimal @db.Decimal(7, 4)", "numero": "Decimal @db.Decimal(18, 4)", "fecha_hora": "DateTime @db.Timestamptz(6)",
    "fecha": "DateTime @db.Date", "json": "Json", "moneda": "String @db.Char(3)", "pais": "String @db.Char(2)",
    "correo": "String @db.Citext", "codigo": "String @db.Citext", "textos": "String[]", "ip": "String @db.Inet", "uuid": "String @db.Uuid",
}
TIPOS_LEER = {
    "texto": "texto", "entero": "número entero", "grande": "número entero largo", "si_no": "sí o no", "dinero": "dinero",
    "tasa": "porcentaje", "numero": "número decimal", "fecha_hora": "fecha y hora", "fecha": "fecha", "json": "datos con forma libre",
    "moneda": "moneda", "pais": "país", "correo": "correo", "codigo": "código", "textos": "lista de textos", "ip": "dirección IP", "uuid": "identificador",
}


def campo(col):
    """Una columna en la forma que entiende Prisma."""
    base = TIPOS.get(col["tipo"], col["tipo"])
    tipo, _, extra = base.partition(" ")
    if col["nulo"]:
        tipo += "?"
    partes = [camel(col["nombre"]), tipo]
    d = col["defecto"]
    if d is None and col["tipo"] == "textos":
        partes.append("@default([])")
    elif d is not None:
        if d == "now":
            partes.append("@default(now())")
        elif isinstance(d, bool):
            partes.append(f"@default({'true' if d else 'false'})")
        elif isinstance(d, (int, float)):
            partes.append(f"@default({d})")
        elif col["tipo"] in ENUMS or col["tipo"] == "ActorType":
            partes.append(f"@default({d})")
        else:
            partes.append(f'@default("{d}")')
    if camel(col["nombre"]) != col["nombre"]:
        partes.append(f'@map("{col["nombre"]}")')
    if extra:
        partes.append(extra)
    return "  " + " ".join(partes)


def clave_compartida(hijo, padre):
    """Qué columna acompaña a una referencia para que no pueda salir de su tienda ni de su organización."""
    ah, ap = AMBITO[hijo], AMBITO[padre]
    if ap not in CON_ORG or ah not in CON_ORG:
        return None
    if padre == "stores":
        return "organization_id"
    return "store_id" if ah == "tienda" and ap == "tienda" else "organization_id"


# Referencias de las tablas del principio que no tenían índice: se lo añade el diseño.
INDICES_NUEVOS = {
    "RolePermission": ["  @@index([permissionId])"],
    "Membership": ["  @@index([roleId])", "  @@index([storeId])"],
    "AuditLog": ["  @@index([actorUserId])"],
}
CABECERA_REAL = "// ZOCO · Esquema de datos."
CABECERA_VIEJA = "// ZOCO · Esquema de datos (fase 0: organizaciones, usuarios, permisos, tiendas y auditoría)."
CABECERA_DISENO = ("// ZOCO · DISEÑO de la base de datos de las fases que faltan. Archivo generado: no se edita a mano.\n"
                   "// Se cambia diseno/definicion.py y se vuelve a generar con «python3 diseno/generar.py».")
PROPIA = '"organization_id" = app_organization_id()'


def bloque(texto, modelo):
    """El trozo del esquema que define un modelo."""
    ini = texto.index(f"model {modelo} {{")
    return ini, texto.index("\n}", ini)


def ya_esta(tabla):
    """Si una tabla ya está en el esquema real (se construyó en una fase anterior)."""
    return f"model {MODELO[tabla]} {{" in ACTUAL


cuentas = {}
for t in TABLAS:
    for ref in t["refs"]:
        cuentas[(t["tabla"], ref["tabla"])] = cuentas.get((t["tabla"], ref["tabla"]), 0) + 1


def construir(nuevas, cabecera):
    """Devuelve el esquema con las tablas «nuevas» añadidas al real, y las reglas de esas tablas."""
    vueltas, unicos_extra = {}, {}
    dentro = {t["tabla"] for t in nuevas}

    def relacion(t, ref):
        hijo, padre = t["tabla"], ref["tabla"]
        if not (ya_esta(padre) or padre in dentro):
            raise SystemExit(f"{hijo}.{ref['nombre']}_id apunta a «{padre}», que es de una fase posterior")
        col = ref["nombre"] + "_id"
        clave = clave_compartida(hijo, padre)
        nombre = f'{t["modelo"]}_{camel(ref["nombre"])}'
        borrar = ref["borrar"] or "Restrict"
        campos, destino = [camel(col)], ["id"]
        if clave:
            campos.append(camel(clave)); destino.append(camel(clave))
            unicos_extra.setdefault(padre, set()).add(clave)
            if borrar == "SetNull":
                raise SystemExit(f"{hijo}.{col}: una referencia con clave compartida no puede vaciarse al borrar")
        inverso = camel(hijo) if cuentas[(hijo, padre)] == 1 and hijo != padre else camel(hijo) + "As" + pascal(ref["nombre"])
        vueltas.setdefault(padre, []).append(f'  {inverso} {t["modelo"]}[] @relation("{nombre}")')
        escalar = f'  {camel(col)} String{"?" if ref["nulo"] else ""} @map("{col}") @db.Uuid'
        rel = (f'  {camel(ref["nombre"])} {MODELO[padre]}{"?" if ref["nulo"] else ""} @relation("{nombre}", '
               f'fields: [{", ".join(campos)}], references: [{", ".join(destino)}], onDelete: {borrar})')
        return escalar, rel

    cuerpos = {}
    for t in nuevas:
        a, tabla, m = t["ambito"], t["tabla"], t["modelo"]
        L = [f'// Fase {t["fase"]} · {t["que"]}.', f"model {m} {{", '  id String @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid']
        rels, idx = [], []
        if a in CON_ORG or a in ("sistema", "seguridad"):
            opc = "?" if a in ("sistema", "seguridad") else ""
            L.append(f'  organizationId String{opc} @map("organization_id") @db.Uuid')
            rels.append(f'  organization Organization{opc} @relation(fields: [organizationId], references: [id], onDelete: {"Cascade" if a == "sistema" else "Restrict"})')
            vueltas.setdefault("organizations", []).append(f"  {camel(tabla)} {m}[]")
            if not any(u and u[0] == "organization_id" for u in t["unicos"] + t["indices"]):
                idx.append("  @@index([organizationId])")
        if a in ("tienda", "tienda?"):
            opc = "?" if a == "tienda?" else ""
            L.append(f'  storeId String{opc} @map("store_id") @db.Uuid')
            rels.append(f'  store Store{opc} @relation(fields: [storeId, organizationId], references: [id, organizationId], onDelete: Restrict)')
            vueltas.setdefault("stores", []).append(f"  {camel(tabla)} {m}[]")
            if not any(u and u[0] == "store_id" for u in t["unicos"] + t["indices"]):
                idx.append("  @@index([storeId])")
        for ref in t["refs"]:
            escalar, rel = relacion(t, ref)
            L.append(escalar); rels.append(rel)
            col = ref["nombre"] + "_id"
            if not any(u and u[0] == col for u in t["unicos"] + t["indices"]):
                idx.append(f"  @@index([{camel(col)}])")
        L += [campo(col) for col in t["campos"]]
        L.append('  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)')
        if not t["sin_actualizar"]:
            L.append('  updatedAt DateTime @default(now()) @map("updated_at") @db.Timestamptz(6)')
        if t["borrado"] == "marcar":
            L.append('  deletedAt DateTime? @map("deleted_at") @db.Timestamptz(6)')
        cuerpos[tabla] = (L, rels, idx)

    salida = []
    for t in nuevas:
        tabla = t["tabla"]
        L, rels, idx = cuerpos[tabla]
        L = L + [""] + rels + vueltas.get(tabla, []) + [""]
        L += [f'  @@unique([{", ".join(camel(x) for x in u)}])' for u in t["unicos"]]
        L += [f'  @@unique([id, {camel(k)}])' for k in sorted(unicos_extra.get(tabla, []))]
        L += [f'  @@index([{", ".join(camel(x) for x in i)}])' for i in t["indices"]] + idx
        L += [f'  @@map("{tabla}")', "}"]
        salida.append("\n".join(L))

    # Tablas que ya están en el esquema real: se les añade lo que les falte.
    base = ACTUAL
    vieja = "store        Store?       @relation(fields: [storeId], references: [id], onDelete: Cascade)"
    base = base.replace(vieja, vieja.replace("fields: [storeId], references: [id]", "fields: [storeId, organizationId], references: [id, organizationId]"))
    for c_vieja in (CABECERA_VIEJA, CABECERA_REAL, CABECERA_DISENO.split("\n")[0]):
        base = base.replace(c_vieja, cabecera.split("\n")[0], 1) if c_vieja in base and cabecera.split("\n")[0] not in base else base
    if "\n" in cabecera and cabecera.split("\n")[1] not in base:
        base = base.replace(cabecera.split("\n")[0], cabecera, 1)
    for tabla, modelo in MODELO.items():
        if not ya_esta(tabla):
            continue
        ini, fin = bloque(base, modelo)
        cuerpo = base[ini:fin]
        nuevas_lineas = [campo(col) for col in COLUMNAS_NUEVAS.get(modelo, []) if f"\n  {camel(col['nombre'])} " not in cuerpo]
        if modelo == "Store" and "duplicatedFrom " not in cuerpo:
            nuevas_lineas += ['  duplicatedFrom Store? @relation("Store_duplicatedFrom", fields: [duplicatedFromStoreId, organizationId], references: [id, organizationId], onDelete: Restrict)',
                              '  duplicates Store[] @relation("Store_duplicatedFrom")']
        nuevas_lineas += vueltas.get(tabla, [])
        nuevas_lineas += [x for x in INDICES_NUEVOS.get(modelo, []) if x.strip() not in cuerpo]
        nuevas_lineas += [f'  @@unique([id, {camel(k)}])' for k in sorted(unicos_extra.get(tabla, [])) if f"@@unique([id, {camel(k)}])" not in cuerpo]
        if not nuevas_lineas:
            continue
        corte = cuerpo.find("\n  @@")
        corte = len(cuerpo) if corte < 0 else corte
        base = base[:ini] + cuerpo[:corte].rstrip() + "\n\n" + "\n".join(nuevas_lineas) + "\n" + cuerpo[corte:] + base[fin:]

    usados = set()
    for t in nuevas:
        usados |= {col["tipo"] for col in t["campos"] if col["tipo"] in ENUMS}
    enums = "\n\n".join(f"enum {n} {{\n" + "\n".join(f"  {v}" for v in vals) + f'\n\n  @@map("{tabla}")\n}}'
                        for n, (tabla, vals) in ENUMS.items() if n in usados and f"enum {n} {{" not in ACTUAL)
    esquema = base.rstrip() + "\n\n" + (enums + "\n\n" if enums else "") + "\n\n".join(salida) + "\n"

    S = []
    for t in nuevas:
        tabla, a = t["tabla"], t["ambito"]
        S.append(f'-- {tabla} · {t["que"]}')
        S.append(f'ALTER TABLE "{tabla}" ENABLE ROW LEVEL SECURITY;')
        S.append(f'ALTER TABLE "{tabla}" FORCE ROW LEVEL SECURITY;')
        permisos = ["SELECT", "INSERT"] + ([] if t["sin_actualizar"] and t["solo_anadir"] else ["UPDATE"]) + ([] if t["sin_borrar"] else ["DELETE"])
        if tabla == "notifications":
            S += [f'GRANT SELECT, INSERT, UPDATE, DELETE ON "{tabla}" TO zoco_app;',
                  f'CREATE POLICY {tabla}_ver ON "{tabla}" FOR SELECT TO zoco_app USING ({PROPIA} AND "user_id" = app_user_id());',
                  f'CREATE POLICY {tabla}_crear ON "{tabla}" FOR INSERT TO zoco_app WITH CHECK ({PROPIA});',
                  f'CREATE POLICY {tabla}_cambiar ON "{tabla}" FOR UPDATE TO zoco_app USING ({PROPIA} AND "user_id" = app_user_id()) WITH CHECK ({PROPIA} AND "user_id" = app_user_id());',
                  f'CREATE POLICY {tabla}_borrar ON "{tabla}" FOR DELETE TO zoco_app USING ({PROPIA} AND "user_id" = app_user_id());']
        elif a in CON_ORG:
            S.append(f'GRANT {", ".join(permisos)} ON "{tabla}" TO zoco_app;')
            if t["solo_anadir"]:
                S += [f'CREATE POLICY {tabla}_ver ON "{tabla}" FOR SELECT TO zoco_app USING ({PROPIA});',
                      f'CREATE POLICY {tabla}_anotar ON "{tabla}" FOR INSERT TO zoco_app WITH CHECK ({PROPIA});']
            else:
                S.append(f'CREATE POLICY {tabla}_propia ON "{tabla}" TO zoco_app USING ({PROPIA}) WITH CHECK ({PROPIA});')
        elif a == "sistema":
            S += [f'GRANT SELECT, INSERT, UPDATE, DELETE ON "{tabla}" TO zoco_app;',
                  f'CREATE POLICY {tabla}_ver ON "{tabla}" FOR SELECT TO zoco_app USING ("organization_id" IS NULL OR {PROPIA});',
                  f'CREATE POLICY {tabla}_crear ON "{tabla}" FOR INSERT TO zoco_app WITH CHECK ({PROPIA});',
                  f'CREATE POLICY {tabla}_cambiar ON "{tabla}" FOR UPDATE TO zoco_app USING ({PROPIA}) WITH CHECK ({PROPIA});',
                  f'CREATE POLICY {tabla}_borrar ON "{tabla}" FOR DELETE TO zoco_app USING ({PROPIA});']
        elif a == "seguridad":
            S += [f'GRANT SELECT, INSERT ON "{tabla}" TO zoco_app;',
                  f'CREATE POLICY {tabla}_ver ON "{tabla}" FOR SELECT TO zoco_app USING ({PROPIA});',
                  f'CREATE POLICY {tabla}_anotar ON "{tabla}" FOR INSERT TO zoco_app WITH CHECK ("organization_id" IS NULL OR {PROPIA});']
        elif a == "persona":
            S += [f'GRANT SELECT, INSERT, UPDATE, DELETE ON "{tabla}" TO zoco_app;',
                  f'CREATE POLICY {tabla}_propia ON "{tabla}" TO zoco_app USING ("user_id" = app_user_id()) WITH CHECK ("user_id" = app_user_id());']
        elif a == "reservada":
            S.append("-- La aplicación no tiene ningún permiso sobre esta tabla: solo se usa a través de las funciones de acceso.")
        S += t["sql"] + [""]
    if "sessions" in dentro:
        S.append((AQUI / "acceso.sql").read_text(encoding="utf-8").rstrip())
    S += ["", "-- Permisos y su reparto entre los roles de partida."]
    S.append('INSERT INTO "permissions" ("key", "description") VALUES\n' +
             ",\n".join(f"  ('{k}', '{d}')" for k, (d, _) in PERMISOS.items()) + '\nON CONFLICT ("key") DO NOTHING;')
    lector = ", ".join(f"'{k}'" for k, (_, lee) in PERMISOS.items() if lee)
    S.append(f"""INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r CROSS JOIN "permissions" p
WHERE r."organization_id" IS NULL AND (
     r."key" = 'propietario'
  OR (r."key" = 'administrador' AND p."key" <> 'organizacion.administrar')
  OR (r."key" = 'lector'        AND p."key" IN ({lector}))
)
ON CONFLICT DO NOTHING;""")
    return esquema, "\n".join(S) + "\n"


PENDIENTES = [t for t in TABLAS if not ya_esta(t["tabla"])]

# «python3 diseno/generar.py --pasar-fase 1»: prepara el paso de una fase al esquema real.
# Escribe el esquema nuevo y sus reglas en diseno/paso/, para montar con ellos la migración.
if "--pasar-fase" in sys.argv:
    fase = int(sys.argv[sys.argv.index("--pasar-fase") + 1])
    esquema, reglas = construir([t for t in PENDIENTES if t["fase"] <= fase], CABECERA_REAL)
    (AQUI / "paso").mkdir(exist_ok=True)
    (AQUI / "paso" / "schema.prisma").write_text(esquema, encoding="utf-8")
    (AQUI / "paso" / "reglas.sql").write_text(reglas, encoding="utf-8")
    print(f"Paso de la fase {fase} preparado en diseno/paso/: {sum(1 for t in PENDIENTES if t['fase'] <= fase)} tablas.")
    sys.exit(0)

esquema, reglas = construir(PENDIENTES, CABECERA_DISENO)
(AQUI / "fases-1-3.prisma").write_text(esquema, encoding="utf-8")
(AQUI / "fases-1-3.reglas.sql").write_text(
    "-- ZOCO · DISEÑO de las fases que faltan: permisos, separación entre organizaciones y comprobaciones.\n"
    "-- Archivo generado a partir de diseno/definicion.py: no se edita a mano.\n"
    "-- Se aplica después de crear las tablas. Al construir cada fase, su bloque pasa a una migración.\n\n" + reglas, encoding="utf-8")

# ───────────────────────── Documento para leer ─────────────────────────
DE_QUIEN = {"tienda": "De una tienda", "tienda?": "De la organización o de una tienda", "org": "De la organización",
            "persona": "De cada persona", "reservada": "Reservada: solo por funciones de acceso",
            "sistema": "De sistema y de cada organización", "seguridad": "De la organización, o de nadie"}
BORRADO = {"marcar": "Se marca como borrado", "cascada": "Se borra con su página", "nunca": "No se borra", "directo": "Se borra"}
FASES = {1: "Fase 1 · Comercio básico", 2: "Fase 2 · Tienda pública", 3: "Fase 3 · Centro de mando"}
D = ["# Base de datos · Diseño de las fases 1 a 3", "",
     "Documento generado a partir de `packages/database/diseno/definicion.py`. Para cambiar el diseño se cambia ese archivo y se vuelve a generar.", "",
     f"**{len(TABLAS)} tablas nuevas** ({', '.join(str(sum(1 for t in TABLAS if t['fase'] == f)) + ' en la fase ' + str(f) for f in (1, 2, 3))}), "
     f"**{len(ENUMS)} listas cerradas** y **{len(PERMISOS) - 4} permisos nuevos**. Las 10 tablas que ya existen se mantienen; a tres se les añaden columnas.", "",
     f"**Construidas:** {len(TABLAS) - len(PENDIENTES)} de {len(TABLAS)} (las de la fase 1 están en la base de datos real desde la migración 3). El resto sigue como diseño.", "",
     "Las normas comunes (identificadores, fechas, dinero, separación) y cómo se ha comprobado están en `BASE_DE_DATOS.md`.", ""]
for f in (1, 2, 3):
    D += [f"## {FASES[f]}", "", "| Tabla | Para qué sirve | De quién es | Borrado | Cambios | Estado |", "| --- | --- | --- | --- | --- | --- |"]
    for t in [x for x in TABLAS if x["fase"] == f]:
        cambios = "Solo se añade" if t["solo_anadir"] else ("Sí, pero no se borra" if t["sin_borrar"] and t["borrado"] != "directo" else "Sí")
        D.append(f'| `{t["tabla"]}` | {t["que"]} | {DE_QUIEN[t["ambito"]]} | {BORRADO[t["borrado"]]} | {cambios} | {"En la base de datos" if ya_esta(t["tabla"]) else "Diseñada"} |')
    D.append("")
D += ["## Columnas que se añaden a tablas que ya existen", "", "| Tabla | Columnas nuevas |", "| --- | --- |"]
for modelo, cols in COLUMNAS_NUEVAS.items():
    tabla = next(k for k, v in EXISTENTES.items() if v[0] == modelo)
    D.append(f'| `{tabla}` | {", ".join("`" + col["nombre"] + "`" for col in cols)} |')
D += ["", "## Permisos", "", "| Permiso | Qué permite | Solo lectura |", "| --- | --- | --- |"]
D += [f"| `{k}` | {d} | {'Sí' if lee else 'No'} |" for k, (d, lee) in PERMISOS.items()]
D += ["", "El propietario los tiene todos. El administrador, todos menos `organizacion.administrar`.", "",
      "## Detalle de cada tabla", "",
      "Todas llevan `id` y `created_at`; las que se pueden cambiar, `updated_at`; las que se marcan como borradas, `deleted_at`. "
      "Las de una tienda llevan `organization_id` y `store_id`. Un asterisco indica que el dato es obligatorio.", ""]
for t in TABLAS:
    cols = [f'`{col["nombre"]}`{"" if col["nulo"] else "*"} ({TIPOS_LEER.get(col["tipo"], "lista cerrada")})' for col in t["campos"]]
    refs = [f'`{ref["nombre"]}_id`{"" if ref["nulo"] else "*"} → `{ref["tabla"]}`' for ref in t["refs"]]
    D += [f'### `{t["tabla"]}`', "", t["que"] + ".", ""]
    if cols: D.append("- **Datos:** " + ", ".join(cols))
    if refs: D.append("- **Apunta a:** " + ", ".join(refs))
    if t["unicos"]: D.append("- **No se puede repetir:** " + "; ".join(" + ".join(f"`{x}`" for x in u) for u in t["unicos"]))
    if t["sql"]: D.append(f'- **Comprobaciones propias:** {len(t["sql"])}')
    D.append("")
(RAIZ / "docs" / "BASE_DE_DATOS_FASES_1_3.md").write_text("\n".join(D), encoding="utf-8")
print(f"Diseño generado: {len(TABLAS)} tablas, de las que {len(TABLAS) - len(PENDIENTES)} ya están en la base de datos y {len(PENDIENTES)} quedan por construir.")
