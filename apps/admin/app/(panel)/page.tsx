import { leerEstado, type Estado } from "../estado";
import { Cabecera, Cifra, Fila, Pildora, Tarjeta, Vacio } from "../../componentes/piezas";

export const dynamic = "force-dynamic";

function PildoraEstado({ estado }: { estado: Estado }) {
  return <Pildora tono={estado === "bien" ? "bien" : "error"}>{estado === "bien" ? "Funciona" : "No responde"}</Pildora>;
}

export default async function Inicio() {
  const e = await leerEstado();
  return (
    <>
      <Cabecera titulo="👋 Hola" sub="Aquí tendrás el rendimiento de todas tus tiendas." />

      <div className="rejilla cifras">
        <Cifra icono="euro" etiqueta="Ventas totales" valor="—" nota="Sin datos todavía" />
        <Cifra icono="carro" etiqueta="Pedidos" valor="—" nota="Sin datos todavía" />
        <Cifra icono="tendencia" etiqueta="Tasa de conversión" valor="—" nota="Sin datos todavía" />
        <Cifra icono="tienda" etiqueta="Tiendas activas" valor="0" nota="(de 0)" />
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
    </>
  );
}
