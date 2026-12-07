import type { Metadata } from "next";
import Link from "next/link";
import type { Plantilla } from "../../../componentes/aspecto";
import { Muestra, type PlantillaMia } from "../../../componentes/biblioteca";
import { Icono } from "../../../componentes/Icono";
import { Alerta, Cabecera, Pildora, SinPermiso, Tarjeta, Vacio } from "../../../componentes/piezas";
import type { Tienda } from "../../../componentes/tiendas";
import { leerDatos, leerSesion } from "../../servidor";
import { ImportarPlantilla } from "./ImportarPlantilla";
import { NuevaPlantilla } from "./NuevaPlantilla";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Plantillas" };

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** La biblioteca de plantillas de la organización: las propias, con dónde se usa cada una, y las ocho de serie de las que parten. */
export default async function Plantillas() {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("tiendas.ver")) return <><Cabecera titulo="Plantillas" /><SinPermiso /></>;
  const [biblioteca, deSerie, tiendas] = await Promise.all([
    leerDatos<{ data: PlantillaMia[]; canManage: boolean }>("/library/templates"), leerDatos<{ data: Plantilla[] }>("/templates"), leerDatos<{ data: Tienda[] }>("/stores?limit=100"),
  ]);
  if (!biblioteca) return <><Cabecera titulo="Plantillas" /><Alerta>No se ha podido leer la biblioteca. Vuelve a intentarlo dentro de un momento.</Alerta></>;
  const mias = biblioteca.data, series = deSerie?.data ?? [], vivas = (tiendas?.data ?? []).filter((t) => t.status !== "archived");
  const puedo = biblioteca.canManage;
  const deSerieCortas = series.map((p) => ({ key: p.key, name: p.name }));
  const nueva = puedo ? <><ImportarPlantilla series={deSerieCortas} /><NuevaPlantilla tiendas={vivas.map((t) => ({ id: t.id, name: t.name }))} series={deSerieCortas} /></> : null;

  return (
    <>
      <Cabecera titulo="Plantillas" sub="Guarda con nombre el aspecto de una tienda y úsalo en las demás.">{nueva}</Cabecera>

      <Tarjeta titulo="Tus plantillas" accion={mias.length > 0 ? <span className="apagado mini">{plural(mias.length, "plantilla", "plantillas")}</span> : undefined}>
        {mias.length === 0 ? (
          <Vacio titulo="Tu biblioteca está vacía" icono="plantilla">
            {puedo
              ? "Cuando una tienda te guste cómo ha quedado, guarda aquí su aspecto: colores, letras, botones y portada. Después lo pones en cualquier otra con un toque. También puedes importar un tema de Shopify o una web."
              : "Aquí aparecerán las plantillas que guarde quien administra la organización, para usarlas en tu tienda."}
          </Vacio>
        ) : (
          <ul className="elecciones">
            {mias.map((p) => {
              const activas = p.usedIn.filter((u) => u.isActive).length;
              return (
                <li key={p.id} className="eleccion">
                  <Muestra estilo={p.style} nombre={p.name} />
                  <div className="txt">
                    <div className="titulo"><b>{p.name}</b>{activas > 0 ? <Pildora tono="bien" punto>{plural(activas, "tienda la enseña", "tiendas la enseñan")}</Pildora> : null}</div>
                    <span>{p.origin === "imported" && p.source ? `${p.source} · ` : p.origin === "ai" ? "Preparada por la IA · " : ""}Parte de «{p.baseName}» · versión {p.version}{p.usedIn.length > activas ? ` · guardada en ${plural(p.usedIn.length - activas, "tienda", "tiendas")}` : ""}</span>
                  </div>
                  <Link prefetch={false} className="btn mini" href={`/plantillas/${p.id}`}><Icono n="plantilla" />Abrir</Link>
                </li>
              );
            })}
          </ul>
        )}
      </Tarjeta>

      <div className="bloque">
        <Tarjeta titulo="De serie">
          <p className="apagado" style={{ marginBottom: "var(--e4)" }}>
            Las ocho plantillas que trae ZOCO. Cada tienda elige la suya en su apartado «Aspecto», y todas tus plantillas parten de una de estas.
          </p>
          <ul className="elecciones">
            {series.map((p) => (
              <li key={p.key} className="eleccion">
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura fija del propio panel */}
                <img src={`/plantillas/${p.key}.jpg`} alt={`Así se ve una tienda con «${p.name}»`} width={640} height={400} loading="lazy" />
                <div className="txt">
                  <div className="titulo"><b>{p.name}</b></div>
                  <span>{p.description}</span>
                </div>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </div>
    </>
  );
}
