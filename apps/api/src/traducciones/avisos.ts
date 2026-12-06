// ZOCO · Los avisos que la API da a quien compra (un cupón que no vale, un dato mal escrito, algo que ya no queda), en español, tal
// como salen del código. Están aquí para poder decirlos en el idioma en el que se está viendo la tienda: el que lleva huecos entre
// llaves es un patrón, y lo que haya en cada hueco (una cifra, el nombre de un producto) se pasa tal cual a la traducción.
// Un aviso que no esté en esta lista se ve en español: al añadir uno nuevo para quien compra, se apunta aquí y en ingles.ts.
export const AVISOS: readonly string[] = [
  // El carrito y la compra
  "Como mucho {n} unidades de cada producto", "El carrito admite como mucho {n} productos distintos", "Esa línea del carrito no existe", "Ese carrito no existe",
  "Ese pedido no existe", "Esa tienda no existe", "Ese producto no existe", "Esa categoría no existe", "Esa página no existe", "Esa descarga no existe",
  "Puede que se haya borrado o que no sea de tu organización.",
  "Ese código no existe en esta tienda", "Ese código no es de ninguna tarjeta regalo de esta tienda",
  "El carrito está vacío", "Añade algún producto antes de pagar.", "El cupón no vale para este pedido", "La tarjeta regalo no vale para este pedido",
  "Hay algo en el carrito que no se puede comprar así", "Elige cómo quieres pagar", "Esa forma de pago no está disponible en esta tienda", "Elige el país de tu banco",
  "«{forma}» no está disponible con bancos de {pais}", "«{forma}» solo vale para pedidos que se envían", "Elige cómo quieres recibirlo", "Escribe la dirección adonde lo enviamos",
  "El total ha cambiado", "Lo que queda por pagar ha cambiado", "Ahora son {importe}. Revisa el pedido y vuelve a confirmarlo.",
  "Con la tarjeta regalo, ahora quedan {importe} por pagar. Revisa el pedido y vuelve a confirmarlo.",
  "La tarjeta regalo no llega para todo: elige cómo pagar los {importe} que faltan",
  "Ese carrito ya es un pedido", "Empieza un carrito nuevo para seguir comprando.", "Ese producto ya no está a la venta",
  "De «{producto}» no queda ninguna", "De «{producto}» solo queda 1", "De «{producto}» solo quedan {n}", "Ya no está a la venta", "Ya no queda ninguna", "Solo queda 1", "Solo quedan {n}",
  "En la vista previa no se puede comprar", "La tienda aún no está publicada. Cuando la publiques, se podrá comprar de verdad.", "No queda nada por pagar.",
  // Los datos mal escritos
  "Algún dato no es válido", "Revisa los campos señalados.", "Escribe el código", "Escribe el código de la tarjeta", "Escribe cuántas unidades", "Unidades enteras",
  "Al menos una unidad", "Como mucho 99 unidades", "Elige un producto", "Di a qué país va", "Ese país no existe", "Esa forma de envío no existe", "Ese importe no es válido",
  "Escribe un correo válido, por ejemplo nombre@empresa.es", "Escribe un teléfono válido, por ejemplo 926 000 000", "En España el código postal tiene cinco cifras, por ejemplo 13300",
  "Escribe el código postal", "Escribe el nombre de quien recibe", "Escribe la calle y el número", "Escribe la localidad", "Como mucho {n} caracteres", "Escribe una contraseña",
  // Los cupones y las tarjetas regalo
  "Ese cupón aún no vale", "Ese cupón ha caducado", "Ese cupón no está activo", "Ese cupón ya se ha usado todas las veces que se podía", "Ese cupón ya no existe",
  "El descuento que se aplicaba ya no está activo", "Ese tipo de descuento aún no se puede usar", "No hay en el pedido nada a lo que se aplique", "No rebaja nada en este pedido",
  "Lleva {lleva} y paga {paga}: añade {faltan} más de lo que entra", "Vale para pedidos desde {minimo}: te faltan {faltan}", "Ya has usado este descuento",
  "Esa tarjeta regalo está anulada", "Esa tarjeta regalo ha caducado", "A esa tarjeta regalo ya no le queda saldo", "Esa tarjeta regalo es de otra moneda", "Esa tarjeta regalo no vale",
  // La cuenta de cliente
  "No se ha podido entrar", "Ese código no vale o ha caducado. Pide otro.", "Esta cuenta ya no existe.", "El correo o la contraseña no son correctos. Si no tienes contraseña, entra con un código.",
  "Tienes que entrar en tu cuenta", "La contraseña de ahora no es correcta", "Demasiados intentos con ese código. Pide otro.", "Ese código no es el que te hemos mandado.",
  // Los de siempre
  "Demasiados intentos", "Espera {n} segundos y vuelve a intentarlo.", "Ahora mismo no se puede", "Algo ha fallado en el servidor", "La petición no se entiende", "Revisa los datos enviados.",
];
