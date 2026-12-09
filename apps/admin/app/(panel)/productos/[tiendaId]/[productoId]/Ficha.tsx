"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { enArbol, ESTADOS_DE_PRODUCTO, rutaDe, type Caracteristica, type Categoria, type Precio, type Producto, type Variante } from "../../../../../componentes/catalogo";
import { aEuros, aFechaYHora } from "../../../../../componentes/formato";
import { Icono } from "../../../../../componentes/Icono";
import { Fotos } from "../../../../../componentes/Fotos";
import { HojaDeDescarga } from "../../../../../componentes/HojaDeDescarga";
import { avisar, Hoja } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe, type Problema } from "../../../../../componentes/pedir";
import { Alerta, Area, Campo, Casillas, Fila, Pildora, Seleccion, Tarjeta } from "../../../../../componentes/piezas";
import { aCampoDeImporte, aImporte, type Tienda } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

type ParteDePack = { variantId: string; quantity: number; title: string; sku: string | null };
type Abierta = { tipo: "pack"; lineas: ParteDePack[]; opciones: { variantId: string; title: string; sku: string | null }[] | null } | { tipo: "quitar-pack" } | { tipo: "variante"; antes?: Variante } | { tipo: "archivo"; de: Variante } | { tipo: "precio"; de: Variante; historial: Precio[] | null; moneda: string } | { tipo: "borrar-variante"; de: Variante } | { tipo: "duplicar" } | { tipo: "archivar" } | { tipo: "borrar" } | null;
const general = (p: Problema | null) => (p ? textoDe(p) : "");

