"use client";

// Lo que se puede cambiar de cada sección de la portada, y la pestaña de colores y letras.
import { falta, LETRAS, TOPE_DE_PREGUNTAS, type Estado, type Plantilla, type Props, type Seccion } from "../../../../../componentes/aspecto";
import { Icono } from "../../../../../componentes/Icono";
import { Alerta, Area, Campo, Seleccion } from "../../../../../componentes/piezas";
import { BotonCampos, ColorCampo, FotoCampo, Segmento, type Destino } from "./Campos";

export interface Categoria { name: string; slug: string }
const LADOS = [{ valor: "izquierda" as const, nombre: "Izquierda" }, { valor: "derecha" as const, nombre: "Derecha" }];
const de = (min: number, max: number) => Array.from({ length: max - min + 1 }, (_, i) => min + i);

/** Por qué una sección no se ve ahora mismo en la tienda aunque esté puesta. */
function porQueNoSeVe(s: Seccion): string | null {
  switch (s.tipo) {
    case "intro": return "Ahora no se ve: escribe aquí un texto, o pon la descripción de la tienda en su apartado General.";
    case "categorias": return "Ahora no se ve: hacen falta al menos dos categorías principales con productos a la venta.";
    case "rejilla-productos": return s.props.categoria ? "Ahora no se ve: no hay productos a la venta en esa categoría." : "Ahora no se ve: la tienda no tiene productos a la venta.";
    case "promesa": return "Ahora no se ve: sale cuando la tienda tiene envíos, formas de pago o un correo de contacto.";
    default: return null;
  }
}

