import type { Metadata } from "next";
import { Grafico } from "../../../componentes/Grafico";
import { Icono } from "../../../componentes/Icono";
import { Interruptor, Pestanas } from "../../../componentes/Interactivas";
import { Alerta, Cabecera, Cifra, Comprobacion, Fila, Pildora, Tarjeta, Vacio } from "../../../componentes/piezas";

export const metadata: Metadata = { title: "Página de muestra" };

// Filas de ejemplo para la tabla, con un nombre largo y un importe de seis cifras a propósito.
const MUESTRA = [
  { nombre: "Bici Sur · Recambios y accesorios para ciclistas de carretera y montaña", direccion: "bici-sur-recambios-y-accesorios", publicada: true, ventas: "123.456,78 €" },
  { nombre: "Plantillas Cuadra", direccion: "plantillas-cuadra", publicada: false, ventas: "0,00 €" },
  { nombre: "Tienda Tech", direccion: "tienda-tech", publicada: true, ventas: "1.284,50 €" },
];

// Serie de ejemplo repetible: no usa el azar, para que la página salga igual siempre.
const curva = (ini: number, fin: number, semilla: number) =>
  Array.from({ length: 30 }, (_, i) => {
    const p = i / 29;
    return ini + (fin - ini) * (p * p * 0.55 + p * 0.45) + (fin - ini) * 0.07 * Math.sin(i * 0.75 + semilla);
  });

