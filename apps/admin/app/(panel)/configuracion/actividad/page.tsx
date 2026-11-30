import type { Metadata } from "next";
import Link from "next/link";
import { aFechaYHora } from "../../../../componentes/formato";
import { aFrase, GRUPOS_DE_ACCIONES } from "../../../../componentes/permisos";
import { Fila, SinPermiso, Tarjeta, Vacio } from "../../../../componentes/piezas";
import { leerDatos, leerSesion } from "../../../servidor";

export const metadata: Metadata = { title: "Actividad" };
export const dynamic = "force-dynamic";

interface Apunte { id: string; createdAt: string; action: string; entityType: string; actorType: string; data: Record<string, unknown>; actor: { id: string; name: string } | null }

/** Lo más útil de los datos de un apunte, en una frase corta. */
function detalle(a: Apunte): string {
  const d = a.data ?? {};
  const trozos = [d.nombre, d.correo, d.rol ? `rol ${String(d.rol)}` : null].filter((x): x is string => typeof x === "string" && x.length > 0);
  return trozos.join(" · ");
}

export default async function Actividad({ searchParams }: { searchParams: Promise<{ accion?: string; cursor?: string }> }) {
  const s = await leerSesion();
  if (s.estado !== "dentro") return null;
  if (!s.sesion.permissions.includes("auditoria.ver")) return <SinPermiso />;
  const { accion = "", cursor } = await searchParams;
  const grupo = GRUPOS_DE_ACCIONES.some((g) => g.valor === accion) ? accion : "";
  const consulta = new URLSearchParams({ limit: "30", ...(grupo ? { action: grupo } : {}), ...(cursor ? { cursor } : {}) });
  const pagina = await leerDatos<{ data: Apunte[]; nextCursor: string | null }>("/audit-logs?" + consulta.toString());
  const apuntes = pagina?.data ?? [];
  const con = (extra: Record<string, string>) => "/configuracion/actividad?" + new URLSearchParams({ ...(grupo ? { accion: grupo } : {}), ...extra }).toString();
  return (
    <Tarjeta titulo="Registro de actividad">
      <p className="apagado" style={{ marginBottom: "var(--e3)" }}>Quién hizo qué y cuándo. No se puede modificar ni borrar.</p>
      <nav className="pestanas" aria-label="Filtrar la actividad">
        {GRUPOS_DE_ACCIONES.map((g) => <Link prefetch={false} key={g.valor} href={g.valor ? `/configuracion/actividad?accion=${g.valor}` : "/configuracion/actividad"} aria-current={g.valor === grupo ? "page" : undefined}>{g.nombre}</Link>)}
      </nav>
      {apuntes.length === 0 ? (
        <Vacio titulo="No hay actividad que enseñar" icono="buscar">{grupo ? "Prueba con otro filtro." : "Aquí aparecerá cada cambio que se haga en la organización."}</Vacio>
      ) : (
        <ul className="lista">
          {apuntes.map((a) => (
            <Fila key={a.id} larga titulo={aFrase(a.action)}
              detalle={[a.actor?.name ?? (a.actorType === "system" ? "Un programa con clave de la API" : "Alguien que ya no está"), detalle(a)].filter(Boolean).join(" · ")}
              derecha={<span className="mini apagado" style={{ whiteSpace: "nowrap" }}>{aFechaYHora(a.createdAt)}</span>} />
          ))}
        </ul>
      )}
      {cursor || pagina?.nextCursor ? (
        <div className="acciones" style={{ marginTop: "var(--e4)" }}>
          {cursor ? <Link prefetch={false} className="btn" href={con({})}>Volver a lo más reciente</Link> : null}
          {pagina?.nextCursor ? <Link prefetch={false} className="btn" href={con({ cursor: pagina.nextCursor })}>Ver actividad más antigua</Link> : null}
        </div>
      ) : null}
    </Tarjeta>
  );
}
