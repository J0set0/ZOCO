"use client";
// Botón «Exportar» de las listas: saca a un archivo CSV todos los productos, clientes o pedidos de la tienda,
// listo para abrir en Excel (o en formato estándar, para otros programas).
import { useState } from "react";
import { Icono } from "./Icono";
import { Hoja } from "./Interactivas";
import { pedir, textoDe } from "./pedir";
import { Alerta } from "./piezas";
import { aPeso } from "./subir";
import { useAccion } from "./usarAccion";

type Que = "products" | "customers" | "orders";
interface Exportacion { id: string; rows: number; fileName: string; byteSize: number; url: string; expiresAt: string }
const TEXTOS: Record<Que, { titulo: string; sub: (tienda: string) => string; filas: (n: number) => string }> = {
  products: { titulo: "Exportar productos", sub: (t) => `Todos los productos de «${t}», una fila por variante, con sus precios y unidades.`, filas: (n) => (n === 1 ? "1 variante" : `${n.toLocaleString("es-ES")} variantes`) },
  customers: { titulo: "Exportar clientes", sub: (t) => `Todos los clientes de «${t}», con su dirección y si aceptan correos. Quedará apuntado quién lo ha exportado.`, filas: (n) => (n === 1 ? "1 cliente" : `${n.toLocaleString("es-ES")} clientes`) },
  orders: { titulo: "Exportar pedidos", sub: (t) => `Todos los pedidos de «${t}», uno por fila, con lo que llevan y sus importes.`, filas: (n) => (n === 1 ? "1 pedido" : `${n.toLocaleString("es-ES")} pedidos`) },
};

export function Exportar({ tiendaId, tiendaNombre, que }: { tiendaId: string; tiendaNombre: string; que: Que }) {
  const accion = useAccion();
  const [abierta, setAbierta] = useState(false);
  const [formato, setFormato] = useState<"excel" | "estandar">("excel");
  const [hecha, setHecha] = useState<Exportacion | null>(null);
  const [clave, setClave] = useState("");
  const t = TEXTOS[que];
  const abrir = () => { setHecha(null); accion.limpiar(); setClave(crypto.randomUUID()); setAbierta(true); };
  const cerrar = () => setAbierta(false);
  const hacer = () => void accion.hacer(() => pedir<Exportacion>("POST", "/exports", { storeId: tiendaId, entity: que, format: formato }, { "idempotency-key": clave + formato }), undefined, setHecha);

  return (
    <>
      <button type="button" className="btn" onClick={abrir}><Icono n="descarga" />Exportar</button>
      <Hoja abierta={abierta} alCerrar={cerrar} titulo={t.titulo} sub={t.sub(tiendaNombre)}>
        {accion.problema ? <Alerta>{textoDe(accion.problema)}</Alerta> : null}
        {hecha ? (
          <>
            <Alerta tono="bien">{`Listo: ${t.filas(hecha.rows)} en «${hecha.fileName}» (${aPeso(hecha.byteSize)}). Se puede descargar durante 7 días.`}</Alerta>
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cerrar</button>
              <a className="btn principal" href={hecha.url} download={hecha.fileName}><Icono n="descarga" />Descargar</a>
            </div>
          </>
        ) : (
          <>
            <div className="campo">
              <span className="et">Formato</span>
              <div className="opc-g">
                <button type="button" className="opc" aria-pressed={formato === "excel"} onClick={() => setFormato("excel")}><Icono n="analisis" />Para Excel<span>Con punto y coma y coma decimal, como lo abre Excel en español</span></button>
                <button type="button" className="opc" aria-pressed={formato === "estandar"} onClick={() => setFormato("estandar")}><Icono n="texto" />Estándar<span>Con comas y punto decimal, para otros programas</span></button>
              </div>
            </div>
            <div className="pie">
              <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
              <button type="button" className="btn principal" disabled={accion.ocupado} onClick={hacer}>{accion.ocupado ? "Haciendo el archivo…" : "Hacer el archivo"}</button>
            </div>
          </>
        )}
      </Hoja>
    </>
  );
}
