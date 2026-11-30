import Link from "next/link";
import { leerEstado, type Estado } from "../estado";
import { Icono } from "../../componentes/Icono";
import { Cabecera, Cifra, Fila, Pildora, Tarjeta, Vacio } from "../../componentes/piezas";
import { ESTADOS, nombreDePais, TIPOS, type Tienda } from "../../componentes/tiendas";
import { leerDatos, leerSesion } from "../servidor";

export const dynamic = "force-dynamic";

function PildoraEstado({ estado }: { estado: Estado }) {
  return <Pildora tono={estado === "bien" ? "bien" : "error"}>{estado === "bien" ? "Funciona" : "No responde"}</Pildora>;
}

export default async function Inicio() {
  const [e, s] = await Promise.all([leerEstado(), leerSesion()]);
  const permisos = s.estado === "dentro" ? s.sesion.permissions : [];
  const tiendas = permisos.includes("tiendas.ver") ? ((await leerDatos<{ data: Tienda[] }>("/stores?limit=100"))?.data ?? []) : [];
  const puedeCrear = permisos.includes("tiendas.gestionar") && s.estado === "dentro" && s.sesion.storeId === null;
  const crear = puedeCrear ? <Link prefetch={false} className="btn principal" href="/tiendas/nueva"><Icono n="mas" />Crear tienda</Link> : null;
  return (
    <>
      <Cabecera titulo="👋 Hola" sub="Aquí tendrás el rendimiento de todas tus tiendas." />

      <div className="rejilla cifras">
        <Cifra icono="euro" etiqueta="Ventas totales" valor="—" nota="Llegará con la analítica" />
        <Cifra icono="carro" etiqueta="Pedidos" valor="—" nota="Llegará con la analítica" />
        <Cifra icono="tendencia" etiqueta="Tasa de conversión" valor="—" nota="Llegará con la analítica" />
        <Cifra icono="tienda" etiqueta="Tiendas publicadas" valor={String(tiendas.filter((t) => t.status === "published").length)} nota={`(de ${tiendas.length})`} />
      </div>

      <div className="rejilla dos mitad" style={{ marginTop: "var(--e4)" }}>
        <Tarjeta titulo="Ventas por tienda">
          <Vacio titulo="Aún no hay ventas que enseñar">Cuando tengas una tienda publicada, aquí verás su evolución día a día.</Vacio>
        </Tarjeta>

        <Tarjeta titulo="Estado de los servicios">
          <ul className="lista plana">
            <Fila plana titulo="API" detalle="El motor de la plataforma" derecha={<PildoraEstado estado={e.api} />} />
            <Fila plana titulo="Base de datos" detalle="Tiendas, productos y pedidos" derecha={<PildoraEstado estado={e.baseDeDatos} />} />
            <Fila plana titulo="Colas de tareas" detalle="Trabajos en segundo plano" derecha={<PildoraEstado estado={e.colas} />} />
          </ul>
          <p className="mini apagado" style={{ marginTop: "var(--e3)" }}>
            {e.version ? `Versión ${e.version}` : "La API no responde: arráncala con «pnpm arrancar»."}
          </p>
        </Tarjeta>
      </div>

      <div className="bloque">
        <Tarjeta titulo={`Mis tiendas (${tiendas.length})`} accion={tiendas.length > 0 ? crear : undefined}>
          {tiendas.length === 0 ? (
            <Vacio titulo="Aún no tienes tiendas" icono="tienda" accion={crear}>Crea la primera: eliges si vende productos físicos, digitales o los dos, y ZOCO la deja preparada.</Vacio>
          ) : (
            <div className="lista">
              {tiendas.slice(0, 6).map((t) => (
                <Link prefetch={false} key={t.id} className="fila" href={`/tiendas/${t.id}`}>
                  <span className="ic-l"><Icono n={TIPOS[t.kind].icono} /></span>
                  <div className="txt"><b>{t.name}</b><span>{TIPOS[t.kind].nombre} · {nombreDePais(t.country)}</span></div>
                  <div className="der"><Pildora tono={ESTADOS[t.status].tono} punto>{ESTADOS[t.status].nombre}</Pildora></div>
                </Link>
              ))}
            </div>
          )}
          {tiendas.length > 6 ? <div className="acciones" style={{ marginTop: "var(--e3)" }}><Link prefetch={false} className="btn" href="/tiendas">Ver todas las tiendas</Link></div> : null}
        </Tarjeta>
      </div>
    </>
  );
}
