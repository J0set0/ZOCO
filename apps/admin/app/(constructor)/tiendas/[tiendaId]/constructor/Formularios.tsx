"use client";

// Lo que se puede cambiar de cada sección de la portada, y la pestaña de colores y letras.
import { ANIMACIONES, ANIMACIONES_DE_COSTUMBRE, BOTONES_DE_PLANTILLA, ESPACIADOS, falta, pestanasDe, formaDe, type Zona, LETRAS, letraSobre, TOPE_DE_PREGUNTAS, type Botones, type Estado, type EstiloDeBoton, type FormaDeBoton, type Plantilla, type Props, type Seccion } from "../../../../../componentes/aspecto";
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
            opciones={de(2, 12).map((n) => ({ valor: String(n), nombre: `${n} productos` }))} ayuda="Los agotados no salen. Con tres justos, van los tres en fila también en el móvil." />
          <Seleccion id={`${id}-recomendado`} etiqueta="Recomendar uno" value={String(p.recomendado > p.cantidad ? 0 : p.recomendado)} onChange={(x) => cambiar({ recomendado: Number(x.target.value) })} error={e("recomendado")}
            opciones={[{ valor: "0", nombre: "Ninguno" }, ...de(1, p.cantidad).map((n) => ({ valor: String(n), nombre: `El ${n}.º de la rejilla` }))]} ayuda="Sale destacado y con una etiqueta. Es tu recomendación: no digas que lo es de los clientes si no lo es." />
          {p.recomendado ? <Campo id={`${id}-etiqueta`} etiqueta="Etiqueta" value={p.etiqueta} onChange={(x) => cambiar({ etiqueta: x.target.value })} maxLength={24} autoComplete="off" placeholder="Recomendado" error={e("etiqueta")} /> : null}
        </>
      ) : null}

      {s.tipo === "comparador" || s.tipo === "visor" || s.tipo === "test" ? <p className="apagado cv-sola">Esta sección llega con una plantilla importada. Aquí puedes moverla, esconderla o quitarla; sus textos se cambian, de momento, importando la plantilla de nuevo.{s.tipo === "visor" ? " Las fotos de sus pestañas sí se ponen aquí." : ""}</p> : null}
      {s.tipo === "visor" ? pestanasDe(p).map((x, i) => (
        <FotoCampo key={i} tiendaId={tiendaId} etiqueta={`Foto de «${x.nombre}»`} valor={x.foto ?? null} sinFoto="Sin foto: en esta pestaña sale solo el texto." clase="portada" puedeSubir={puedeSubir} error={e("pestanas")}
          alCambiar={(foto) => cambiar({ talCual: { ...p.talCual, pestanas: pestanasDe(p).map((y, j) => (j === i ? { ...y, foto } : y)) } })} />
      )) : null}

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

/** La pestaña «Estilo»: el logo, los colores y las letras; cómo son los botones; y lo que se mueve en la tienda. */
export function Estilo({ tiendaId, estado: e, cambiar, plantilla: p, errores, puedeSubir, alTocarBotones, alProbar }: {
  tiendaId: string; estado: Estado; cambiar: (cambio: Partial<Estado>) => void; plantilla: Plantilla; errores: Record<string, string>; puedeSubir: boolean; alTocarBotones: () => void;
  alProbar: (zona: Zona, valor: string) => void;
}) {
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
      <Segmento etiqueta="Espaciado" valor={e.espaciado} opciones={ESPACIADOS} alCambiar={(espaciado) => cambiar({ espaciado })} ayuda="«Amplio» deja más aire entre secciones y entre el texto y los bordes." />
      <BotonesDeLaTienda estado={e} cambiar={cambiar} plantilla={p} errores={errores} alTocar={alTocarBotones} />
      <AnimacionesDeLaTienda estado={e} cambiar={cambiar} alProbar={alProbar} />
    </div>
  );
}

/**
 * Lo que se mueve en la tienda, zona por zona. Al elegir algo, la tienda de al lado enseña una muestra al momento (un botón que se
 * eleva, las secciones que vuelven a aparecer, la cesta que se abre). «Volver a lo de costumbre» lo deja como viene.
 */
function AnimacionesDeLaTienda({ estado: e, cambiar, alProbar }: { estado: Estado; cambiar: (cambio: Partial<Estado>) => void; alProbar: (zona: Zona, valor: string) => void }) {
  const a = e.animaciones;
  const poner = (zona: Zona, valor: string) => { cambiar({ animaciones: { ...a, [zona]: valor } }); alProbar(zona, valor); };
  const tocado = (Object.keys(ANIMACIONES) as Zona[]).some((z) => a[z] !== ANIMACIONES_DE_COSTUMBRE[z]);
  return (
    <fieldset className="cv-grupo">
      <legend>Animaciones</legend>
      <p className="ayuda cv-grupo-ayuda">Lo que se mueve en la tienda. Al elegir, la tienda de al lado te enseña una muestra. Quien tiene pedido «menos movimiento» en su móvil u ordenador no las ve.</p>
      <Segmento etiqueta="Botones" valor={a.botones} opciones={[...ANIMACIONES.botones]} alCambiar={(v) => poner("botones", v)} ayuda="Al pasar el ratón por encima; al pulsar se hunden un poco." />
      <Segmento etiqueta="Fotos de producto" valor={a.fotos} opciones={[...ANIMACIONES.fotos]} alCambiar={(v) => poner("fotos", v)} ayuda="Al pasar el ratón por un producto de una lista." />
      <Segmento etiqueta="Secciones al bajar" valor={a.secciones} opciones={[...ANIMACIONES.secciones]} alCambiar={(v) => poner("secciones", v)} ayuda="Cómo entra cada sección al llegar a ella." />
      <Seleccion id="cv-anim-cesta" etiqueta="Al añadir a la cesta" value={a.cesta} onChange={(x) => poner("cesta", x.target.value)} opciones={[...ANIMACIONES.cesta]}
        ayuda="La cesta se abre desde un lado con lo que se lleva y el botón de pagar." />
      {tocado ? <p className="cv-volver cv-volver-grupo"><button type="button" className="discreto" onClick={() => cambiar({ animaciones: ANIMACIONES_DE_COSTUMBRE })}>Volver a las animaciones de costumbre</button></p> : null}
    </fieldset>
  );
}

