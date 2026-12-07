// El aviso legal y la información de privacidad, con los datos de quien vende. Solo cuentan lo que esta tienda hace de verdad.
import { texto, type Seccion } from "../../lib/plantilla";
import type { Contexto } from "./Inicio";
import { u } from "../../lib/textos";

export function TextoLegal({ s, c }: { s: Seccion; c: Contexto }) {
  const { t } = c, l = t.legal, correo = t.contact.email;
  const titular = `${l.name ?? t.name}${l.taxId ? `, ${u("con NIF {nif}", { nif: l.taxId })}` : ""}${l.address ? `, ${u("con domicilio en {direccion}", { direccion: l.address })}` : ""}`;
  if (texto(s.props, "documento") === "privacidad") {
    return (
      <article className="contenedor legal">
        <h1 className="serif">{u("Privacidad")}</h1>
        <h2>{u("Quién trata tus datos")}</h2>
        <p>{titular}.{correo ? ` ${u("Para cualquier cosa sobre tus datos, escríbenos:")}` : null}</p>
        {correo ? <a className="enlace-legal" href={`mailto:${correo}`}>{correo}</a> : null}
        <h2>{u("Para qué y con qué base")}</h2>
        <ul>
          <li>{u("Preparar, enviar y cobrar tus pedidos, y atender lo que nos preguntes sobre ellos. La base es el contrato de compra.")}</li>
          <li>{u("Hacer y guardar las facturas, porque lo exige la ley.")}</li>
          <li>{u("Mandarte novedades por correo, solo si marcas la casilla al hacer el pedido. Puedes retirar ese permiso cuando quieras.")}</li>
        </ul>
        <h2>{u("Cuánto tiempo")}</h2>
        <p>{u("Los datos de tus pedidos y facturas, el tiempo que obligan las leyes mercantiles y fiscales. El permiso para mandarte novedades, hasta que lo retires.")}</p>
        <h2>{u("Quién más los ve")}</h2>
        <p>{u("Solo quien hace falta para servirte el pedido: la empresa de transporte que lo lleva, el banco que gestiona el pago y, cuando lo pide la ley, la Agencia Tributaria. La tienda funciona sobre ZOCO, que guarda los datos por cuenta de {titular}.", { titular: l.name ?? t.name })}</p>
        <h2>{u("Tus derechos")}</h2>
        <p>{correo ? u("Puedes pedir ver tus datos, corregirlos, borrarlos, llevártelos, limitar su uso u oponerte a él escribiendo a {correo}.", { correo }) : u("Puedes pedir ver tus datos, corregirlos, borrarlos, llevártelos, limitar su uso u oponerte a él.")} {u("Si crees que no se han respetado, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).")}</p>
        <h2>{u("Cookies")}</h2>
        <p>{u("Esta tienda solo usa una cookie, necesaria para recordar tu cesta mientras compras. No usa cookies de publicidad ni de análisis.")}</p>
        <h2>{u("Visitas")}</h2>
        <p>{u("Para saber cuánta gente entra, la tienda cuenta las visitas sin cookies y sin guardar tu dirección de internet ni nada que te identifique. Si tu navegador pide que no se te siga, no se te cuenta.")}</p>
      </article>
    );
  }
  return (
    <article className="contenedor legal">
      <h1 className="serif">{u("Aviso legal")}</h1>
      <p>{u("Esta tienda online es de {titular}.", { titular })}</p>
      {correo || t.contact.phone ? <><p>{u("Para contactar:")}</p><div className="enlaces-legales">{correo ? <a href={`mailto:${correo}`}>{correo}</a> : null}{t.contact.phone ? <a href={`tel:${t.contact.phone.replace(/[^\d+]/g, "")}`}>{t.contact.phone}</a> : null}</div></> : null}
      <h2>{u("Precios y pedidos")}</h2>
      <p>{u("Los precios llevan los impuestos incluidos. Los gastos de envío se ven antes de hacer el pedido, según la dirección y la forma de envío que elijas. Cuando haces el pedido te mandamos un correo con lo que has pedido y cómo pagarlo.")}</p>
      <h2>{u("Derecho de desistimiento")}</h2>
      <p>{u("Si compras como particular tienes 14 días naturales desde que recibes el pedido para devolverlo sin dar explicaciones, salvo en los casos que excluye la ley.")} {correo ? u("Para hacerlo, escríbenos a {correo} con el número de pedido.", { correo }) : u("Para hacerlo, escríbenos con el número de pedido.")}</p>
    </article>
  );
}

export function NoEncontrada({ s, c }: { s: Seccion; c: Contexto }) {
  return (
    <div className="contenedor vacio">
      <h1 className="serif">{texto(s.props, "titulo", u("Esta página no existe"))}</h1>
      <p>{u("Puede que el enlace esté mal escrito o que lo que buscas ya no esté a la venta.")}</p>
      <a className="boton" href={`${c.base}${texto(s.props, "to", "/coleccion")}`}>{texto(s.props, "boton", u("Ver la colección"))}</a>
    </div>
  );
}
