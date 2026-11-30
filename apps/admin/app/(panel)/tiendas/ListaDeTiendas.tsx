"use client";

import Link from "next/link";
import { useState } from "react";
import { aFecha } from "../../../componentes/formato";
import { Icono } from "../../../componentes/Icono";
import { Cabecera, Pildora, Vacio } from "../../../componentes/piezas";
import { ESTADOS, nombreDePais, TIPOS, type Tienda } from "../../../componentes/tiendas";

export function ListaDeTiendas({ tiendas, puedoCrear }: { tiendas: Tienda[]; puedoCrear: boolean }) {
  const [busca, setBusca] = useState("");
  const [archivadas, setArchivadas] = useState(false);
  const vivas = tiendas.filter((t) => t.status !== "archived"), guardadas = tiendas.filter((t) => t.status === "archived");
  const q = busca.trim().toLowerCase();
  const vistas = (archivadas ? guardadas : vivas).filter((t) => !q || `${t.name} ${t.slug} ${TIPOS[t.kind].nombre}`.toLowerCase().includes(q));
  const crear = puedoCrear ? <Link prefetch={false} className="btn principal" href="/tiendas/nueva"><Icono n="mas" />Crear tienda</Link> : null;

  return (
    <>
      <Cabecera titulo="Tiendas">{crear}</Cabecera>
      {tiendas.length === 0 ? (
        <section className="tarjeta">
          <Vacio titulo="Aún no tienes tiendas" icono="tienda" accion={crear}>
            {puedoCrear ? "Crea la primera: eliges si vende productos físicos, digitales o los dos, y ZOCO la deja preparada." : "Cuando alguien con permiso cree una tienda, aparecerá aquí."}
          </Vacio>
        </section>
      ) : (
        <>
          <div className="barra-f">
            <div className="buscador">
              <Icono n="buscar" />
              <label htmlFor="busca-tiendas" className="oculto">Buscar tienda</label>
              <input id="busca-tiendas" type="search" placeholder="Buscar tiendas…" value={busca} onChange={(e) => setBusca(e.target.value)} autoComplete="off" />
            </div>
          </div>
          {guardadas.length > 0 ? (
            <div className="pestanas" role="tablist" aria-label="Qué tiendas ver">
              <button type="button" role="tab" aria-selected={!archivadas} onClick={() => setArchivadas(false)}>{`En uso (${vivas.length})`}</button>
              <button type="button" role="tab" aria-selected={archivadas} onClick={() => setArchivadas(true)}>{`Archivadas (${guardadas.length})`}</button>
            </div>
          ) : null}
          <section className="tarjeta" id="lista-tiendas">
            {vistas.length === 0 ? (
              <Vacio titulo={q ? "Ninguna tienda coincide" : archivadas ? "No hay tiendas archivadas" : "No hay tiendas en uso"} icono="buscar">
                {q ? "Prueba con otro nombre." : archivadas ? "Las tiendas que archives aparecerán aquí." : "Todas tus tiendas están archivadas. Recupera una o crea otra."}
              </Vacio>
            ) : (
              <>
                <table className="tabla solo-ordenador">
                  <thead><tr><th>Tienda</th><th>Tipo de producto</th><th>Estado</th><th className="sec">País</th><th className="sec">Creada</th><th className="c">Acciones</th></tr></thead>
                  <tbody>
                    {vistas.map((t) => (
                      <tr key={t.id}>
                        <td><div className="nom"><span className="ic-l"><Icono n={TIPOS[t.kind].icono} /></span><div style={{ minWidth: 0 }}><b>{t.name}</b><span>{t.slug}</span></div></div></td>
                        <td><Pildora tono={TIPOS[t.kind].tono}>{TIPOS[t.kind].nombre}</Pildora></td>
                        <td><Pildora tono={ESTADOS[t.status].tono} punto>{ESTADOS[t.status].nombre}</Pildora></td>
                        <td className="num sec">{nombreDePais(t.country)}</td>
                        <td className="num sec">{aFecha(t.createdAt)}</td>
                        <td className="c"><Link prefetch={false} className="btn mini" href={`/tiendas/${t.id}`} aria-label={`Abrir ${t.name}`}>Abrir</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="lista solo-movil">
                  {vistas.map((t) => (
                    <Link prefetch={false} key={t.id} className="fila" href={`/tiendas/${t.id}`}>
                      <span className="ic-l"><Icono n={TIPOS[t.kind].icono} /></span>
                      <div className="txt"><b>{t.name}</b><span>{TIPOS[t.kind].nombre} · {nombreDePais(t.country)}</span></div>
                      <div className="der"><Pildora tono={ESTADOS[t.status].tono} punto>{ESTADOS[t.status].nombre}</Pildora></div>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </section>
        </>
      )}
    </>
  );
}