const FORMAS: { valor: FormaDeBoton; nombre: string }[] = [{ valor: "rectas", nombre: "Rectas" }, { valor: "redondeadas", nombre: "Redondas" }, { valor: "pildora", nombre: "Píldora" }];
const ESTILOS: { valor: EstiloDeBoton; nombre: string }[] = [{ valor: "relleno", nombre: "Relleno" }, { valor: "borde", nombre: "Solo borde" }];
const GROSORES: { valor: 1 | 2 | 3; nombre: string }[] = [{ valor: 1, nombre: "Fino" }, { valor: 2, nombre: "Medio" }, { valor: 3, nombre: "Grueso" }];
const MAYUSCULAS: { valor: "si" | "no"; nombre: string }[] = [{ valor: "si", nombre: "MAYÚSCULAS" }, { valor: "no", nombre: "Normal" }];

/**
 * Cómo son los botones de toda la tienda: sus esquinas, rellenos o solo con borde, el grosor y el color del borde, sus colores y
 * su letra. En cada cosa sale marcado lo que trae la plantilla; elegir eso mismo es «como en la plantilla» y no guarda nada.
 */
function BotonesDeLaTienda({ estado: e, cambiar, plantilla: p, errores, alTocar }: { estado: Estado; cambiar: (cambio: Partial<Estado>) => void; plantilla: Plantilla; errores: Record<string, string>; alTocar: () => void }) {
  // Al cambiar algo, la tienda de al lado baja hasta un botón si no hay ninguno a la vista (en el móvil, el de la portada queda debajo de la foto).
  const b = e.botones, poner = (cambio: Partial<Botones>) => { cambiar({ botones: { ...b, ...cambio } }); alTocar(); };
  const forma = formaDe(p), mayus = p.style.boton.mayusculas ? "si" : "no", conBorde = b.estilo === "borde";
  const tocado = JSON.stringify(b) !== JSON.stringify(BOTONES_DE_PLANTILLA);
  /** El color del botón y el de su letra se guardan juntos: al elegir el del botón, la letra se queda como estaba si se lee, y si no, blanca o casi negra. */
  const color = (fondo: string) => poner(fondo ? { fondo, texto: letraSobre(fondo, b.texto || p.style.boton.texto) } : { fondo: "", texto: "" });
  return (
    <fieldset className="cv-grupo">
      <legend>Botones</legend>
      <p className="ayuda cv-grupo-ayuda">Valen para todos los botones de la tienda: la portada, «Añadir a la cesta» y la compra.</p>
      <Segmento etiqueta="Esquinas" valor={b.forma || forma} opciones={FORMAS} alCambiar={(v) => poner({ forma: v === forma ? "" : v })} />
      <Segmento etiqueta="Estilo" valor={b.estilo || "relleno"} opciones={ESTILOS} alCambiar={(v) => poner({ estilo: v === "relleno" ? "" : v })} />
      {errores["botones.estilo"] ? <div className="err cv-err-grupo" role="alert">{errores["botones.estilo"]}</div> : null}
      <Segmento etiqueta="Grosor del borde" valor={b.grosor || 1} opciones={GROSORES} alCambiar={(v) => poner({ grosor: v === 1 ? 0 : v })}
        ayuda={conBorde || b.borde ? undefined : "Se nota con «Solo borde» o al elegir un color del borde."} />
      <ColorCampo id="cv-boton-fondo" etiqueta="Color del botón" valor={b.fondo} dePlantilla={p.style.boton.fondo} quitar={false} alCambiar={color} error={errores["botones.fondo"]}
        ayuda={conBorde ? "Con solo borde, es el color del borde y de la letra." : undefined} />
      {conBorde ? null : (
        <ColorCampo id="cv-boton-texto" etiqueta="Color de la letra del botón" valor={b.texto} dePlantilla={p.style.boton.texto} quitar={false} error={errores["botones.texto"]}
          alCambiar={(texto) => poner(texto ? { texto, fondo: b.fondo || p.style.boton.fondo } : { fondo: "", texto: "" })} />
      )}
      <ColorCampo id="cv-boton-borde" etiqueta="Color del borde" valor={b.borde} dePlantilla={b.fondo || p.style.boton.fondo} alCambiar={(borde) => poner({ borde })} error={errores["botones.borde"]}
        ayuda="Si no eliges ninguno, el borde lleva el color del botón." />
      <Segmento etiqueta="Letra" valor={b.mayusculas || mayus} opciones={MAYUSCULAS} alCambiar={(v) => poner({ mayusculas: v === mayus ? "" : v })} />
      {tocado ? <p className="cv-volver cv-volver-grupo"><button type="button" className="discreto" onClick={() => poner(BOTONES_DE_PLANTILLA)}>Volver a los botones de la plantilla</button></p> : null}
    </fieldset>
  );
}

