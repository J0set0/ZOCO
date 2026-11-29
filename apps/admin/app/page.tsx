import { leerEstado, type Estado } from "./estado";

export const dynamic = "force-dynamic";

function Pildora({ estado }: { estado: Estado }) {
  const bien = estado === "bien";
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13px] font-medium whitespace-nowrap"
      style={{ background: "var(--superficie-2)", color: bien ? "var(--bien)" : "var(--error)" }}
    >
      <span className="h-2 w-2 rounded-full" style={{ background: "currentColor" }} />
      {bien ? "Funciona" : "No responde"}
    </span>
  );
}

export default async function Inicio() {
  const e = await leerEstado();
  const filas: [string, string, Estado][] = [
    ["API", "El motor de la plataforma", e.api],
    ["Base de datos", "Tiendas, productos y pedidos", e.baseDeDatos],
    ["Colas de tareas", "Trabajos en segundo plano", e.colas],
  ];
  return (
    <main className="mx-auto max-w-[720px] px-4 py-10">
      <p className="text-[13px] font-semibold tracking-[0.14em] uppercase" style={{ color: "var(--acento)" }}>
        ZOCO
      </p>
      <h1 className="mt-2 text-[28px] leading-tight font-semibold">Centro de mando</h1>
      <p className="mt-2" style={{ color: "var(--claro)" }}>
        Fase 0: los cimientos están puestos. Aquí irá el panel con todas tus tiendas.
      </p>

      <section
        className="mt-8 rounded-[14px] border"
        style={{ background: "var(--superficie)", borderColor: "var(--linea)" }}
        aria-label="Estado de los servicios"
      >
        <h2 className="px-4 pt-4 text-[17px] font-semibold">Estado de los servicios</h2>
        <ul className="mt-2">
          {filas.map(([nombre, detalle, estado]) => (
            <li
              key={nombre}
              className="flex items-center justify-between gap-3 border-t px-4 py-3"
              style={{ borderColor: "var(--linea)" }}
            >
              <span className="min-w-0">
                <span className="block font-medium">{nombre}</span>
                <span className="block text-[13px]" style={{ color: "var(--apagado)" }}>
                  {detalle}
                </span>
              </span>
              <Pildora estado={estado} />
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-6 text-[13px]" style={{ color: "var(--apagado)" }}>
        {e.version ? `Versión ${e.version}` : "La API no responde: arráncala con «pnpm arrancar»."}
      </p>
    </main>
  );
}