export function FormularioDeSeccion({ tiendaId, s, cambiar, errores, vacia, categorias, destinos, puedeSubir }: {
  tiendaId: string; s: Seccion; cambiar: (cambio: Partial<Props>) => void; errores: Record<string, string>; vacia: boolean; categorias: Categoria[]; destinos: Destino[]; puedeSubir: boolean;
}) {
  const p = s.props, id = `s-${s.id}`, e = (campo: string) => errores[`${s.id}.${campo}`];
  const pendiente = falta(s), noSeVe = vacia && s.visible && pendiente.length === 0 ? porQueNoSeVe(s) : null;
  const foto = (etiqueta: string, sinFoto: string, obligatoria = false) => <FotoCampo tiendaId={tiendaId} etiqueta={etiqueta} valor={p.foto} alCambiar={(foto) => cambiar({ foto })} sinFoto={sinFoto} clase="portada" puedeSubir={puedeSubir} obligatoria={obligatoria} error={e("foto")} />;
  const boton = <BotonCampos id={id} boton={p.boton} enlace={p.enlace} destinos={destinos} alCambiar={cambiar} error={e("enlace") ?? e("boton")} />;
  return (
    <>
      {pendiente.length ? <Alerta tono="aviso">{`Sin terminar: falta ${pendiente.join(" y ")}. Hasta entonces no se guarda ni sale en la tienda.`}</Alerta> : null}
      {!s.visible ? <Alerta tono="info">Está oculta: no sale en la tienda hasta que la enseñes con el ojo.</Alerta> : null}
      {noSeVe ? <Alerta tono="info">{noSeVe}</Alerta> : null}

      {s.tipo === "heroe" ? (
        <>
          <Campo id={`${id}-titular`} etiqueta="Titular" value={p.titular} onChange={(x) => cambiar({ titular: x.target.value })} maxLength={80} autoComplete="off" error={e("titular")} ayuda="Si lo dejas vacío, sale el título de la tienda." />
          <Campo id={`${id}-boton`} etiqueta="Texto del botón" value={p.boton} onChange={(x) => cambiar({ boton: x.target.value })} maxLength={30} autoComplete="off" error={e("boton")} ayuda="Lleva a toda la colección." />
          {foto("Foto", "Sin foto propia: sale la de la pieza más cara que quede.")}
          <Segmento etiqueta="Foto a la" valor={p.lado} opciones={LADOS} alCambiar={(lado) => cambiar({ lado })} />
        </>
      ) : null}

      {s.tipo === "intro" ? <Area id={`${id}-texto`} etiqueta="Texto" value={p.texto} onChange={(x) => cambiar({ texto: x.target.value })} maxLength={300} rows={4} error={e("texto")}
        ayuda="Una o dos frases bajo la portada. Si lo dejas vacío, sale la descripción de la tienda." /> : null}

      {s.tipo === "categorias" ? <Segmento etiqueta="Cuántas categorías" valor={p.cantidad} opciones={de(2, 6).map((n) => ({ valor: n, nombre: String(n) }))} alCambiar={(cantidad) => cambiar({ cantidad })} /> : null}

      {s.tipo === "rejilla-productos" ? (
        <>
          <Campo id={`${id}-titulo`} etiqueta="Título" value={p.titulo} onChange={(x) => cambiar({ titulo: x.target.value })} maxLength={60} autoComplete="off" error={e("titulo")} />
          <Seleccion id={`${id}-categoria`} etiqueta="Qué productos" value={p.categoria} onChange={(x) => cambiar({ categoria: x.target.value })} error={e("categoria")}
            opciones={[{ valor: "", nombre: "Los destacados de la tienda" }, ...categorias.map((c) => ({ valor: c.slug, nombre: `Los de «${c.name}»` })),
              ...(p.categoria && !categorias.some((c) => c.slug === p.categoria) ? [{ valor: p.categoria, nombre: "Una categoría que ya no existe" }] : [])]} />
          <Seleccion id={`${id}-cantidad`} etiqueta="Cuántos" value={String(p.cantidad)} onChange={(x) => cambiar({ cantidad: Number(x.target.value) })} error={e("cantidad")}
            opciones={de(2, 12).map((n) => ({ valor: String(n), nombre: `${n} productos` }))} ayuda="Los agotados no salen." />
        </>
      ) : null}

      {s.tipo === "promesa" ? <p className="apagado cv-sola">Se rellena sola con lo que tiene puesto la tienda: cuándo llega el pedido y desde cuánto es gratis el envío, cómo se paga y el correo de contacto.</p> : null}

      {s.tipo === "texto-y-foto" ? (
        <>
          <Campo id={`${id}-titulo`} etiqueta="Título" value={p.titulo} onChange={(x) => cambiar({ titulo: x.target.value })} maxLength={80} autoComplete="off" error={e("titulo")} />
          <Area id={`${id}-texto`} etiqueta="Texto" value={p.texto} onChange={(x) => cambiar({ texto: x.target.value })} maxLength={1500} rows={6} error={e("texto")} ayuda="Deja una línea en blanco para separar párrafos." />
          {foto("Foto", "Sin foto: el texto ocupa todo el ancho.")}
          {p.foto ? <Segmento etiqueta="Foto a la" valor={p.lado} opciones={LADOS} alCambiar={(lado) => cambiar({ lado })} /> : null}
          {boton}
        </>
      ) : null}

      {s.tipo === "banner" ? (
        <>
          <Campo id={`${id}-titulo`} etiqueta="Título" value={p.titulo} onChange={(x) => cambiar({ titulo: x.target.value })} maxLength={80} autoComplete="off" error={e("titulo")} />
          <Campo id={`${id}-texto`} etiqueta="Texto" value={p.texto} onChange={(x) => cambiar({ texto: x.target.value })} maxLength={200} autoComplete="off" error={e("texto")} ayuda="Una frase bajo el título. Puede quedarse vacío." />
          {foto("Foto", "Elige una foto ancha: ocupa todo el ancho de la tienda.", true)}
          {boton}
        </>
      ) : null}

      {s.tipo === "preguntas" ? (
        <>
          <Campo id={`${id}-titulo`} etiqueta="Título" value={p.titulo} onChange={(x) => cambiar({ titulo: x.target.value })} maxLength={80} autoComplete="off" placeholder="Preguntas frecuentes" error={e("titulo")} />
          {e("lista") ? <Alerta>{e("lista")}</Alerta> : null}
          <ol className="cv-preguntas">
            {p.lista.map((x, i) => (
              <li key={i}>
                <Campo id={`${id}-p${i}`} etiqueta={`Pregunta ${i + 1}`} value={x.pregunta} maxLength={160} autoComplete="off"
                  onChange={(ev) => cambiar({ lista: p.lista.map((y, j) => (j === i ? { ...y, pregunta: ev.target.value } : y)) })} />
                <Area id={`${id}-r${i}`} etiqueta="Respuesta" value={x.respuesta} maxLength={1000} rows={3}
                  onChange={(ev) => cambiar({ lista: p.lista.map((y, j) => (j === i ? { ...y, respuesta: ev.target.value } : y)) })} />
                {(x.pregunta.trim() === "") !== (x.respuesta.trim() === "") ? <p className="mini apagado">Hasta que tenga pregunta y respuesta no se guarda.</p> : null}
                {p.lista.length > 1 ? <button type="button" className="discreto" onClick={() => cambiar({ lista: p.lista.filter((_, j) => j !== i) })}>{`Quitar la pregunta ${i + 1}`}</button> : null}
              </li>
            ))}
          </ol>
          {p.lista.length < TOPE_DE_PREGUNTAS ? <button type="button" className="btn mini" onClick={() => cambiar({ lista: [...p.lista, { pregunta: "", respuesta: "" }] })}><Icono n="mas" />Añadir pregunta</button> : null}
        </>
      ) : null}
    </>
  );
}

