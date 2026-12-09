// Las secciones de la portada: la foto grande, la presentación, las categorías, los productos destacados y lo que promete la tienda.
import type { Categoria, Lista, Tienda } from "../../lib/api";
import { leer, leerCategorias } from "../../lib/api";
import { enlace, numero, pagina, texto, type Plantilla, type Seccion } from "../../lib/plantilla";
import { Foto } from "../Foto";
import { Icono } from "../Iconos";
import { Tarjeta } from "../Tarjeta";
import { euros, plazo, u } from "../../lib/textos";
import { Test, type PreguntaDeTest, type ResultadoDeTest } from "../cliente/Test";
import { Cuenta } from "../cliente/Cuenta";
import { miles } from "../../lib/miles";

export interface Contexto { t: Tienda; base: string; p: Plantilla }
/** «Transferencia bancaria o contra reembolso»: una lista de nombres dentro de una frase, en minúscula salvo el primero. */
export function enFrase(nombres: string[]): string {
  const todos = nombres.map((n, i) => (i ? n.charAt(0).toLowerCase() + n.slice(1) : n));
  // «A, B o C»: la «o» del final va en el idioma en el que se ve la tienda.
  return todos.length < 2 ? todos.join("") : u("{varios} o {ultimo}", { varios: todos.slice(0, -1).join(", "), ultimo: todos.at(-1)! });
}
const destacados = (t: Tienda, cantidad: number) => leer<Lista>(`/storefront/${t.id}/products?limit=${cantidad}&sort=destacados`);
const raices = (cs: Categoria[]) => cs.filter((c) => c.parentId === null && c.productCount > 0);

/** Una foto del tema por su número (las que sube la tienda para el logo, la portada o una sección). */
const fotoDelTema = (c: Contexto, id: unknown) => (typeof id === "string" ? c.t.theme?.images?.all?.[id] ?? null : null);

export async function Heroe({ s, c }: { s: Seccion; c: Contexto }) {
  // Sin foto elegida, sale la pieza más cara que quede, que en esta plantilla es la estrella.
  const [lista, categorias] = await Promise.all([leer<Lista>(`/storefront/${c.t.id}/products?limit=12&sort=precio_desc`), leerCategorias(c.t.id)]);
  const ajustes = c.t.theme?.tokens?.portada;
  // Lo puesto en la sección del constructor manda; si no, lo del apartado Aspecto; si no, lo de la plantilla.
  const portada = fotoDelTema(c, s.props.foto) ?? c.t.theme?.images?.hero ?? (lista?.data.find((p) => p.image && p.available) ?? lista?.data.find((p) => p.image))?.image ?? null;
  const etiqueta = raices(categorias).slice(0, 3).map((x) => x.name).join(" · ");
  const titular = texto(s.props, "titular") || ajustes?.titular || c.t.seo.title || c.t.name;
  const izquierda = texto(s.props, "lado") === "izquierda";
  return (
    <section className={[portada ? "heroe" : "heroe sin-foto-heroe", izquierda ? "foto-izquierda" : ""].filter(Boolean).join(" ")}>
      {portada ? <Foto foto={portada} nombre={titular} proporcion="var(--prop-heroe)" prioridad tamanos="100vw" /> : null}
      <div className="texto">
        {etiqueta ? <div className="versalitas">{etiqueta}</div> : null}
        <h1 className="serif">{titular}</h1>
        <a className="boton" href={enlace(c.base, texto(s.props, "to", "/coleccion"))}>{c.t.theme?.tokens?.inicio ? texto(s.props, "boton") || ajustes?.boton || u("Ver la colección") : ajustes?.boton ?? texto(s.props, "boton", u("Ver la colección"))}</a>
      </div>
    </section>
  );
}

export function Intro({ s, c }: { s: Seccion; c: Contexto }) {
  const presentacion = texto(s.props, "texto") || c.t.theme?.tokens?.intro || c.t.seo.description;
  if (!presentacion) return null;
  return <section className="intro"><p className="serif"><Negrita texto={presentacion} /></p></section>;
}