export function Ficha({ tienda, producto: p, impuestos, categorias, caracteristicas, puedo }: { tienda: Tienda; producto: Producto; impuestos: { id: string; name: string }[]; categorias: Categoria[]; caracteristicas: Caracteristica[]; puedo: boolean }) {
  const router = useRouter();
  const datos = useAccion(), cats = useAccion(), accion = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [malos, setMalos] = useState<Record<string, string>>({});
  const [claveDeCopia, setClaveDeCopia] = useState("");
  const [elegida, setElegida] = useState(""), [cuantas, setCuantas] = useState("1");
  const cerrar = () => { setHoja(null); accion.limpiar(); setMalos({}); };
  const raiz = `/stores/${tienda.id}/products/${p.id}`, monedas = tienda.currencies ?? [tienda.defaultCurrency];
  const precioDe = (v: Variante, moneda = tienda.defaultCurrency) => v.prices.find((x) => x.currency === moneda);

  function guardarDatos(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const texto = (campo: string) => String(f.get(campo) ?? "").trim();
    const nuevo: Record<string, string | null> = { title: texto("title"), slug: texto("slug").toLowerCase(), description: texto("description") || null, vendor: texto("vendor") || null, ...(f.has("taxClassId") ? { taxClassId: texto("taxClassId") || null } : {}), ...(f.has("delivery") ? { delivery: texto("delivery") } : {}) };
    const cambios = Object.fromEntries(Object.entries(nuevo).filter(([k, v]) => v !== (p as unknown as Record<string, unknown>)[k]));
    if (Object.keys(cambios).length === 0) { avisar("No hay cambios que guardar"); return; }
    void datos.hacer(() => pedir("PATCH", raiz, cambios), "Producto guardado");
  }
  function guardarCategorias(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void cats.hacer(() => pedir("PUT", raiz + "/categories", { categoryIds: new FormData(e.currentTarget).getAll("categoryIds").map(String) }), "Categorías guardadas");
  }
  const estado = (status: "draft" | "active", aviso: string) => void accion.hacer(() => pedir("PATCH", raiz, { status }), aviso);

  function guardarVariante(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "variante") return;
    const f = new FormData(e.currentTarget), m: Record<string, string> = {};
    const texto = (campo: string) => String(f.get(campo) ?? "").trim();
    const peso = texto("weightGrams"), precio = texto("amount");
    if (peso && !/^\d{1,7}$/.test(peso)) m.weightGrams = "El peso va en gramos, sin decimales";
    if (precio && aImporte(precio) === null) m.amount = "Escribe un importe válido, por ejemplo 19,90";
    setMalos(m);
    if (Object.keys(m).length) return;
    const opciones = caracteristicas.map((c) => texto("opcion-" + c.id)).filter(Boolean);
    const cuerpo = { title: texto("title"), sku: texto("sku") || null, barcode: texto("barcode") || null, attributeValueIds: opciones, ...(p.delivery === "shipped" ? { weightGrams: peso ? Number(peso) : null } : {}) };
    if (hoja.antes) void accion.hacer(() => pedir("PATCH", `${raiz}/variants/${hoja.antes!.id}`, cuerpo), "Variante guardada", cerrar);
    else void accion.hacer(() => pedir("POST", raiz + "/variants", { ...cuerpo, ...(precio ? { price: { amount: aImporte(precio) } } : {}) }), "Variante añadida", cerrar);
  }
  async function abrirPrecio(v: Variante) {
    setHoja({ tipo: "precio", de: v, historial: null, moneda: tienda.defaultCurrency });
    const r = await pedir<{ history: Precio[] }>("GET", `${raiz}/variants/${v.id}/prices`);
    setHoja((h) => (h?.tipo === "precio" && h.de.id === v.id ? { ...h, historial: r.ok ? r.datos.history : [] } : h));
  }
  function guardarPrecio(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "precio") return;
    const f = new FormData(e.currentTarget), m: Record<string, string> = {};
    const texto = (campo: string) => String(f.get(campo) ?? "").trim();
    const precio = aImporte(texto("amount")), anterior = texto("compareAtAmount"), coste = texto("costAmount");
    if (precio === null) m.amount = "Escribe un importe válido, por ejemplo 19,90";
    if (anterior && aImporte(anterior) === null) m.compareAtAmount = "Escribe un importe válido o déjalo vacío";
    if (!m.amount && !m.compareAtAmount && anterior && Number(aImporte(anterior)) <= Number(precio)) m.compareAtAmount = "Tiene que ser mayor que el precio";
    if (coste && aImporte(coste) === null) m.costAmount = "Escribe un importe válido o déjalo vacío";
    setMalos(m);
    if (Object.keys(m).length) return;
    void accion.hacer(() => pedir("PUT", `${raiz}/variants/${hoja.de.id}/prices`, { currency: hoja.moneda, amount: precio, compareAtAmount: anterior ? aImporte(anterior) : null, costAmount: coste ? aImporte(coste) : null }), "Precio guardado", cerrar);
  }
  function duplicar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const titulo = String(new FormData(e.currentTarget).get("copia")).trim();
    void accion.hacer(() => pedir<Producto>("POST", raiz + "/duplicate", titulo ? { title: titulo } : {}, { "idempotency-key": claveDeCopia }), "Producto duplicado", (nuevo) => { setHoja(null); router.push(`/productos/${tienda.id}/${nuevo.id}`); });
  }
  // ───── El pack: lo que lleva ─────
  const puedeSerPack = p.delivery === "shipped" && p.variants.length === 1;
  async function abrirPack() {
    setElegida(""); setCuantas("1");
    setHoja({ tipo: "pack", lineas: (p.bundle?.items ?? []).map((x) => ({ variantId: x.variantId, quantity: x.quantity, title: x.title, sku: x.sku })), opciones: null });
    const r = await pedir<{ data: { variantId: string; title: string; sku: string | null }[] }>("GET", raiz + "/bundle/options");
    setHoja((h) => (h?.tipo === "pack" ? { ...h, opciones: r.ok ? r.datos.data : [] } : h));
  }
  function anadirAlPack() {
    if (hoja?.tipo !== "pack" || !hoja.opciones) return;
    const libres = hoja.opciones.filter((o) => !hoja.lineas.some((l) => l.variantId === o.variantId));
    const o = libres.find((x) => x.variantId === elegida) ?? libres[0];
    const n = Number(cuantas);
    if (!o) return;
    if (!/^\d{1,2}$/.test(cuantas.trim()) || n < 1) { setMalos({ cuantas: "Escribe cuántas lleva, de 1 a 99" }); return; }
    setMalos({}); accion.limpiar();
    setHoja({ ...hoja, lineas: [...hoja.lineas, { variantId: o.variantId, quantity: n, title: o.title, sku: o.sku }] });
    setElegida(""); setCuantas("1");
  }
  function guardarPack(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "pack") return;
    if (!hoja.lineas.length) { setMalos({ lineas: "Añade lo que lleva el pack" }); return; }
    void accion.hacer(() => pedir("PUT", raiz + "/bundle", { items: hoja.lineas.map((l) => ({ variantId: l.variantId, quantity: l.quantity })) }), p.isBundle ? "Pack guardado" : "Ya es un pack", cerrar);
  }
  /** El error de la API sobre una línea del pack («items.1.variantId») se enseña en esa línea. */
  const errorDeLinea = (i: number) => errorDe(accion.problema, `items.${i}.variantId`) || errorDe(accion.problema, `items.${i}.quantity`);

  const borrar = () => void accion.hacer(() => pedir("DELETE", raiz), "Producto borrado", () => { setHoja(null); router.push(`/productos?tienda=${tienda.id}`); });
  /** Al corregir un campo se quita su aviso de error, sin esperar a volver a enviar. */
  const alEscribir = (e: FormEvent<HTMLFormElement>) => { const campo = (e.target as HTMLElement).id; setMalos((m) => (m[campo] ? Object.fromEntries(Object.entries(m).filter(([k]) => k !== campo)) : m)); };
  const de = (local: string, deLaApi: string) => malos[local] || errorDe(accion.problema, deLaApi);

  return (
    <>
      {/* Siempre a mano, también al bajar por la ficha: volver a la lista a la izquierda y guardar los datos a la derecha. */}
      <div className="barra-ficha">
        <Link className="btn mini" href={`/productos?tienda=${tienda.id}`}><Icono n="izq" />Productos</Link>
        {puedo ? <button type="submit" form="datos-del-producto" className="btn principal mini" disabled={datos.ocupado}><Icono n="ok" />{datos.ocupado ? "Guardando…" : "Guardar cambios"}</button> : null}
      </div>
      <div className="pila doble">
        <Tarjeta titulo="Datos del producto">
          <form id="datos-del-producto" onSubmit={guardarDatos} noValidate key={p.updatedAt}>
            <fieldset className="sin-marco" disabled={!puedo}>
              {general(datos.problema) ? <Alerta>{general(datos.problema)}</Alerta> : null}
              <Campo id="title" etiqueta="Nombre" defaultValue={p.title} error={errorDe(datos.problema, "title")} maxLength={200} autoComplete="off" required />
              <Area id="description" etiqueta="Descripción" defaultValue={p.description ?? ""} error={errorDe(datos.problema, "description")} maxLength={20000} rows={6} />
              <div className="par">
                <Campo id="vendor" etiqueta="Marca o fabricante" defaultValue={p.vendor ?? ""} error={errorDe(datos.problema, "vendor")} maxLength={120} autoComplete="off" />
                {p.isGiftCard ? null : <Seleccion id="taxClassId" etiqueta="Impuesto" defaultValue={p.taxClassId ?? ""} error={errorDe(datos.problema, "taxClassId")} opciones={impuestos.map((i) => ({ valor: i.id, nombre: i.name }))} />}
              </div>
              {p.isGiftCard ? <p className="apagado mini" style={{ marginBottom: "var(--e3)" }}>Es una tarjeta regalo: se vende sin IVA (el IVA va en lo que se compre con ella) y no entra en los descuentos.</p> : null}
              {tienda.kind === "mixed" && !p.isGiftCard ? <Seleccion id="delivery" etiqueta="Cómo llega al cliente" defaultValue={p.delivery} error={errorDe(datos.problema, "delivery")}
                opciones={[{ valor: "shipped", nombre: "Se envía: es un producto físico" }, { valor: "download", nombre: "Se descarga: es un producto digital" }]} /> : null}
              <Campo id="slug" etiqueta="Dirección en la tienda" defaultValue={p.slug} error={errorDe(datos.problema, "slug")} maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} ayuda="Solo minúsculas, números y guiones. Será el final de la dirección de su página." />
              {puedo ? <button type="submit" className="btn suave" disabled={datos.ocupado}>{datos.ocupado ? "Guardando…" : "Guardar el producto"}</button> : null}
            </fieldset>
          </form>
        </Tarjeta>

        <div className="pila">
          <Tarjeta titulo="Estado" accion={<Pildora tono={ESTADOS_DE_PRODUCTO[p.status].tono} punto>{ESTADOS_DE_PRODUCTO[p.status].nombre}</Pildora>}>
            {!hoja && general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
            {!hoja && errorDe(accion.problema, "status") ? <Alerta>{errorDe(accion.problema, "status")}</Alerta> : null}
            <p className="apagado" style={{ marginBottom: "var(--e3)" }}>
              {p.status === "active" ? "Está a la venta: se podrá comprar en cuanto la tienda esté publicada." : p.status === "draft" ? "Es un borrador: no se enseña en la tienda hasta que lo pongas a la venta." : "Está archivado: no se enseña ni se vende, pero no se ha borrado."}
              {p.isGiftCard ? " Es una tarjeta regalo: quien la compra recibe su código por correo al cobrarse el pedido." : p.delivery === "download" ? " Se entrega por descarga." : ""}
            </p>
            {puedo ? (
              <>
                <div className="acciones">
                  {p.status === "draft" ? <button type="button" className="btn principal" disabled={accion.ocupado} onClick={() => estado("active", "Producto a la venta")}><Icono n="ok" />Poner a la venta</button> : null}
                  {p.status === "active" ? <button type="button" className="btn" disabled={accion.ocupado} onClick={() => estado("draft", "Producto en borrador")}>Pasar a borrador</button> : null}
                  {p.status === "archived" ? <button type="button" className="btn suave" disabled={accion.ocupado} onClick={() => estado("draft", "Producto recuperado")}><Icono n="subir" />Recuperar</button> : null}
                  <button type="button" className="btn" onClick={() => { setClaveDeCopia(crypto.randomUUID()); setHoja({ tipo: "duplicar" }); }}><Icono n="copiar" />Duplicar</button>
                  {p.status !== "archived" ? <button type="button" className="btn" onClick={() => setHoja({ tipo: "archivar" })}><Icono n="archivar" />Archivar</button> : null}
                </div>
                <div className="acciones sueltas" style={{ marginTop: "var(--e2)", justifyContent: "flex-end" }}><button type="button" className="discreto" onClick={() => setHoja({ tipo: "borrar" })}>Borrar el producto</button></div>
              </>
            ) : null}
          </Tarjeta>

          {categorias.length > 0 ? (
            <Tarjeta titulo="Categorías">
              <form onSubmit={guardarCategorias} noValidate key={p.categoryIds.join()}>
                <fieldset className="sin-marco" disabled={!puedo}>
                  {general(cats.problema) ? <Alerta>{general(cats.problema)}</Alerta> : null}
                  <Casillas compactas nombre="categoryIds" etiqueta="En cuáles aparece" marcadas={p.categoryIds} error={errorDe(cats.problema, "categoryIds")} opciones={enArbol(categorias).map((c) => ({ valor: c.id, nombre: rutaDe(c) }))} />
                  {puedo ? <button type="submit" className="btn suave" disabled={cats.ocupado}>{cats.ocupado ? "Guardando…" : "Guardar las categorías"}</button> : null}
                </fieldset>
              </form>
            </Tarjeta>
          ) : null}
        </div>
      </div>

      <div className="bloque">
        <Fotos tiendaId={tienda.id} productoId={p.id} fotos={p.images} variantes={p.variants} puedo={puedo} />
      </div>

      <div className="bloque">
        <Tarjeta titulo={`Variantes y precios (${p.variants.length})`} accion={puedo && !p.isBundle ? <button type="button" className="btn" onClick={() => setHoja({ tipo: "variante" })}><Icono n="mas" />Añadir variante</button> : undefined}>
          <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Cada variante es una versión del producto que se compra por separado (una talla, un color, un formato), con su precio y su referencia.</p>
          <ul className="lista">
            {p.variants.map((v) => {
              const precio = precioDe(v), otros = v.prices.filter((x) => x.currency !== tienda.defaultCurrency);
              return (
                <Fila key={v.id} larga titulo={<>{v.title} · <span className="num">{precio ? aEuros(precio.amount, precio.currency) : "Sin precio"}</span>{precio?.compareAtAmount ? <s className="apagado num" style={{ marginLeft: 8, fontWeight: 400 }}>{aEuros(precio.compareAtAmount, precio.currency)}</s> : null}</>}
                  detalle={<>
                    {[v.sku ? `Ref. ${v.sku}` : "Sin referencia", v.weightGrams !== null ? `${v.weightGrams.toLocaleString("es-ES")} g` : "", ...otros.map((x) => aEuros(x.amount, x.currency)), v.digitalFile ? `Archivo: ${v.digitalFile.name}` : ""].filter(Boolean).join(" · ")}
                    {p.delivery === "download" && !p.isGiftCard ? (
                      <span className="extra">{v.digitalFile
                        ? <Pildora tono="bien">Se descarga</Pildora>
                        : <Pildora tono="aviso" punto>Falta el archivo que se descarga</Pildora>}
                        {v.digitalFile ? <Pildora>{[v.digitalFile.downloadLimit ? `${v.digitalFile.downloadLimit} descargas` : "Descargas sin límite", v.digitalFile.expiresDays ? `${v.digitalFile.expiresDays} días` : "no caduca"].join(" · ")}</Pildora> : null}</span>
                    ) : null}
                    {v.isDefault || v.options.length ? <span className="extra">{v.isDefault ? <Pildora tono="acento">Principal</Pildora> : null}{v.options.map((o) => <Pildora key={o.valueId}>{`${o.attribute}: ${o.value}`}</Pildora>)}</span> : null}
                  </>}
                  derecha={puedo ? (
                    <div className="acc-f">
                      {p.delivery === "download" && !p.isGiftCard ? <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "archivo", de: v })}><Icono n="descarga" />Archivo</button> : null}
                      <button type="button" className="btn mini" onClick={() => void abrirPrecio(v)}>Precio</button>
                      <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "variante", antes: v })}>Cambiar</button>
                      {v.isDefault ? null : <button type="button" className="btn mini" disabled={accion.ocupado} onClick={() => void accion.hacer(() => pedir("PATCH", `${raiz}/variants/${v.id}`, { isDefault: true }), "Variante principal cambiada")}>Hacer principal</button>}
                      {v.isDefault || p.variants.length < 2 ? null : <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "borrar-variante", de: v })}>Borrar</button>}
                    </div>
                  ) : undefined} />
              );
            })}
          </ul>
        </Tarjeta>
      </div>

      {p.isBundle || puedeSerPack ? (
        <div className="bloque">
          <Tarjeta titulo={p.isBundle ? `Lo que lleva el pack (${p.bundle?.items.length ?? 0})` : "Pack"} accion={puedo ? <button type="button" className="btn" onClick={() => void abrirPack()}><Icono n={p.isBundle ? "editar" : "capas"} />{p.isBundle ? "Cambiar" : "Convertir en pack"}</button> : undefined}>
            {p.isBundle && p.bundle ? (
              <>
                <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Se vende mientras quede de todo lo que lleva. Al venderlo se aparta lo que lleva, y sale de tu almacén cuando le das salida al pedido.</p>
                <ul className="lista">
                  {p.bundle.items.map((x) => (
                    <Fila key={x.variantId} titulo={<><span className="num">{x.quantity} ×</span> {x.title}</>} detalle={<>{x.sku ? `Ref. ${x.sku}` : "Sin referencia"}{x.available ? null : <span className="extra"><Pildora tono="aviso" punto>Ya no se vende: el pack tampoco</Pildora></span>}</>}
                      derecha={<a className="btn mini" href={`/productos/${tienda.id}/${x.productId}`}>Ver</a>} />
                  ))}
                </ul>
                {puedo ? <div className="acciones sueltas" style={{ marginTop: "var(--e2)", justifyContent: "flex-end" }}><button type="button" className="discreto" onClick={() => setHoja({ tipo: "quitar-pack" })}>Dejar de ser pack</button></div> : null}
              </>
            ) : (
              <p className="apagado">Un pack junta productos que ya vendes (un bolso y una cartera, tres velas) a un precio propio. No tiene existencias: se vende mientras quede de lo que lleva.</p>
            )}
          </Tarjeta>
        </div>
      ) : null}

      <Hoja abierta={hoja?.tipo === "pack"} alCerrar={cerrar} titulo={p.isBundle ? "Lo que lleva el pack" : "Convertir en pack"} sub="Todo lo que lleva tiene que enviarse y llevar el mismo IVA que el pack.">
        {hoja?.tipo === "pack" ? (() => {
          const libres = (hoja.opciones ?? []).filter((o) => !hoja.lineas.some((l) => l.variantId === o.variantId));
          return (
            <form onSubmit={guardarPack} noValidate>
              {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
              {malos.lineas || errorDe(accion.problema, "items") ? <Alerta>{malos.lineas || errorDe(accion.problema, "items")}</Alerta> : null}
              {hoja.lineas.length === 0 ? <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Aún no lleva nada. Elige abajo qué lleva y cuántas de cada cosa.</p> : (
                <ul className="lista plana" style={{ marginBottom: "var(--e3)" }}>
                  {hoja.lineas.map((l, i) => (
                    <Fila key={l.variantId} plana larga titulo={<><span className="num">{l.quantity} ×</span> {l.title}</>}
                      detalle={<>{l.sku ? `Ref. ${l.sku}` : "Sin referencia"}{errorDeLinea(i) ? <span className="extra"><Pildora tono="error" punto>{errorDeLinea(i)}</Pildora></span> : null}</>}
                      derecha={<div className="acc-f"><button type="button" className="btn mini" aria-label={`Quitar ${l.title}`} onClick={() => { accion.limpiar(); setMalos({}); setHoja({ ...hoja, lineas: hoja.lineas.filter((x) => x.variantId !== l.variantId) }); }}>Quitar</button></div>} />
                  ))}
                </ul>
              )}
              <div role="group" aria-labelledby="t-anadir-pack">
                <h3 id="t-anadir-pack" style={{ marginBottom: "var(--e3)" }}>Añadir</h3>
                {hoja.opciones === null ? <p className="apagado">Cargando los productos…</p> : libres.length === 0 ? (
                  <p className="apagado">{hoja.opciones.length === 0 ? "No hay productos que pueda llevar: tienen que enviarse, llevar el mismo IVA que el pack y no estar archivados." : "Ya está todo en el pack."}</p>
                ) : (
                  <>
                    <Seleccion id="parte" etiqueta="Producto" value={libres.some((o) => o.variantId === elegida) ? elegida : libres[0]!.variantId} onChange={(e) => setElegida(e.target.value)}
                      opciones={libres.map((o) => ({ valor: o.variantId, nombre: o.title + (o.sku ? ` (${o.sku})` : "") }))} />
                    <div className="par">
                      <Campo id="cuantas" etiqueta="Cuántas lleva" value={cuantas} onChange={(e) => { setCuantas(e.target.value); setMalos({}); }} error={malos.cuantas} inputMode="numeric" autoComplete="off" />
                    </div>
                    <button type="button" className="btn suave" onClick={anadirAlPack}><Icono n="mas" />Añadir al pack</button>
                  </>
                )}
              </div>
              <div className="pie">
                <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
                <button type="submit" className="btn principal" disabled={accion.ocupado || hoja.opciones === null}>{accion.ocupado ? "Guardando…" : "Guardar el pack"}</button>
              </div>
            </form>
          );
        })() : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "quitar-pack"} alCerrar={cerrar} titulo="¿Dejar de ser pack?" sub={`«${p.title}» pasará a ser un producto normal, sin lo que lleva. Los pedidos que ya lo tengan no cambian.`}>
        {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={accion.ocupado} onClick={() => void accion.hacer(() => pedir("PUT", raiz + "/bundle", { items: [] }), "Ya no es un pack", cerrar)}>{accion.ocupado ? "Quitando…" : "Dejar de ser pack"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "variante"} alCerrar={cerrar} titulo={hoja?.tipo === "variante" && hoja.antes ? "Cambiar la variante" : "Añadir una variante"} sub={caracteristicas.length === 0 ? "Para elegir talla o color, crea antes las características en el apartado Características." : undefined}>
        {hoja?.tipo === "variante" ? (
          <form onSubmit={guardarVariante} onInput={alEscribir} noValidate>
            {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
            {errorDe(accion.problema, "attributeValueIds") ? <Alerta>{errorDe(accion.problema, "attributeValueIds")}</Alerta> : null}
            <Campo id="title" etiqueta="Nombre de la variante" defaultValue={hoja.antes?.title ?? ""} error={errorDe(accion.problema, "title")} maxLength={120} autoComplete="off" placeholder="Por ejemplo: M · Rojo" required />
            {caracteristicas.length > 0 ? (
              <div className="par">
                {caracteristicas.map((c) => <Seleccion key={c.id} id={`opcion-${c.id}`} etiqueta={c.name} defaultValue={hoja.antes?.options.find((o) => o.attributeId === c.id)?.valueId ?? ""} opciones={[{ valor: "", nombre: "No aplica" }, ...c.values.map((v) => ({ valor: v.id, nombre: v.value }))]} />)}
              </div>
            ) : null}
            <div className="par">
              <Campo id="sku" etiqueta="Referencia (SKU)" defaultValue={hoja.antes?.sku ?? ""} error={errorDe(accion.problema, "sku")} maxLength={64} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="Opcional" />
              <Campo id="barcode" etiqueta="Código de barras" defaultValue={hoja.antes?.barcode ?? ""} error={errorDe(accion.problema, "barcode")} maxLength={64} autoComplete="off" inputMode="numeric" placeholder="Opcional" />
              {p.delivery === "shipped" ? <Campo id="weightGrams" etiqueta="Peso (gramos)" defaultValue={hoja.antes?.weightGrams ?? ""} error={de("weightGrams", "weightGrams")} inputMode="numeric" autoComplete="off" placeholder="Opcional" /> : null}
              {hoja.antes ? null : <Campo id="amount" etiqueta={`Precio (${tienda.defaultCurrency})`} error={de("amount", "price.amount")} inputMode="decimal" autoComplete="off" placeholder="0,00" />}
            </div>
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <HojaDeDescarga tiendaId={tienda.id} productoId={p.id} variante={hoja?.tipo === "archivo" ? hoja.de : null} alCerrar={cerrar} />

      <Hoja abierta={hoja?.tipo === "precio"} alCerrar={cerrar} titulo="Precio" sub={hoja?.tipo === "precio" ? `${p.title} · ${hoja.de.title}` : undefined}>
        {hoja?.tipo === "precio" ? (
          <form onSubmit={guardarPrecio} onInput={alEscribir} noValidate>
            {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
            {monedas.length > 1 ? <Seleccion id="currency" etiqueta="Moneda" value={hoja.moneda} onChange={(e) => { setMalos({}); setHoja({ ...hoja, moneda: e.target.value }); }} error={errorDe(accion.problema, "currency")} opciones={monedas.map((m) => ({ valor: m, nombre: m }))} /> : null}
            <Campo key={"a" + hoja.moneda} id="amount" etiqueta={`Precio (${hoja.moneda})`} defaultValue={aCampoDeImporte(precioDe(hoja.de, hoja.moneda)?.amount ?? null)} error={de("amount", "amount")} inputMode="decimal" autoComplete="off" required
              ayuda={tienda.pricesIncludeTax ? "Con impuestos incluidos." : "Sin impuestos: se suman al pagar."} />
            <div className="par">
              <Campo key={"c" + hoja.moneda} id="compareAtAmount" etiqueta="Precio anterior, tachado" defaultValue={aCampoDeImporte(precioDe(hoja.de, hoja.moneda)?.compareAtAmount ?? null)} error={de("compareAtAmount", "compareAtAmount")} inputMode="decimal" autoComplete="off" placeholder="Opcional" />
              <Campo key={"k" + hoja.moneda} id="costAmount" etiqueta="Lo que te cuesta a ti" defaultValue={aCampoDeImporte(precioDe(hoja.de, hoja.moneda)?.costAmount ?? null)} error={de("costAmount", "costAmount")} inputMode="decimal" autoComplete="off" placeholder="Opcional" />
            </div>
            {hoja.historial && hoja.historial.filter((h) => h.currency === hoja.moneda).length > 1 ? (
              <>
                <p className="mini apagado" style={{ fontWeight: 600, marginBottom: "var(--e1)" }}>Cambios anteriores</p>
                <ul className="lista plana" style={{ marginBottom: "var(--e3)" }}>
                  {hoja.historial.filter((h) => h.currency === hoja.moneda).slice(0, 5).map((h) => <Fila key={h.validFrom + h.currency} plana titulo={<span className="num">{aEuros(h.amount, h.currency)}</span>} detalle={`Desde el ${aFechaYHora(h.validFrom)}`} />)}
                </ul>
              </>
            ) : null}
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Guardando…" : "Guardar el precio"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar-variante"} alCerrar={cerrar} titulo="¿Borrar esta variante?" sub={hoja?.tipo === "borrar-variante" ? `«${hoja.de.title}» dejará de venderse. Los pedidos que ya la tengan no cambian.` : undefined}>
        {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={accion.ocupado} onClick={() => hoja?.tipo === "borrar-variante" && void accion.hacer(() => pedir("DELETE", `${raiz}/variants/${hoja.de.id}`), "Variante borrada", cerrar)}>{accion.ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "duplicar"} alCerrar={cerrar} titulo="Duplicar el producto" sub="La copia nace en borrador, con sus variantes, precios, categorías y fotos. Las referencias no se copian: no pueden repetirse.">
        <form onSubmit={duplicar} noValidate>
          {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
          <Campo id="copia" etiqueta="Nombre de la copia" defaultValue={`Copia de ${p.title}`.slice(0, 200)} error={errorDe(accion.problema, "title")} maxLength={200} autoComplete="off" required />
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Duplicando…" : "Duplicar"}</button>
          </div>
        </form>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "archivar"} alCerrar={cerrar} titulo="¿Archivar este producto?" sub={`«${p.title}» dejará de enseñarse y de venderse. No se borra: puedes recuperarlo cuando quieras.`}>
        {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={accion.ocupado} onClick={() => void accion.hacer(() => pedir("POST", raiz + "/archive"), "Producto archivado", cerrar)}>{accion.ocupado ? "Archivando…" : "Archivar"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar"} alCerrar={cerrar} titulo="¿Borrar este producto?" sub={`«${p.title}» desaparecerá del catálogo con todas sus variantes. No se puede deshacer desde el panel. Si solo quieres dejar de venderlo, archívalo.`}>
        {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={accion.ocupado} onClick={borrar}>{accion.ocupado ? "Borrando…" : "Borrar el producto"}</button>
        </div>
      </Hoja>
    </>
  );
}