/** La pestaña «Colores y letras»: el logo, el color de acento, el fondo y el texto, y las letras de títulos y texto. */
export function Estilo({ tiendaId, estado: e, cambiar, plantilla: p, errores, puedeSubir }: { tiendaId: string; estado: Estado; cambiar: (cambio: Partial<Estado>) => void; plantilla: Plantilla; errores: Record<string, string>; puedeSubir: boolean }) {
  const letras = (deLaPlantilla: string) => [{ valor: "", nombre: `La de la plantilla (${deLaPlantilla})` }, ...LETRAS.map((l) => ({ valor: l, nombre: l }))];
  return (
    <div className="cv-estilo">
      <FotoCampo tiendaId={tiendaId} etiqueta="Logo" valor={e.logo} alCambiar={(logo) => cambiar({ logo })} sinFoto="Sin logo: arriba sale el nombre de la tienda." clase="logo" puedeSubir={puedeSubir} error={errores.logo} />
      <ColorCampo id="cv-acento" etiqueta="Color de acento" valor={e.acento} dePlantilla={p.style.acento} alCambiar={(acento) => cambiar({ acento })} error={errores.acento}
        ayuda="Para los precios, los avisos y lo que se toca. Tiene que leerse bien con letra blanca encima." />
      {/* El fondo y el texto van juntos: al elegir uno, el otro parte del de la plantilla, para que siempre se lea. */}
      <ColorCampo id="cv-fondo" etiqueta="Color del fondo" valor={e.fondo} dePlantilla={p.style.fondo} quitar={false} error={errores["colores.fondo"]}
        alCambiar={(fondo) => cambiar(fondo ? { fondo, texto: e.texto || p.style.texto } : { fondo: "", texto: "" })} />
      <ColorCampo id="cv-texto" etiqueta="Color del texto" valor={e.texto} dePlantilla={p.style.texto} quitar={false} error={errores["colores.texto"] ?? errores.colores}
        alCambiar={(texto) => cambiar(texto ? { texto, fondo: e.fondo || p.style.fondo } : { fondo: "", texto: "" })} ayuda="Las tarjetas, las líneas y los textos apagados salen de estos dos." />
      {e.fondo || e.texto ? <p className="cv-volver"><button type="button" className="discreto" onClick={() => cambiar({ fondo: "", texto: "" })}>Volver al fondo y al texto de la plantilla</button></p> : null}
      <Seleccion id="cv-titulos" etiqueta="Letra de los títulos" value={e.titulos} onChange={(x) => cambiar({ titulos: x.target.value })} opciones={letras(p.style.titulos)} error={errores["letras.titulos"]} />
      <Seleccion id="cv-letra" etiqueta="Letra del texto" value={e.letra} onChange={(x) => cambiar({ letra: x.target.value })} opciones={letras(p.style.letra)} error={errores["letras.texto"]} />
    </div>
  );
}