export async function Categorias({ s, c }: { s: Seccion; c: Contexto }) {
  const todas = raices(await leerCategorias(c.t.id)).slice(0, numero(s.props, "cantidad", 3));
  if (todas.length < 2) return null; // con una sola categoría, la rejilla de productos ya lo dice todo
  const fotos = await Promise.all(todas.map((x) => leer<Lista>(`/storefront/${c.t.id}/products?limit=4&category=${x.slug}`)));
  return (
    <section className="contenedor seccion">
      <div className={`categorias n${todas.length}`}>
        {todas.map((x, i) => (
          <a key={x.id} className="categoria" href={`${c.base}/coleccion/${x.slug}`}>
            <Foto foto={fotos[i]?.data.find((p) => p.image)?.image ?? null} nombre={x.name} proporcion="1 / 1" tamanos="(min-width: 760px) 33vw, 100vw" />
            <b>{x.name}<Icono n="flecha" tam={20} /></b>
          </a>
        ))}
      </div>
    </section>
  );
}

/** Un texto de la portada tal como lo trae la plantilla, para lo que el constructor visual no deja cambiar (así no cambia al usarlo). */
const deLaPlantilla = (c: Contexto, tipo: string, clave: string): string => texto(pagina(c.p, "inicio").sections.find((x) => x.type === tipo)?.props ?? {}, clave);

export async function Rejilla({ s, c }: { s: Seccion; c: Contexto }) {
  // Lo agotado no se destaca: se piden de más y se enseñan los primeros que quedan.
  // Con una categoría elegida en el constructor, los de esa categoría; si no, los destacados de la tienda.
  const cantidad = numero(s.props, "cantidad", 4), categoria = texto(s.props, "categoria");
  const lista = categoria ? await leer<Lista>(`/storefront/${c.t.id}/products?limit=${Math.min(cantidad * 3, 48)}&category=${encodeURIComponent(categoria)}`) : await destacados(c.t, cantidad * 3);
  const quedan = lista?.data.filter((p) => p.available).slice(0, cantidad) ?? [];
  if (!quedan.length) return null;
  const titulo = texto(s.props, "titulo") || u("Lo más querido");
  const columnas = numero(s.props, "columnas", cantidad % 3 === 0 && cantidad < 8 ? 3 : 4);
  // Cuál se recomienda (el primero, el segundo…) y con qué palabra. Con tres justos, van los tres en fila también en el móvil.
  const recomendado = numero(s.props, "recomendado", 0), etiqueta = texto(s.props, "etiqueta") || u("Recomendado");
  return (
    <section className="contenedor seccion" aria-labelledby={`t-${s.id}`}>
      <div className="titulo-sec"><h2 className="serif" id={`t-${s.id}`}>{titulo}</h2><a className="subrayado" href={`${c.base}/coleccion${categoria ? `/${categoria}` : ""}`}>{texto(s.props, "enlace") || deLaPlantilla(c, "rejilla-productos", "enlace") || u("Ver todo")}</a></div>
      <div className={`rejilla c${columnas}${quedan.length === 3 ? " tres" : ""}`}>{quedan.map((p, i) => <Tarjeta key={p.id} p={p} base={c.base} etiqueta={i + 1 === recomendado ? etiqueta : null} />)}</div>
    </section>
  );
}