export default function Muestra() {
  return (
    <>
      <Cabecera titulo="Página de muestra" sub="Todas las piezas del panel juntas. Los datos son de ejemplo.">
        <button type="button" className="btn principal">
          <Icono n="mas" />
          Botón principal
        </button>
      </Cabecera>

      <div className="rejilla cifras">
        <Cifra icono="euro" etiqueta="Ventas totales" valor="124.580 €" sube="+42 %" />
        <Cifra icono="carro" etiqueta="Pedidos" valor="3.892" sube="+38 %" />
        <Cifra icono="tendencia" etiqueta="Tasa de conversión" valor="4,8 %" sube="+1,9 pp" />
        <Cifra icono="tienda" etiqueta="Tiendas activas" valor="4" nota="(de 5)" />
      </div>

      <div className="rejilla dos mitad" style={{ marginTop: "var(--e4)" }}>
        <Tarjeta titulo="Gráfico de áreas">
          <Grafico
            id="muestra"
            etiqueta="Ventas de ejemplo de dos tiendas durante treinta días"
            maximo={40000}
            ejeY={["40.000 €", "30.000 €", "20.000 €", "10.000 €", "0 €"]}
            ejeX={["1 nov", "10 nov", "20 nov", "30 nov"]}
            series={[
              { nombre: "Tienda Tech", color: "#7842F6", valores: curva(13000, 38000, 1) },
              { nombre: "Tienda Home", color: "#188AF0", valores: curva(10000, 22000, 2) },
            ]}
          />
        </Tarjeta>

        <Tarjeta titulo="Botones y píldoras">
          <div className="acciones" style={{ marginBottom: "var(--e4)" }}>
            <button type="button" className="btn">
              <Icono n="importar" />
              Secundario
            </button>
            <button type="button" className="btn suave">Suave</button>
            <button type="button" className="btn mini">Mini</button>
            <button type="button" className="btn" disabled>
              Desactivado
            </button>
          </div>
          <div className="acciones">
            <Pildora tono="bien">Activa</Pildora>
            <Pildora tono="aviso" punto>Pendiente</Pildora>
            <Pildora tono="info" punto>Envío</Pildora>
            <Pildora tono="error">Agotado</Pildora>
            <Pildora tono="acento">Digital</Pildora>
            <Pildora>Borrador</Pildora>
          </div>
        </Tarjeta>
      </div>

      <div className="rejilla dos mitad" style={{ marginTop: "var(--e4)" }}>
        <Tarjeta titulo="Lista con interruptores">
          <ul className="lista">
            <Fila larga titulo="Recuperación de carritos abandonados" detalle="Correos y recordatorios automáticos" derecha={<Interruptor nombre="Recuperación de carritos abandonados" inicial />} />
            <Fila larga titulo="Gestión de inventario inteligente" detalle="Alertas y reposición automática" derecha={<Interruptor nombre="Gestión de inventario inteligente" />} />
            <Fila titulo="Íñigo Fernández de la Vega y Sánchez-Montero" detalle="Un nombre muy largo se corta con puntos suspensivos" derecha={<b className="num">1.284,50 €</b>} />
          </ul>
          <dl className="dl" style={{ marginTop: "var(--e4)" }}>
            <dt>Proveedor</dt><dd>Textiles Manchegos de Valdepeñas, Sociedad Limitada</dd>
            <dt>Enviado al proveedor el</dt><dd>30 nov 2026</dd>
            <dt>Total</dt><dd className="num">123.456,78 €</dd>
          </dl>
        </Tarjeta>

        <Tarjeta titulo="Pestañas, campo y estado vacío">
          <Pestanas
            pestanas={[
              {
                clave: "campo",
                nombre: "Campo",
                contenido: (
                  <div className="campo">
                    <label htmlFor="m-nombre">Nombre de la tienda</label>
                    <input id="m-nombre" autoComplete="off" placeholder="Por ejemplo: Tienda Tech" />
                    <div className="err">Así se ve un error debajo del campo.</div>
                  </div>
                ),
              },
              {
                clave: "vacio",
                nombre: "Vacío",
                contenido: <Vacio titulo="Aún no hay nada aquí">Un estado vacío explica qué aparecerá.</Vacio>,
              },
            ]}
          />
        </Tarjeta>
        <Tarjeta titulo="Avisos y elección">
          <div className="pila">
            <Alerta>Así se ve un error: dice qué pasa y qué hacer.</Alerta>
            <Alerta tono="aviso">Así se ve un aviso: algo que conviene mirar.</Alerta>
            <Alerta tono="bien">Así se ve que algo ha ido bien.</Alerta>
            <Alerta tono="info">Así se ve una explicación, con su propio icono.</Alerta>
            <ul className="lista plana">
              <Comprobacion hecho titulo="Una forma de cobrar de verdad" detalle="El público puede pagar" />
              <Comprobacion hecho={false} titulo="Los datos de quien vende" detalle="La ley pide enseñarlos en la tienda. Falta: NIF, dirección fiscal y código postal de la organización vendedora" />
            </ul>
            <div className="campo">
              <span className="et" id="m-elige">¿Qué sale en este paquete?</span>
              <div className="seg" role="group" aria-labelledby="m-elige">
                <button type="button" aria-pressed="true">Todo el pedido</button>
                <button type="button" aria-pressed="false">Solo una parte</button>
              </div>
              <div className="ayuda">Para elegir entre dos o tres cosas sin desplegable.</div>
            </div>
          </div>
        </Tarjeta>
      </div>

      <div style={{ marginTop: "var(--e4)" }}>
        <Tarjeta titulo="Tabla en ordenador, lista en móvil">
          <table className="tabla solo-ordenador">
            <thead><tr><th>Tienda</th><th>Estado</th><th className="sec">País</th><th className="sec">Creada</th><th className="d">Ventas</th><th className="c">Acciones</th></tr></thead>
            <tbody>
              {MUESTRA.map((t) => (
                <tr key={t.direccion}>
                  <td><div className="nom"><span className="ic-l"><Icono n="tienda" /></span><div style={{ minWidth: 0 }}><b>{t.nombre}</b><span>{t.direccion}</span></div></div></td>
                  <td><Pildora tono={t.publicada ? "bien" : ""} punto>{t.publicada ? "Publicada" : "Borrador"}</Pildora></td>
                  <td className="num sec">España</td>
                  <td className="num sec">30 nov 2026</td>
                  <td className="d num"><b>{t.ventas}</b></td>
                  <td className="c"><button type="button" className="btn mini" aria-label={`Abrir ${t.nombre}`}>Abrir</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="lista solo-movil">
            {MUESTRA.map((t) => <Fila key={t.direccion} larga titulo={t.nombre} detalle={`${t.ventas} · España`} derecha={<Pildora tono={t.publicada ? "bien" : ""} punto>{t.publicada ? "Publicada" : "Borrador"}</Pildora>} />)}
          </ul>
        </Tarjeta>
      </div>

      <div style={{ marginTop: "var(--e4)" }}>
        <Tarjeta titulo="Fotos y archivos" accion={<button type="button" className="btn"><Icono n="subir" />Subir fotos</button>}>
          <ul className="fotos" aria-label="Fotos de ejemplo">
            {["Maillot rojo de manga corta visto de frente, con el logotipo bordado en el pecho", "", "Detalle del tejido"].map((alt, i) => (
              <li key={i} className="foto">
                <div className="marco"><Icono n="foto" />{i === 0 ? <span className="sello">Portada</span> : null}</div>
                <p className={alt ? "alt" : "alt apagado"}>{alt || "Sin descripción"}</p>
                <div className="acc-foto">
                  <button type="button" className="btn mini describir"><Icono n="editar" />Editar</button>
                  <button type="button" className="btn mini icono" aria-label="Poner antes" disabled={i === 0}><Icono n="izq" /></button>
                  <button type="button" className="btn mini icono" aria-label="Poner después" disabled={i === 2}><Icono n="der" /></button>
                </div>
              </li>
            ))}
            <li className="foto subiendo">
              <div className="marco"><Icono n="foto" /></div>
              <p className="alt">foto-trasera-maillot-sierra-nevada-2026-alta-resolucion.jpg</p>
              <div className="barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={62} aria-label="Subiendo foto de ejemplo"><span style={{ width: "62%" }} /></div>
              <p className="mini apagado">Subiendo… 62 %</p>
            </li>
          </ul>
          <div className="campo" style={{ marginTop: "var(--e5)" }}>
            <span className="et">Archivo</span>
            <div className="archivo-elegido">
              <span className="ic-s"><Icono n="descarga" /></span>
              <div className="txt"><b>Plan de entrenamiento de 12 semanas para ciclistas de carretera.pdf</b><span className="mini apagado">12,4 MB</span></div>
              <label className="btn mini"><Icono n="subir" />Cambiar<input type="file" hidden /></label>
            </div>
          </div>
        </Tarjeta>
      </div>
    </>
  );
}
