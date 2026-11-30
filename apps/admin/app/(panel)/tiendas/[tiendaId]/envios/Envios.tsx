"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { aEuros } from "../../../../../componentes/formato";
import { Icono } from "../../../../../componentes/Icono";
import { Hoja } from "../../../../../componentes/Interactivas";
import { errorDe, pedir, textoDe } from "../../../../../componentes/pedir";
import { Alerta, Campo, Casillas, Fila, Pildora, Tarjeta, Vacio } from "../../../../../componentes/piezas";
import { aCampoDeImporte, aImporte, conValor, PAISES, TIPOS, type Tienda } from "../../../../../componentes/tiendas";
import { useAccion } from "../../../../../componentes/usarAccion";

export interface Zona { id: string; name: string; countries: string[]; countryNames: string[]; methods: number }
export interface FormaDeEnvio { id: string; zoneId: string; name: string; carrier: string | null; price: string; freeOver: string | null; minDays: number | null; maxDays: number | null; isEnabled: boolean }
type Abierta = { tipo: "zona"; antes?: Zona } | { tipo: "borrar-zona"; antes: Zona } | { tipo: "envio"; zona: Zona; antes?: FormaDeEnvio } | { tipo: "borrar-envio"; antes: FormaDeEnvio } | null;

const plazo = (e: FormaDeEnvio): string => e.minDays !== null && e.maxDays !== null ? (e.minDays === e.maxDays ? `${e.minDays} días` : `${e.minDays} a ${e.maxDays} días`) : e.maxDays !== null ? `hasta ${e.maxDays} días` : e.minDays !== null ? `desde ${e.minDays} días` : "";