/** Lo que la tienda promete y puede cumplir: cuándo llega, desde cuánto no se paga el envío, cómo se paga y cómo contactar. */
export function Promesa({ s, c }: { s: Seccion; c: Contexto }) {
  const { t } = c, envio = t.shipping, cuando = envio ? plazo(envio.minDays, envio.maxDays) : null;
  const piezas = [
    envio ? { icono: "camion", titulo: cuando ? u("Lo recibes {cuando}", { cuando }) : u("Enviamos a casa"), detalle: envio.freeOver ? (Number(envio.freeOver) === 0 ? u("El envío es gratis.") : u("El envío es gratis desde {importe}.", { importe: euros(envio.freeOver, t.currency) })) : (t.shipsTo.length === 1 && t.shipsTo[0] === "ES" ? u("Enviamos a toda España.") : u("Enviamos a {n} países.", { n: t.shipsTo.length })) } : null,
    t.paymentMethods.length ? { icono: "pago", titulo: u("Cómo pagar"), detalle: `${enFrase(t.paymentMethods.map((f) => f.name))}.` } : null,
    t.contact.email ? { icono: "correo", titulo: u("Estamos para ayudarte"), detalle: t.contact.email } : null,
  ].filter((x) => x !== null);
  if (!piezas.length) return null;
  return (
    <section className="contenedor seccion" aria-label={texto(s.props, "titulo", u("Comprar aquí"))}>
      <ul className="promesa">{piezas.map((p) => <li key={p.titulo}><Icono n={p.icono} tam={26} /><b>{p.titulo}</b><span>{p.detalle}</span></li>)}</ul>
    </section>
  );
}

