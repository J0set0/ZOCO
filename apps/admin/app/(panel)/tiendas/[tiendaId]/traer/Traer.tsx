"use client";

import Link from "next/link";
import { useState } from "react";
import { Icono } from "../../../../../componentes/Icono";
import { Importar } from "../../../../../componentes/Importar";
import { Alerta, Tarjeta } from "../../../../../componentes/piezas";

type Otra = "shopify" | "woocommerce" | "prestashop";
/** Dónde está en cada plataforma el botón que saca el archivo. Son sus menús, que pueden cambiar de sitio con sus versiones. */
const PLATAFORMAS: Record<Otra, { nombre: string; productos: string[]; clientes: string[]; aspecto: string }> = {
  shopify: {
    nombre: "Shopify",
    productos: ["Entra en el panel de tu tienda de Shopify.", "Ve a «Productos» y pulsa «Exportar».", "Elige «Todos los productos» y el formato «CSV para Excel, Numbers u otros programas».", "Shopify te manda el archivo al correo o lo descarga al momento."],
    clientes: ["En el panel de Shopify, ve a «Clientes» y pulsa «Exportar».", "Elige «Todos los clientes» y el mismo formato CSV."],
    aspecto: "En Shopify, ve a «Tienda online › Temas», abre el menú «···» de tu tema y pulsa «Descargar archivo del tema». Te llega un ZIP: impórtalo en «Plantillas».",
  },
  woocommerce: {
    nombre: "WooCommerce",
    productos: ["Entra en el escritorio de WordPress de tu tienda.", "Ve a «Productos › Todos los productos» y pulsa «Exportar», arriba.", "Deja marcadas todas las columnas, todos los tipos de producto y todas las categorías.", "Pulsa «Generar CSV» y guarda el archivo."],
    clientes: ["En WordPress, ve a «WooCommerce › Clientes» (en versiones anteriores, «Analítica › Clientes»).", "Pulsa «Descargar», arriba a la derecha de la lista."],
    aspecto: "Los temas de WordPress no se pueden traer tal cual. Si guardas en un ZIP las hojas de estilo de tu web (los archivos .css de tu tema), en «Plantillas» se traen sus colores y sus letras.",
  },
  prestashop: {
    nombre: "PrestaShop",
    productos: ["Entra en el panel de administración de tu PrestaShop.", "Ve a «Catálogo › Productos».", "Pulsa el botón de exportar (una flecha hacia fuera, encima de la lista).", "Se descarga un archivo CSV con una fila por producto."],
    clientes: ["En PrestaShop, ve a «Clientes › Clientes».", "Pulsa el botón de exportar, encima de la lista."],
    aspecto: "Los temas de PrestaShop no se pueden traer tal cual. Si guardas en un ZIP las hojas de estilo de tu web (los archivos .css de tu tema), en «Plantillas» se traen sus colores y sus letras.",
  },
};
const LIMITES: Record<Otra, string[]> = {
  shopify: [],
  woocommerce: ["Los productos agrupados no se traen: en ZOCO se hacen como packs, desde la ficha del producto."],
  prestashop: ["El archivo de PrestaShop trae una fila por producto: las combinaciones (tallas, colores) no vienen en él y se añaden después en la ficha de cada producto.", "La foto que trae es la de la lista, que es pequeña. Si se ve mal, súbela de nuevo en la ficha del producto."],
};

/** La guía para traer una tienda entera: se elige de dónde viene y se siguen los pasos, cada uno con su botón. */
export function Traer({ tienda, puedo, archivada }: { tienda: { id: string; name: string }; puedo: boolean; archivada: boolean }) {
  const [otra, setOtra] = useState<Otra>("shopify");
  const p = PLATAFORMAS[otra];
  return (
    <>
      <Tarjeta titulo="¿De dónde viene tu tienda?">
        <p className="apagado" style={{ marginBottom: "var(--e4)" }}>Elige la plataforma y sigue los pasos. Se traen los productos con sus variantes, precios, unidades, categorías y fotos, y los clientes. Nada se guarda sin que veas antes qué va a pasar, y repetir un paso no duplica nada.</p>
        <div className="elige-uno" role="radiogroup" aria-label="Plataforma de la que viene la tienda">
          {(Object.keys(PLATAFORMAS) as Otra[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={otra === k} className={otra === k ? "btn suave" : "btn"} onClick={() => setOtra(k)}>{PLATAFORMAS[k].nombre}</button>
          ))}
        </div>
      </Tarjeta>
      {!puedo ? <div className="bloque"><Alerta tono="aviso">{archivada ? "La tienda está archivada: recupérala para traer datos a ella." : "Importar lo hace quien tiene permiso para importar datos."}</Alerta></div> : null}

      <div className="bloque">
        <Tarjeta titulo="1. Los productos">
          <ol className="pasos-f">{p.productos.map((x) => <li key={x}>{x}</li>)}</ol>
          <p className="apagado mini" style={{ margin: "var(--e3) 0 var(--e4)" }}>Con ese archivo llegan también las categorías y, si lo marcas, las fotos: ZOCO las copia desde tu tienda de {p.nombre}, que tiene que seguir abierta mientras tanto.</p>
          {puedo ? <Importar tiendaId={tienda.id} que="products" principal /> : null}
        </Tarjeta>
      </div>

      <div className="bloque">
        <Tarjeta titulo="2. Los clientes">
          <ol className="pasos-f">{p.clientes.map((x) => <li key={x}>{x}</li>)}</ol>
          <p className="apagado mini" style={{ margin: "var(--e3) 0 var(--e4)" }}>Quien aceptó recibir tus correos en la otra tienda conserva ese permiso, apuntado como importado. Las contraseñas no se traen: en ZOCO tus clientes entran con un código que les llega al correo.</p>
          {puedo ? <Importar tiendaId={tienda.id} que="customers" principal /> : null}
        </Tarjeta>
      </div>

      <div className="bloque">
        <Tarjeta titulo="3. El aspecto" accion={<Link prefetch={false} className="btn mini" href="/plantillas"><Icono n="plantilla" />Plantillas</Link>}>
          <p>{p.aspecto}</p>
          <p className="apagado mini" style={{ marginTop: "var(--e3)" }}>Se traen los colores, las letras, los botones y, de un tema de Shopify, las secciones de la portada. El código del tema no se ejecuta ni se convierte.</p>
        </Tarjeta>
      </div>

      <div className="bloque">
        <Tarjeta titulo="Lo que no se trae">
          <ul className="marcas-f fuera">
            {[...LIMITES[otra], "Los pedidos antiguos y sus facturas: quedan en tu tienda de antes. Guárdate una copia de allí.", "Los cupones, las reseñas, las páginas y el blog: se vuelven a crear en ZOCO.",
              "Las formas de pago y los gastos de envío: se configuran en los apartados «Pagos» y «Envíos» de esta tienda."].map((x) => <li key={x}><Icono n="info" /><span>{x}</span></li>)}
          </ul>
        </Tarjeta>
      </div>
    </>
  );
}