export function Envios({ tienda, zonas, envios, puedo }: { tienda: Tienda; zonas: Zona[]; envios: FormaDeEnvio[]; puedo: boolean }) {
  const { ocupado, problema, limpiar, hacer } = useAccion();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [malos, setMalos] = useState<Record<string, string>>({});
  const cerrar = () => { setHoja(null); limpiar(); setMalos({}); };
  const raiz = `/stores/${tienda.id}`, moneda = tienda.defaultCurrency;
  const general = problema ? textoDe(problema) : "";
  const ocupados = new Set(zonas.filter((z) => hoja?.tipo !== "zona" || z.id !== hoja.antes?.id).flatMap((z) => z.countries));

  if (!TIPOS[tienda.kind].envia)
    return (
      <section className="tarjeta">
        <Vacio titulo="Esta tienda no envía paquetes" icono="descarga" accion={<Link className="btn" href={`/tiendas/${tienda.id}`}>Ir a General</Link>}>
          Vende productos digitales, que se entregan por descarga al confirmarse el pago.
          <br />Si vas a vender también productos físicos, cambia antes el tipo de la tienda.
        </Vacio>
      </section>
    );

  function guardarZona(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "zona") return;
    const f = new FormData(e.currentTarget);
    const datos = { name: String(f.get("name")).trim(), countries: f.getAll("countries").map(String) };
    if (hoja.antes) void hacer(() => pedir("PATCH", `${raiz}/shipping-zones/${hoja.antes!.id}`, datos), "Zona guardada", cerrar);
    else void hacer(() => pedir("POST", `${raiz}/shipping-zones`, datos), "Zona creada", cerrar);
  }
  function guardarEnvio(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (hoja?.tipo !== "envio") return;
    const f = new FormData(e.currentTarget), m: Record<string, string> = {};
    const texto = (campo: string) => String(f.get(campo)).trim();
    const price = aImporte(texto("price")), gratis = texto("freeOver"), min = texto("minDays"), max = texto("maxDays");
    if (price === null) m.price = "Escribe un importe válido, por ejemplo 4,95";
    if (gratis && aImporte(gratis) === null) m.freeOver = "Escribe un importe válido o déjalo vacío";
    if (min && !/^\d{1,3}$/.test(min)) m.minDays = "Días enteros";
    if (max && !/^\d{1,3}$/.test(max)) m.maxDays = "Días enteros";
    if (!m.minDays && !m.maxDays && min && max && Number(max) < Number(min)) m.maxDays = "No puede ser menor que el mínimo";
    setMalos(m);
    if (Object.keys(m).length) return;
    const datos = { name: texto("name"), carrier: texto("carrier") || null, price, freeOver: gratis ? aImporte(gratis) : null, minDays: min ? Number(min) : null, maxDays: max ? Number(max) : null, isEnabled: f.get("isEnabled") === "si" };
    if (hoja.antes) void hacer(() => pedir("PATCH", `${raiz}/shipping-methods/${hoja.antes!.id}`, datos), "Envío guardado", cerrar);
    else void hacer(() => pedir("POST", `${raiz}/shipping-methods`, { ...datos, zoneId: hoja.zona.id }), "Envío añadido", cerrar);
  }
  const paisesDeLaHoja = hoja?.tipo === "zona" ? (hoja.antes?.countries ?? []).reduce((o, c) => conValor(o, c), conValor(PAISES, tienda.country)) : [];

  return (
    <>
      <Tarjeta titulo={`Zonas de envío (${zonas.length})`} accion={puedo ? <button type="button" className="btn principal" onClick={() => setHoja({ tipo: "zona" })}><Icono n="mas" />Crear zona</button> : undefined}>
        <p className="apagado">Una zona agrupa países que comparten envíos y precios. Un país solo puede estar en una zona; a los países que no estén en ninguna no se les podrá enviar.</p>
        {zonas.length === 0 ? <Vacio titulo="Aún no hay zonas de envío" icono="camion">Crea la primera, por ejemplo «España», y añádele sus formas de envío.</Vacio> : null}
      </Tarjeta>

      {zonas.map((z) => {
        const suyos = envios.filter((e) => e.zoneId === z.id);
        return (
          <div className="bloque" key={z.id}>
            <Tarjeta titulo={z.name} accion={puedo ? <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "envio", zona: z })}><Icono n="mas" />Añadir envío</button> : undefined}>
              <p className="apagado con-icono" style={{ marginBottom: "var(--e3)" }}><Icono n="mundo" /><span>{z.countryNames.join(", ")}</span></p>
              {suyos.length === 0 ? (
                <Alerta tono="aviso">Esta zona no tiene formas de envío: los clientes de estos países no podrán terminar un pedido con paquete.</Alerta>
              ) : (
                <ul className="lista">
                  {suyos.map((e) => (
                    <Fila key={e.id} larga titulo={<>{e.name} · <span className="num">{Number(e.price) === 0 ? "Gratis" : aEuros(e.price, moneda)}</span></>}
                      detalle={<>
                        {[e.carrier, plazo(e), e.freeOver ? `gratis desde ${aEuros(e.freeOver, moneda)}` : ""].filter(Boolean).join(" · ") || "Sin plazo ni transportista indicados"}
                        {e.isEnabled ? null : <span className="extra"><Pildora tono="aviso">Sin activar</Pildora></span>}
                      </>}
                      derecha={puedo ? <div className="acc-f"><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "envio", zona: z, antes: e })}>Cambiar</button><button type="button" className="btn mini" onClick={() => setHoja({ tipo: "borrar-envio", antes: e })}>Borrar</button></div> : undefined} />
                  ))}
                </ul>
              )}
              {puedo ? (
                <div className="acciones sueltas" style={{ marginTop: "var(--e3)" }}>
                  <button type="button" className="btn mini" onClick={() => setHoja({ tipo: "zona", antes: z })}><Icono n="editar" />Cambiar la zona</button>
                  <button type="button" className="discreto" onClick={() => setHoja({ tipo: "borrar-zona", antes: z })}>Borrar esta zona</button>
                </div>
              ) : null}
            </Tarjeta>
          </div>
        );
      })}

      <Hoja abierta={hoja?.tipo === "zona"} alCerrar={cerrar} titulo={hoja?.tipo === "zona" && hoja.antes ? "Cambiar la zona" : "Crear una zona de envío"} sub="Marca los países a los que se envía con las mismas condiciones.">
        {hoja?.tipo === "zona" ? (
          <form onSubmit={guardarZona} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="name" etiqueta="Nombre de la zona" defaultValue={hoja.antes?.name ?? ""} error={errorDe(problema, "name")} maxLength={60} autoComplete="off" placeholder="Por ejemplo: Unión Europea" required />
            <div className="hoja-larga">
              <Casillas nombre="countries" etiqueta="Países" marcadas={hoja.antes?.countries ?? []} error={errorDe(problema, "countries")}
                opciones={paisesDeLaHoja.map((p) => ({ valor: p.valor, nombre: p.nombre, detalle: ocupados.has(p.valor) ? "Ya está en otra zona" : undefined, fija: ocupados.has(p.valor) }))} />
            </div>
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "envio"} alCerrar={cerrar} titulo={hoja?.tipo === "envio" && hoja.antes ? "Cambiar el envío" : "Añadir una forma de envío"} sub={hoja?.tipo === "envio" ? `Zona: ${hoja.zona.name}` : undefined}>
        {hoja?.tipo === "envio" ? (
          <form onSubmit={guardarEnvio} noValidate>
            {general ? <Alerta>{general}</Alerta> : null}
            <Campo id="name" etiqueta="Nombre que verá el cliente" defaultValue={hoja.antes?.name ?? ""} error={errorDe(problema, "name")} maxLength={60} autoComplete="off" placeholder="Por ejemplo: Envío urgente 24 h" required />
            <Campo id="carrier" etiqueta="Transportista (opcional)" defaultValue={hoja.antes?.carrier ?? ""} error={errorDe(problema, "carrier")} maxLength={60} autoComplete="off" placeholder="Por ejemplo: Correos" />
            <div className="par">
              <Campo id="price" etiqueta={`Precio (${moneda})`} defaultValue={aCampoDeImporte(hoja.antes?.price ?? null)} error={malos.price || errorDe(problema, "price")} inputMode="decimal" autoComplete="off" placeholder="0 si es gratis" required />
              <Campo id="freeOver" etiqueta={`Gratis a partir de (${moneda})`} defaultValue={aCampoDeImporte(hoja.antes?.freeOver ?? null)} error={malos.freeOver || errorDe(problema, "freeOver")} inputMode="decimal" autoComplete="off" placeholder="Opcional" />
              <Campo id="minDays" etiqueta="Plazo mínimo (días)" defaultValue={hoja.antes?.minDays ?? ""} error={malos.minDays || errorDe(problema, "minDays")} inputMode="numeric" autoComplete="off" />
              <Campo id="maxDays" etiqueta="Plazo máximo (días)" defaultValue={hoja.antes?.maxDays ?? ""} error={malos.maxDays || errorDe(problema, "maxDays")} inputMode="numeric" autoComplete="off" />
            </div>
            <label className="casilla" style={{ marginBottom: "var(--e2)" }}>
              <input type="checkbox" name="isEnabled" value="si" defaultChecked={hoja.antes?.isEnabled ?? true} />
              <span><b>Activo</b><small>Si lo desmarcas se guarda, pero no se ofrece al cliente.</small></span>
            </label>
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn principal" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        ) : null}
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar-zona"} alCerrar={cerrar} titulo="¿Borrar esta zona?" sub={hoja?.tipo === "borrar-zona" ? `«${hoja.antes.name}» y sus ${hoja.antes.methods === 1 ? "1 forma de envío" : `${hoja.antes.methods} formas de envío`} dejarán de existir. A esos países ya no se podrá enviar.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "borrar-zona" && void hacer(() => pedir("DELETE", `${raiz}/shipping-zones/${hoja.antes.id}`), "Zona borrada", cerrar)}>{ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>

      <Hoja abierta={hoja?.tipo === "borrar-envio"} alCerrar={cerrar} titulo="¿Borrar esta forma de envío?" sub={hoja?.tipo === "borrar-envio" ? `«${hoja.antes.name}» dejará de ofrecerse.` : undefined}>
        {general ? <Alerta>{general}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" disabled={ocupado} onClick={() => hoja?.tipo === "borrar-envio" && void hacer(() => pedir("DELETE", `${raiz}/shipping-methods/${hoja.antes.id}`), "Envío borrado", cerrar)}>{ocupado ? "Borrando…" : "Borrar"}</button>
        </div>
      </Hoja>
    </>
  );
}