/** Un texto escrito por la tienda: párrafos separados por una línea en blanco. Siempre como texto, nunca como código. */
function Parrafos({ texto: t }: { texto: string }) {
  return <>{t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p, i) => <p key={i}><Negrita texto={p} /></p>)}</>;
}
/** Lo escrito entre dos asteriscos dobles (**así**) sale en negrita. Es lo único que se entiende: sigue siendo texto, nunca código. */
export function Negrita({ texto: t }: { texto: string }) {
  const trozos = t.split(/\*\*([^*\n]+?)\*\*/);
  return <>{trozos.map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : x))}</>;
}
/** Un botón de una sección: lleva a una página de la tienda o a una dirección de fuera (que se abre aparte). */
function BotonDeSeccion({ s, c }: { s: Seccion; c: Contexto }) {
  const boton = texto(s.props, "boton"), destino = texto(s.props, "enlace");
  if (!boton || !destino) return null;
  const fuera = destino.startsWith("https://");
  return <a className="boton" href={fuera ? destino : enlace(c.base, destino)} {...(fuera ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{boton}</a>;
}

/** Un apartado con su título, su texto y, si quiere, una foto al lado y un botón (por ejemplo, «Nuestro taller»). */
export function TextoYFoto({ s, c }: { s: Seccion; c: Contexto }) {
  const titulo = texto(s.props, "titulo"), cuerpo = texto(s.props, "texto"), foto = fotoDelTema(c, s.props.foto);
  if (!titulo || !cuerpo) return null;
  return (
    <section className={["contenedor seccion texto-y-foto", foto ? "con-foto" : "", texto(s.props, "lado") === "izquierda" ? "foto-izquierda" : ""].filter(Boolean).join(" ")} aria-labelledby={`t-${s.id}`}>
      {foto ? <Foto foto={foto} nombre={titulo} proporcion="4 / 3" tamanos="(min-width: 760px) 50vw, 100vw" /> : null}
      <div className="texto"><h2 className="serif" id={`t-${s.id}`}>{titulo}</h2><Parrafos texto={cuerpo} /><BotonDeSeccion s={s} c={c} /></div>
    </section>
  );
}

/** Una foto a lo ancho con su título encima, para anunciar algo (una colección, una temporada). */
export function Banner({ s, c }: { s: Seccion; c: Contexto }) {
  const titulo = texto(s.props, "titulo"), foto = fotoDelTema(c, s.props.foto);
  if (!titulo || !foto) return null;
  return (
    <section className="banner" aria-labelledby={`t-${s.id}`}>
      <Foto foto={foto} nombre={titulo} proporcion="var(--prop-banner)" tamanos="100vw" />
      <div className="sobre"><h2 className="serif" id={`t-${s.id}`}>{titulo}</h2>{texto(s.props, "texto") ? <p>{texto(s.props, "texto")}</p> : null}<BotonDeSeccion s={s} c={c} /></div>
    </section>
  );
}

/** Preguntas frecuentes, escritas por la tienda. Se abren de una en una, sin código: con el desplegable del navegador. */
export function Preguntas({ s }: { s: Seccion; c: Contexto }) {
  const lista = (Array.isArray(s.props.lista) ? s.props.lista : []).filter((x): x is { pregunta: string; respuesta: string } =>
    Boolean(x) && typeof x === "object" && typeof (x as { pregunta?: unknown }).pregunta === "string" && typeof (x as { respuesta?: unknown }).respuesta === "string");
  if (!lista.length) return null;
  return (
    <section className="contenedor seccion preguntas" aria-labelledby={`t-${s.id}`}>
      <h2 className="serif" id={`t-${s.id}`}>{texto(s.props, "titulo") || u("Preguntas frecuentes")}</h2>
      {lista.map((x, i) => <details key={i}><summary>{x.pregunta}<Icono n="mas" tam={18} /></summary><Parrafos texto={x.respuesta} /></details>)}
    </section>
  );
}

// ───────────── Las secciones que se tocan ─────────────
const esTexto = (x: unknown): x is string => typeof x === "string" && x.trim() !== "";
const objetos = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter((y): y is Record<string, unknown> => Boolean(y) && typeof y === "object") : []);

/**
 * Unas pocas cifras grandes, cada una con su rótulo y una barra debajo. Al llegar a ellas cuentan desde cero y la barra se llena;
 * sin código en el navegador se ven ya puestas.
 */
export function Cifras({ s }: { s: Seccion; c: Contexto }) {
  const lista = objetos(s.props.lista).filter((x) => typeof x.numero === "number" && Number.isFinite(x.numero) && x.numero >= 0 && esTexto(x.texto)).slice(0, 4);
  if (lista.length < 2) return null;
  const titulo = texto(s.props, "titulo");
  return (
    <section className={`contenedor seccion cifras n${lista.length}`} aria-labelledby={titulo ? `t-${s.id}` : undefined}>
      {titulo ? <h2 className="serif" id={`t-${s.id}`}>{titulo}</h2> : null}
      <ul>
        {lista.map((x, i) => (
          <li key={i}>
            <span className="cifra serif num" data-cuenta={Math.trunc(x.numero as number)}>{miles(x.numero as number)}</span>
            <span className="cifra-barra" aria-hidden="true"><i /></span>
            <span className="cifra-texto"><Negrita texto={x.texto as string} /></span>
          </li>
        ))}
      </ul>
      <Cuenta />
    </section>
  );
}

/**
 * Comparar de dos a cuatro opciones fila a fila. En pantalla ancha es una tabla con todas; en el móvil se ve una opción cada vez y
 * se cambia tocando su nombre. No lleva código en el navegador: lo hacen unos botones de radio y el CSS.
 */
export function Comparador({ s, c }: { s: Seccion; c: Contexto }) {
  const columnas = (Array.isArray(s.props.columnas) ? s.props.columnas : []).filter(esTexto).slice(0, 4);
  const filas = objetos(s.props.filas).filter((f) => esTexto(f.nombre) && Array.isArray(f.valores) && f.valores.length === columnas.length).slice(0, 16);
  if (columnas.length < 2 || !filas.length) return null;
  const destacada = Math.min(numero(s.props, "destacada", 0), columnas.length), etiqueta = texto(s.props, "etiqueta") || u("Recomendado");
  const grupo = `comp-${s.id}`;
  return (
    <section className="contenedor seccion comparador" aria-labelledby={`t-${s.id}`}>
      <h2 className="serif" id={`t-${s.id}`}>{texto(s.props, "titulo") || u("Compara las opciones")}</h2>
      <div className={`comp n${columnas.length}`}>
        {columnas.map((nombre, i) => <input key={i} className="comp-radio" type="radio" name={grupo} id={`${grupo}-${i}`} defaultChecked={i === (destacada ? destacada - 1 : 0)} aria-label={nombre} />)}
        <div className="comp-pestanas">{columnas.map((nombre, i) => <label key={i} htmlFor={`${grupo}-${i}`}>{nombre}</label>)}</div>
        <table>
          <thead><tr><th scope="col"><span className="oculto">{u("Qué incluye")}</span></th>
            {columnas.map((nombre, i) => <th key={i} scope="col" className={`k${i + 1}${i + 1 === destacada ? " destacada" : ""}`}>{i + 1 === destacada ? <span className="recomendado">{etiqueta}</span> : null}{nombre}</th>)}</tr></thead>
          <tbody>
            {filas.map((f, n) => (
              <tr key={n}><th scope="row">{f.nombre as string}</th>
                {(f.valores as unknown[]).map((v, i) => <td key={i} className={`k${i + 1}${i + 1 === destacada ? " destacada" : ""}${v === true ? " si" : " no"}`}>{v === true ? <><Icono n="ok" tam={20} /><span className="oculto">{u("Sí")}</span></> : <><span aria-hidden="true">—</span><span className="oculto">{u("No")}</span></>}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <BotonDeSeccion s={s} c={c} />
    </section>
  );
}

/** El producto por pestañas: al tocar una, cambian la foto y su texto. Tampoco lleva código en el navegador. */
export function Visor({ s, c }: { s: Seccion; c: Contexto }) {
  const pestanas = objetos(s.props.pestanas).filter((p) => esTexto(p.nombre) && esTexto(p.texto)).slice(0, 8);
  if (pestanas.length < 2) return null;
  const grupo = `visor-${s.id}`;
  return (
    <section className="contenedor seccion visor" aria-labelledby={`t-${s.id}`}>
      <h2 className="serif" id={`t-${s.id}`}>{texto(s.props, "titulo") || u("Míralo por dentro")}</h2>
      <div className="visor-caja">
        {pestanas.map((p, i) => <input key={i} className="visor-radio" type="radio" name={grupo} id={`${grupo}-${i}`} defaultChecked={i === 0} aria-label={p.nombre as string} />)}
        <div className="visor-pestanas">{pestanas.map((p, i) => <label key={i} htmlFor={`${grupo}-${i}`}>{p.nombre as string}</label>)}</div>
        <div className="visor-paneles">
          {pestanas.map((p, i) => {
            const foto = fotoDelTema(c, p.foto), titulo = esTexto(p.titulo) ? p.titulo : (p.nombre as string);
            return (
              <div key={i} className={foto ? "visor-panel con-foto" : "visor-panel"}>
                {foto ? <Foto foto={foto} nombre={titulo} proporcion="4 / 3" tamanos="(min-width: 760px) 55vw, 100vw" /> : null}
                <div className="texto"><h3 className="serif">{titulo}</h3><Parrafos texto={p.texto as string} /></div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** Un test corto que recomienda una opción. Lo que se pregunta y lo que se recomienda lo escribe la tienda; aquí solo se comprueba su forma. */
export function TestDeSeccion({ s, c }: { s: Seccion; c: Contexto }) {
  const resultados: ResultadoDeTest[] = objetos(s.props.resultados).filter((r) => esTexto(r.nombre) && esTexto(r.texto)).slice(0, 4).map((r) => {
    const destino = esTexto(r.enlace) ? r.enlace : "", fuera = destino.startsWith("https://");
    return { nombre: r.nombre as string, texto: r.texto as string, boton: esTexto(r.boton) && destino ? r.boton : null, enlace: destino ? (fuera ? destino : enlace(c.base, destino)) : null, fuera };
  });
  const preguntas: PreguntaDeTest[] = objetos(s.props.preguntas).filter((q) => esTexto(q.pregunta)).slice(0, 5).map((q) => ({ pregunta: q.pregunta as string,
    respuestas: objetos(q.respuestas).filter((r) => esTexto(r.texto) && typeof r.resultado === "number" && r.resultado >= 1 && r.resultado <= resultados.length).slice(0, 4).map((r) => ({ texto: r.texto as string, resultado: r.resultado as number })) }))
    .filter((q) => q.respuestas.length >= 2);
  if (resultados.length < 2 || !preguntas.length) return null;
  return (
    <section className="contenedor seccion test" aria-labelledby={`t-${s.id}`}>
      <h2 className="serif" id={`t-${s.id}`}>{texto(s.props, "titulo") || u("¿Cuál te conviene?")}</h2>
      <Test preguntas={preguntas} resultados={resultados} />
    </section>
  );
}
