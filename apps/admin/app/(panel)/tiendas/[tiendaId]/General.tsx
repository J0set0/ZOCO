"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { aFecha } from "../../../../componentes/formato";
import { Icono } from "../../../../componentes/Icono";
import { avisar, Hoja } from "../../../../componentes/Interactivas";
import { CamposFiscales, enUnaLinea, faltanFiscales, leerFiscales, type Fiscales } from "../../../../componentes/fiscales";
import { errorDe, pedir, textoDe, type Problema } from "../../../../componentes/pedir";
import { Alerta, Campo, Casillas, Fila, Seleccion, Tarjeta } from "../../../../componentes/piezas";
import { conValor, IDIOMAS, MONEDAS, nombreDeIdioma, nombreDePais, ORDEN_DE_TIPOS, PAISES, TIPOS, ZONAS, type Tienda } from "../../../../componentes/tiendas";
import { useAccion } from "../../../../componentes/usarAccion";
import { Publicacion, type EstadoDePublicacion } from "./Publicacion";

type Abierta = "duplicar" | "archivar" | null;
const general = (p: Problema | null) => (p ? textoDe(p) : "");

export interface Facturacion { prefix?: string; own?: Fiscales; facturas: number; deLaOrganizacion: Partial<Fiscales> | null }

export function General({ tienda: t, marca, facturacion: fa, puedo, puedoCrear, gestiona, publicacion, publica, disena, urlTienda }: { tienda: Tienda; marca: Record<string, string>; facturacion: Facturacion; puedo: boolean; puedoCrear: boolean; gestiona: boolean; publicacion: EstadoDePublicacion | null; publica: boolean; disena: boolean; urlTienda: string }) {
  const router = useRouter();
  const datos = useAccion(), idiomas = useAccion(), contacto = useAccion(), accion = useAccion(), facturas = useAccion();
  const [propios, setPropios] = useState(Boolean(fa.own));
  const anio = new Date().getFullYear();
  const [hoja, setHoja] = useState<Abierta>(null);
  const [claveDeCopia, setClaveDeCopia] = useState("");
  const cerrar = () => { setHoja(null); accion.limpiar(); };
  const lenguas = t.languages ?? [t.defaultLanguage], divisas = t.currencies ?? [t.defaultCurrency];

  function guardarDatos(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const nuevo = { name: String(f.get("name")).trim(), slug: String(f.get("slug")).trim().toLowerCase(), kind: String(f.get("kind")), country: String(f.get("country")), timezone: String(f.get("timezone")), pricesIncludeTax: f.get("pricesIncludeTax") === "si" };
    const cambios = Object.fromEntries(Object.entries(nuevo).filter(([k, v]) => v !== (t as unknown as Record<string, unknown>)[k]));
    if (Object.keys(cambios).length === 0) { avisar("No hay cambios que guardar"); return; }
    void datos.hacer(() => pedir("PATCH", `/stores/${t.id}`, cambios), "Datos guardados");
  }
  async function guardarIdiomas(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const idioma = String(f.get("idioma")), moneda = String(f.get("moneda"));
    const ok = await idiomas.hacer(() => pedir("PUT", `/stores/${t.id}/languages`, { languages: [...new Set([idioma, ...f.getAll("idiomas").map(String)])], default: idioma }));
    if (ok) await idiomas.hacer(() => pedir("PUT", `/stores/${t.id}/currencies`, { currencies: [...new Set([moneda, ...f.getAll("monedas").map(String)])], default: moneda }), "Idiomas y monedas guardados");
  }
  function guardarContacto(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const o = (campo: string) => String(f.get(campo)).trim() || null;
    void contacto.hacer(() => pedir("PATCH", `/stores/${t.id}/settings`, { branding: { displayName: o("displayName"), supportEmail: o("supportEmail"), supportPhone: o("supportPhone") } }), "Datos de contacto guardados");
  }
  function guardarFacturacion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), prefijo = String(f.get("prefijo") ?? "").trim().toUpperCase();
    const billing = { ...(fa.facturas === 0 ? { prefix: prefijo || null } : {}), own: propios ? leerFiscales(f, "tienda") : null };
    void facturas.hacer(() => pedir("PATCH", `/stores/${t.id}/settings`, { billing }), "Datos de facturación guardados");
  }
  function duplicar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nombre = String(new FormData(e.currentTarget).get("copia")).trim();
    void accion.hacer(() => pedir<Tienda>("POST", `/stores/${t.id}/duplicate`, nombre ? { name: nombre } : {}, { "idempotency-key": claveDeCopia }), "Tienda duplicada", (nueva) => { setHoja(null); router.push(`/tiendas/${nueva.id}`); });
  }
  const archivar = () => void accion.hacer(() => pedir("POST", `/stores/${t.id}/archive`), "Tienda archivada", () => setHoja(null));
  const recuperar = () => void accion.hacer(() => pedir("POST", `/stores/${t.id}/restore`), "Tienda recuperada");

  return (
    <>
      <div className="pila doble">
        <Tarjeta titulo="Datos de la tienda">
          <form onSubmit={guardarDatos} noValidate key={t.updatedAt}>
            <fieldset className="sin-marco" disabled={!puedo}>
              {general(datos.problema) ? <Alerta>{general(datos.problema)}</Alerta> : null}
              <Campo id="name" etiqueta="Nombre" defaultValue={t.name} error={errorDe(datos.problema, "name")} maxLength={120} autoComplete="off" required />
              <Campo id="slug" etiqueta="Dirección interna" defaultValue={t.slug} error={errorDe(datos.problema, "slug")} maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false}
                ayuda="Identifica la tienda dentro de ZOCO. Solo minúsculas, números y guiones. El dominio propio se conecta al publicarla." />
              <Seleccion id="kind" etiqueta="Qué vende" defaultValue={t.kind} error={errorDe(datos.problema, "kind")} opciones={ORDEN_DE_TIPOS.map((k) => ({ valor: k, nombre: `${TIPOS[k].nombre}: ${TIPOS[k].detalle.toLowerCase()}` }))} />
              <div className="par">
                <Seleccion id="country" etiqueta="País" defaultValue={t.country} error={errorDe(datos.problema, "country")} opciones={conValor(PAISES, t.country)} />
                <Seleccion id="timezone" etiqueta="Zona horaria" defaultValue={t.timezone} error={errorDe(datos.problema, "timezone")} opciones={conValor(ZONAS, t.timezone)} />
              </div>
              <Seleccion id="pricesIncludeTax" etiqueta="Precios de los productos" defaultValue={t.pricesIncludeTax ? "si" : "no"} opciones={[{ valor: "si", nombre: "Con impuestos incluidos" }, { valor: "no", nombre: "Sin impuestos: se suman al pagar" }]} />
              {puedo ? <button type="submit" className="btn suave" disabled={datos.ocupado}>{datos.ocupado ? "Guardando…" : "Guardar los datos"}</button> : null}
            </fieldset>
          </form>
        </Tarjeta>

        <div className="pila">
          <Tarjeta titulo="Idiomas y monedas">
            <form onSubmit={guardarIdiomas} noValidate key={lenguas.join() + divisas.join()}>
              <fieldset className="sin-marco" disabled={!puedo}>
                {general(idiomas.problema) ? <Alerta>{general(idiomas.problema)}</Alerta> : null}
                <div className="par">
                  <Seleccion id="idioma" etiqueta="Idioma principal" defaultValue={t.defaultLanguage} error={errorDe(idiomas.problema, "default")} opciones={conValor(IDIOMAS, t.defaultLanguage)} />
                  <Seleccion id="moneda" etiqueta="Moneda principal" defaultValue={t.defaultCurrency} error={errorDe(idiomas.problema, "default")} opciones={conValor(MONEDAS, t.defaultCurrency)} />
                </div>
                <div>
                  <Casillas compactas nombre="idiomas" etiqueta="Idiomas en los que se podrá ver" marcadas={lenguas} error={errorDe(idiomas.problema, "languages")}
                    opciones={lenguas.reduce((o, l) => conValor(o, l), IDIOMAS).map((i) => ({ valor: i.valor, nombre: i.nombre }))} />
                  <Casillas compactas nombre="monedas" etiqueta="Monedas en las que se podrá pagar" marcadas={divisas} error={errorDe(idiomas.problema, "currencies")}
                    opciones={divisas.reduce((o, m) => conValor(o, m), MONEDAS).map((m) => ({ valor: m.valor, nombre: m.nombre }))} />
                </div>
                {puedo ? <button type="submit" className="btn suave" disabled={idiomas.ocupado}>{idiomas.ocupado ? "Guardando…" : "Guardar idiomas y monedas"}</button> : null}
              </fieldset>
            </form>
          </Tarjeta>

          <Tarjeta titulo="Nombre público y atención al cliente">
            <form onSubmit={guardarContacto} noValidate key={JSON.stringify(marca)}>
              <fieldset className="sin-marco" disabled={!puedo}>
                {general(contacto.problema) ? <Alerta>{general(contacto.problema)}</Alerta> : null}
                <Campo id="displayName" etiqueta="Nombre que verá el cliente" defaultValue={marca.displayName ?? ""} error={errorDe(contacto.problema, "branding.displayName")} maxLength={120} autoComplete="off" placeholder={t.name}
                  ayuda="Si lo dejas vacío se usa el nombre de la tienda." />
                <div className="par">
                  <Campo id="supportEmail" etiqueta="Correo de atención" type="email" defaultValue={marca.supportEmail ?? ""} error={errorDe(contacto.problema, "branding.supportEmail")} autoComplete="off" inputMode="email" />
                  <Campo id="supportPhone" etiqueta="Teléfono de atención" type="tel" defaultValue={marca.supportPhone ?? ""} error={errorDe(contacto.problema, "branding.supportPhone")} maxLength={30} autoComplete="off" inputMode="tel" />
                </div>
                <p className="apagado mini" style={{ marginBottom: "var(--e3)" }}>El correo es obligatorio para publicar la tienda: sale en su aviso legal, y a él llegan las respuestas de los clientes a los correos de sus pedidos.</p>
                {puedo ? <button type="submit" className="btn suave" disabled={contacto.ocupado}>{contacto.ocupado ? "Guardando…" : "Guardar el contacto"}</button> : null}
              </fieldset>
            </form>
          </Tarjeta>
        </div>
      </div>

      {publicacion ? <div className="bloque"><Publicacion tiendaId={t.id} nombre={t.name} estado={publicacion} publica={publica} disena={disena} urlTienda={urlTienda} /></div> : null}

      <div className="bloque">
        <Tarjeta titulo="Facturas de esta tienda">
          <form onSubmit={guardarFacturacion} noValidate key={JSON.stringify([fa.prefix, fa.own, fa.facturas])}>
            <fieldset className="sin-marco" disabled={!puedo}>
              {general(facturas.problema) ? <Alerta>{general(facturas.problema)}</Alerta> : null}
              <p className="apagado" style={{ marginBottom: "var(--e3)" }}>La factura de cada pedido se emite sola en cuanto queda cobrado, y la rectificativa cuando se devuelve dinero.</p>
              <Campo id="prefijo" etiqueta="Prefijo de las facturas" defaultValue={fa.prefix ?? ""} error={errorDe(facturas.problema, "billing.prefix")} maxLength={6} autoComplete="off" autoCapitalize="characters"
                disabled={fa.facturas > 0} placeholder="Se pone solo con las iniciales"
                ayuda={fa.facturas > 0 ? `Ya ha emitido ${fa.facturas === 1 ? "1 factura" : `${fa.facturas} facturas`}: el prefijo ya no cambia. Se numeran ${fa.prefix}-${anio}-0001, ${fa.prefix}-${anio}-0002…`
                  : "De 1 a 6 letras o cifras. Si lo dejas vacío, se pone solo con las iniciales de la tienda en la primera factura. Una vez emitida, ya no cambia."} />
              <Seleccion id="quien" etiqueta="Quién factura" value={propios ? "propios" : "organizacion"} onChange={(e) => setPropios(e.target.value === "propios")}
                opciones={[{ valor: "organizacion", nombre: fa.deLaOrganizacion?.legalName ? `La organización: ${fa.deLaOrganizacion.legalName}` : "La organización" }, { valor: "propios", nombre: "Esta tienda, con sus propios datos fiscales" }]} />
              {!propios && faltanFiscales(fa.deLaOrganizacion) ? <Alerta tono="aviso">La organización todavía no tiene datos fiscales: sin ellos no se emiten facturas. Se ponen en Configuración, apartado Organización.</Alerta> : null}
              {!propios && !faltanFiscales(fa.deLaOrganizacion) ? <p className="apagado mini" style={{ marginBottom: "var(--e3)" }}>{enUnaLinea(fa.deLaOrganizacion as Fiscales)}</p> : null}
              {propios ? <CamposFiscales antes={fa.own} problema={facturas.problema} grupo="tienda" campo="billing.own" /> : null}
              {puedo ? <button type="submit" className="btn suave" disabled={facturas.ocupado}>{facturas.ocupado ? "Guardando…" : "Guardar la facturación"}</button> : null}
            </fieldset>
          </form>
        </Tarjeta>
      </div>

      <div className="bloque">
        <Tarjeta titulo="Estado y acciones">
          {!hoja && general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
          <ul className="lista plana">
            <Fila plana titulo="Creada" detalle={`El ${aFecha(t.createdAt)} · idioma ${nombreDeIdioma(t.defaultLanguage).toLowerCase()} · ${nombreDePais(t.country)}`} />
          </ul>
          <div className="acciones" style={{ marginTop: "var(--e4)" }}>
            {puedoCrear && t.status !== "archived" ? <button type="button" className="btn" onClick={() => { setClaveDeCopia(crypto.randomUUID()); setHoja("duplicar"); }}><Icono n="copiar" />Duplicar</button> : null}
            {puedo ? <button type="button" className="btn" onClick={() => setHoja("archivar")}><Icono n="archivar" />Archivar</button> : null}
            {t.status === "archived" && gestiona ? <button type="button" className="btn suave" onClick={recuperar} disabled={accion.ocupado}><Icono n="subir" />{accion.ocupado ? "Recuperando…" : "Recuperar la tienda"}</button> : null}
          </div>
        </Tarjeta>
      </div>

      <Hoja abierta={hoja === "duplicar"} alCerrar={cerrar} titulo="Duplicar la tienda" sub="La nueva nace como borrador con la misma configuración: idiomas, monedas, impuestos, formas de pago y envíos.">
        <form onSubmit={duplicar} noValidate>
          {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
          <Campo id="copia" etiqueta="Nombre de la tienda nueva" defaultValue={`Copia de ${t.name}`.slice(0, 120)} error={errorDe(accion.problema, "name")} maxLength={120} autoComplete="off" required />
          <div className="pie">
            <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="btn principal" disabled={accion.ocupado}>{accion.ocupado ? "Duplicando…" : "Duplicar"}</button>
          </div>
        </form>
      </Hoja>

      <Hoja abierta={hoja === "archivar"} alCerrar={cerrar} titulo="¿Archivar esta tienda?" sub={`«${t.name}» dejará de aparecer entre las tiendas en uso y no se podrá cambiar.${t.status === "published" ? " También deja de verse en internet." : ""} No se borra nada: puedes recuperarla cuando quieras.`}>
        {general(accion.problema) ? <Alerta>{general(accion.problema)}</Alerta> : null}
        <div className="pie">
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="button" className="btn principal" onClick={archivar} disabled={accion.ocupado}>{accion.ocupado ? "Archivando…" : "Archivar"}</button>
        </div>
      </Hoja>
    </>
  );
}
