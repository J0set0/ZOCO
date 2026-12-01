// El aviso legal y la información de privacidad, con los datos de quien vende. Solo cuentan lo que esta tienda hace de verdad.
import { texto, type Seccion } from "../../lib/plantilla";
import type { Contexto } from "./Inicio";

export function TextoLegal({ s, c }: { s: Seccion; c: Contexto }) {
  const { t } = c, l = t.legal, correo = t.contact.email;
  const titular = <>{l.name ?? t.name}{l.taxId ? `, con NIF ${l.taxId}` : ""}{l.address ? `, con domicilio en ${l.address}` : ""}</>;
  if (texto(s.props, "documento") === "privacidad") {
    return (
      <article className="contenedor legal">
        <h1 className="serif">Privacidad</h1>
        <h2>Quién trata tus datos</h2>
        <p>{titular}.{correo ? " Para cualquier cosa sobre tus datos, escríbenos:" : null}</p>
        {correo ? <a className="enlace-legal" href={`mailto:${correo}`}>{correo}</a> : null}
        <h2>Para qué y con qué base</h2>
        <ul>
          <li>Preparar, enviar y cobrar tus pedidos, y atender lo que nos preguntes sobre ellos. La base es el contrato de compra.</li>
          <li>Hacer y guardar las facturas, porque lo exige la ley.</li>
          <li>Mandarte novedades por correo, solo si marcas la casilla al hacer el pedido. Puedes retirar ese permiso cuando quieras.</li>
        </ul>
        <h2>Cuánto tiempo</h2>
        <p>Los datos de tus pedidos y facturas, el tiempo que obligan las leyes mercantiles y fiscales. El permiso para mandarte novedades, hasta que lo retires.</p>
        <h2>Quién más los ve</h2>
        <p>Solo quien hace falta para servirte el pedido: la empresa de transporte que lo lleva, el banco que gestiona el pago y, cuando lo pide la ley, la Agencia Tributaria. La tienda funciona sobre ZOCO, que guarda los datos por cuenta de {l.name ?? t.name}.</p>
        <h2>Tus derechos</h2>
        <p>Puedes pedir ver tus datos, corregirlos, borrarlos, llevártelos, limitar su uso u oponerte a él{correo ? ` escribiendo a ${correo}` : ""}. Si crees que no se han respetado, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).</p>
        <h2>Cookies</h2>
        <p>Esta tienda solo usa una cookie, necesaria para recordar tu cesta mientras compras. No usa cookies de publicidad ni de análisis.</p>
      </article>
    );
  }
  return (
    <article className="contenedor legal">
      <h1 className="serif">Aviso legal</h1>
      <p>Esta tienda online es de {titular}.</p>
      {correo || t.contact.phone ? <><p>Para contactar:</p><div className="enlaces-legales">{correo ? <a href={`mailto:${correo}`}>{correo}</a> : null}{t.contact.phone ? <a href={`tel:${t.contact.phone.replace(/[^\d+]/g, "")}`}>{t.contact.phone}</a> : null}</div></> : null}
      <h2>Precios y pedidos</h2>
      <p>Los precios llevan los impuestos incluidos. Los gastos de envío se ven antes de hacer el pedido, según la dirección y la forma de envío que elijas. Cuando haces el pedido te mandamos un correo con lo que has pedido y cómo pagarlo.</p>
      <h2>Derecho de desistimiento</h2>
      <p>Si compras como particular tienes 14 días naturales desde que recibes el pedido para devolverlo sin dar explicaciones, salvo en los casos que excluye la ley. Para hacerlo, escríbenos{correo ? ` a ${correo}` : ""} con el número de pedido.</p>
    </article>
  );
}

export function NoEncontrada({ s, c }: { s: Seccion; c: Contexto }) {
  return (
    <div className="contenedor vacio">
      <h1 className="serif">{texto(s.props, "titulo", "Esta página no existe")}</h1>
      <p>Puede que el enlace esté mal escrito o que lo que buscas ya no esté a la venta.</p>
      <a className="boton" href={`${c.base}${texto(s.props, "to", "/coleccion")}`}>{texto(s.props, "boton", "Ver la colección")}</a>
    </div>
  );
}
