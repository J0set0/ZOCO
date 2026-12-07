# ZOCO · Diseño de la API de las fases 1 a 3.
#
# Única fuente del diseño de la API. Con «python3 diseno/generar.py» (desde apps/api) salen:
#   - diseno/openapi-fases-1-3.json   el contrato en formato OpenAPI 3.1
#   - docs/API.md                     el documento para leer
#
# Cada dirección lleva: método, ruta, qué hace, quién puede y en qué fase llega.
# «Quién puede» es una clave de permiso, o una de estas palabras:
#   publico   cualquiera, sin entrar (lo que ve un visitante de la tienda)
#   sesion    cualquier persona que haya entrado en el panel
#   cliente   un cliente que ha entrado en su cuenta de la tienda
#   firma     el proveedor de pagos, que firma su aviso
# Marcas: «idem» exige la cabecera Idempotency-Key; «lista» devuelve resultados por páginas.

RUTAS = []


def ruta(metodo, camino, que, quien, fase, grupo, *marcas):
    RUTAS.append(dict(metodo=metodo, camino=camino, que=que, quien=quien, fase=fase, grupo=grupo, marcas=set(marcas)))


def fichero(base, uno, varios, ver, gestionar, fase, grupo, sin=(), clave=None):
    """Las cinco direcciones habituales de un tipo de ficha: listar, crear, ver, cambiar y borrar."""
    clave = "{" + (clave or uno.split(" ")[-1].replace("á", "a").replace("é", "e").replace("í", "i").replace("ó", "o").replace("ú", "u") + "Id") + "}"
    if "listar" not in sin: ruta("GET", base, f"Lista de {varios}", ver, fase, grupo, "lista")
    if "crear" not in sin: ruta("POST", base, f"Crear {uno}", gestionar, fase, grupo)
    if "ver" not in sin: ruta("GET", f"{base}/{clave}", f"Ver {uno}", ver, fase, grupo)
    if "cambiar" not in sin: ruta("PATCH", f"{base}/{clave}", f"Cambiar {uno}", gestionar, fase, grupo)
    if "borrar" not in sin: ruta("DELETE", f"{base}/{clave}", f"Borrar {uno}", gestionar, fase, grupo)
    return f"{base}/{clave}"


T = "/stores/{storeId}"          # todo lo que es de una tienda cuelga de aquí
E = "/storefront/{storeId}"      # lo que usa la tienda pública

# ───────────────────────── Sistema ─────────────────────────
ruta("GET", "/salud", "Estado de la API, la base de datos y las colas", "publico", 0, "Sistema")
# Analítica. Las visitas las apunta la tienda pública, sin datos personales; las cifras las ve quien tiene permiso para ver las cifras.
ruta("GET", "/analytics", "Visitas, conversión, ventas, margen, comparación con el periodo anterior y entre tiendas, productos, y lo que merece atención", "analitica.ver", 3, "Analítica")
ruta("POST", "/storefront/{storeId}/visits", "Apunta una página vista en la tienda. No guarda la dirección de quien visita ni usa cookies", "publico", 3, "Analítica")
# Actualizar el programa desde el panel. Solo quien administra la instalación (la persona propietaria de la primera organización),
# con su sesión: nunca con una clave de la API. La API no actualiza nada: pide al servidor que lo haga y cuenta cómo va.
ruta("GET", "/system/update", "Qué versión hay instalada, si hay una nueva en GitHub y cómo va la actualización", "sesion", 2, "Sistema")
ruta("POST", "/system/update/check", "Mirar en GitHub si hay versión nueva. No cambia lo instalado", "sesion", 2, "Sistema")
ruta("POST", "/system/update/apply", "Pedir al servidor que actualice ZOCO. Vuelve a pedir la contraseña", "sesion", 2, "Sistema")

# ───────────────────────── Acceso ─────────────────────────
G = "Acceso"
ruta("GET", "/auth/setup", "Si falta hacer la instalación inicial", "publico", 1, G)
ruta("POST", "/auth/setup", "Instalación inicial: crea la primera cuenta y su organización. Exige el código de instalación", "publico", 1, G)
ruta("POST", "/auth/login", "Entrar con correo y contraseña", "publico", 1, G)
ruta("POST", "/auth/mfa/verify", "Segundo paso: comprobar el código del móvil o uno de rescate", "publico", 1, G)
ruta("POST", "/auth/logout", "Salir", "sesion", 1, G)
ruta("GET", "/auth/session", "Quién ha entrado, en qué organización y con qué permisos", "sesion", 1, G)
ruta("POST", "/auth/switch-organization", "Cambiar de organización", "sesion", 1, G)
ruta("GET", "/auth/sessions", "Mis sesiones abiertas", "sesion", 1, G)
ruta("DELETE", "/auth/sessions/{sessionId}", "Cerrar una de mis sesiones", "sesion", 1, G)
ruta("POST", "/auth/sessions/revoke-others", "Cerrar todas mis sesiones menos esta", "sesion", 1, G)
ruta("POST", "/auth/password/forgot", "Pedir el enlace para cambiar la contraseña", "publico", 1, G)
ruta("POST", "/auth/password/reset", "Cambiar la contraseña con el enlace recibido", "publico", 1, G)
ruta("POST", "/auth/password/change", "Cambiar mi contraseña", "sesion", 1, G)
ruta("POST", "/auth/mfa/setup", "Empezar a activar el doble paso", "sesion", 1, G)
ruta("POST", "/auth/mfa/enable", "Confirmar el doble paso con un código", "sesion", 1, G)
ruta("POST", "/auth/mfa/disable", "Desactivar el doble paso", "sesion", 1, G)
ruta("POST", "/auth/mfa/recovery-codes", "Generar códigos de rescate nuevos", "sesion", 1, G)
ruta("GET", "/auth/invitations/{token}", "Ver una invitación antes de aceptarla", "publico", 1, G)
ruta("POST", "/auth/invitations/{token}/accept", "Aceptar una invitación", "publico", 1, G)

# ───────────────────────── Organización ─────────────────────────
G = "Organización"
ruta("GET", "/organizations", "Organizaciones a las que pertenezco", "sesion", 1, G)
ruta("POST", "/organizations", "Crear una organización", "sesion", 1, G)
ruta("GET", "/organizations/current", "Datos de la organización en la que estoy", "sesion", 1, G)
ruta("PATCH", "/organizations/current", "Cambiar los datos de la organización", "organizacion.administrar", 1, G)
ruta("GET", "/members", "Personas de la organización", "usuarios.gestionar", 1, G, "lista")
ruta("PATCH", "/members/{memberId}", "Cambiar el rol de una persona o su tienda", "usuarios.gestionar", 1, G)
ruta("DELETE", "/members/{memberId}", "Quitar a una persona de la organización", "usuarios.gestionar", 1, G)
fichero("/invitations", "una invitación", "invitaciones", "usuarios.gestionar", "usuarios.gestionar", 1, G, sin=("ver", "cambiar"))
fichero("/roles", "un rol", "roles", "usuarios.gestionar", "organizacion.administrar", 1, G)
ruta("GET", "/permissions", "Catálogo de permisos", "sesion", 1, G)
fichero("/api-keys", "una clave", "claves de la API", "claves_api.gestionar", "claves_api.gestionar", 1, G, sin=("ver", "cambiar"))
ruta("GET", "/audit-logs", "Registro de actividad: quién hizo qué y cuándo", "auditoria.ver", 1, G, "lista")
ruta("GET", "/security-events", "Sucesos de seguridad", "seguridad.ver", 3, G, "lista")

# ───────────────────────── Tiendas ─────────────────────────
G = "Tiendas"
fichero("/stores", "una tienda", "tiendas", "tiendas.ver", "tiendas.gestionar", 1, G, sin=("borrar",), clave="storeId")
ruta("POST", f"{T}/duplicate", "Duplicar una tienda como punto de partida de otra", "tiendas.gestionar", 1, G, "idem")
ruta("POST", f"{T}/archive", "Archivar una tienda", "tiendas.gestionar", 1, G)
ruta("POST", f"{T}/restore", "Recuperar una tienda archivada", "tiendas.gestionar", 1, G)
ruta("GET", f"{T}/settings", "Marca, SEO y configuración de IA de la tienda", "tiendas.ver", 1, G)
ruta("PATCH", f"{T}/settings", "Cambiar la marca, el SEO o la configuración de IA", "tiendas.gestionar", 1, G)
ruta("PUT", f"{T}/languages", "Fijar los idiomas de la tienda", "tiendas.gestionar", 1, G)
ruta("PUT", f"{T}/currencies", "Fijar las monedas de la tienda", "tiendas.gestionar", 1, G)
fichero(f"{T}/tax-classes", "un tipo de impuesto", "tipos de impuesto", "tiendas.ver", "tiendas.gestionar", 1, G, sin=("ver",))
fichero(f"{T}/tax-rates", "un porcentaje de impuesto", "porcentajes de impuesto", "tiendas.ver", "tiendas.gestionar", 1, G, sin=("ver",), clave="porcentajeId")
fichero(f"{T}/payment-methods", "una forma de pago", "formas de pago", "tiendas.ver", "tiendas.gestionar", 1, G, sin=("ver",), clave="formaDePagoId")
ruta("PUT", f"{T}/payment-methods/{{formaDePagoId}}/credentials", "Conectar una forma de pago con tarjeta o banco con las claves de su proveedor (se guardan cifradas y no se vuelven a enseñar)", "tiendas.gestionar", 2, G)
ruta("DELETE", f"{T}/payment-methods/{{formaDePagoId}}/credentials", "Desconectar una forma de pago: se borran sus claves y se desactiva", "tiendas.gestionar", 2, G)
ruta("POST", f"{T}/payment-methods/{{formaDePagoId}}/test", "Comprobar con el proveedor que las claves de una forma de pago valen", "tiendas.gestionar", 2, G)
fichero(f"{T}/shipping-zones", "una zona de envío", "zonas de envío", "tiendas.ver", "tiendas.gestionar", 1, G, sin=("ver",), clave="zonaId")
fichero(f"{T}/shipping-methods", "una forma de envío", "formas de envío", "tiendas.ver", "tiendas.gestionar", 1, G, sin=("ver",), clave="formaDeEnvioId")
fichero(f"{T}/domains", "un dominio", "dominios", "tiendas.ver", "tiendas.gestionar", 2, G, sin=("ver", "cambiar"))
ruta("POST", f"{T}/domains/{{dominioId}}/verify", "Comprobar que el dominio apunta a la tienda", "tiendas.gestionar", 2, G)
ruta("POST", f"{T}/domains/{{dominioId}}/primary", "Hacer principal un dominio", "tiendas.gestionar", 2, G)
ruta("GET", "/storefront/domains/lookup", "De qué tienda es un dominio comprobado (lo usa la tienda pública)", "publico", 2, G)
ruta("GET", "/storefront/domains/tls-allowed", "Si se puede pedir un certificado para un dominio (lo pregunta el servidor web)", "publico", 2, G)
ruta("GET", f"{T}/publications", "Historial de publicaciones de la tienda", "tiendas.ver", 2, G, "lista")
ruta("GET", f"{T}/publish", "Qué le falta a la tienda para publicarla", "tiendas.ver", 2, G)
ruta("POST", f"{T}/publish", "Publicar la tienda", "tiendas.publicar", 2, G, "idem")
ruta("POST", f"{T}/unpublish", "Retirar la tienda de internet", "tiendas.publicar", 2, G)
ruta("POST", f"{T}/publications/{{publicacionId}}/restore", "Volver a una publicación anterior", "tiendas.publicar", 2, G, "idem")

# ───────────────────────── Catálogo ─────────────────────────
G = "Catálogo"
P = fichero(f"{T}/products", "un producto", "productos", "productos.ver", "productos.gestionar", 1, G)
ruta("POST", f"{P}/archive", "Archivar un producto", "productos.gestionar", 1, G)
ruta("POST", f"{P}/duplicate", "Duplicar un producto", "productos.gestionar", 1, G, "idem")
V = fichero(f"{P}/variants", "una variante", "variantes de un producto", "productos.ver", "productos.gestionar", 1, G)
ruta("PUT", f"{V}/prices", "Fijar el precio, el precio anterior y el coste de una variante", "productos.gestionar", 1, G)
ruta("GET", f"{V}/prices", "Precios de una variante y su historial", "productos.ver", 1, G)
ruta("POST", f"{P}/images", "Añadir una foto a un producto (los vídeos llegarán más adelante)", "productos.gestionar", 1, G)
ruta("PUT", f"{P}/images/order", "Ordenar las fotos de un producto", "productos.gestionar", 1, G)
ruta("PATCH", f"{P}/images/{{imagenId}}", "Cambiar el texto de una foto o la variante que enseña", "productos.gestionar", 1, G)
ruta("DELETE", f"{P}/images/{{imagenId}}", "Quitar una foto de un producto", "productos.gestionar", 1, G)
ruta("PUT", f"{P}/categories", "Fijar las categorías de un producto", "productos.gestionar", 1, G)
ruta("GET", f"{P}/bundle/options", "Lo que puede llevar un pack: lo que se envía, con su mismo impuesto, sin archivar y que no es otro pack", "productos.ver", 2, G)
ruta("PUT", f"{P}/bundle", "Convertir un producto en pack con lo que lleva, cambiar lo que lleva o, sin nada, dejar de ser pack", "productos.gestionar", 2, G)
ruta("PUT", f"{P}/relations", "Fijar los productos relacionados", "productos.gestionar", 1, G)
ruta("PUT", f"{V}/digital-file", "Fijar el archivo que se descarga al comprar una variante digital", "productos.gestionar", 1, G)
ruta("PUT", f"{V}/bundle-items", "Fijar de qué se compone un pack", "productos.gestionar", 2, G)
fichero(f"{T}/categories", "una categoría", "categorías", "productos.ver", "productos.gestionar", 1, G)
fichero(f"{T}/attributes", "una característica", "características (talla, color, formato)", "productos.ver", "productos.gestionar", 1, G, sin=("ver",))
ruta("GET", f"{T}/translations", "Cuánto hay traducido, por revisar y sin traducir en cada idioma de la tienda, y si la IA está conectada", "tiendas.ver", 2, G)
ruta("GET", f"{T}/translations/{{language}}", "Los textos de un grupo en un idioma: el original, su traducción y su estado", "tiendas.ver", 2, G)
ruta("PUT", f"{T}/translations/{{language}}", "Escribir o corregir una traducción a mano. Queda revisada y se ve en la tienda", "tiendas.gestionar", 2, G)
ruta("POST", f"{T}/translations/{{language}}/propose", "Pedir a la IA que proponga traducciones. Quedan por revisar: no se ven en la tienda", "tiendas.gestionar", 2, G)
ruta("POST", f"{T}/translations/{{language}}/review", "Dar por buenas las propuestas de la IA", "tiendas.gestionar", 2, G)
ruta("POST", f"{T}/translations/{{language}}/remove", "Quitar unas traducciones", "tiendas.gestionar", 2, G)

G = "Archivos"
ruta("POST", f"{T}/assets", "Apuntar un archivo para subirlo (devuelve dónde subirlo)", "productos.gestionar", 1, G)
ruta("PUT", f"{T}/assets/{{archivoId}}/content", "Subir el contenido de un archivo apuntado: se comprueba qué es mirando su contenido", "productos.gestionar", 1, G)
ruta("GET", f"{T}/assets/{{archivoId}}/content", "Ver o descargar un archivo", "productos.ver", 1, G)
ruta("POST", f"{T}/assets/{{archivoId}}/complete", "Confirmar que un archivo subido directamente al almacén ha llegado (subida directa, para archivos muy grandes)", "productos.gestionar", 2, G)
ruta("GET", f"{T}/assets", "Lista de archivos", "productos.ver", 1, G, "lista")
ruta("DELETE", f"{T}/assets/{{archivoId}}", "Borrar un archivo", "productos.gestionar", 1, G)

# ───────────────────────── Existencias y compras ─────────────────────────
G = "Existencias"
fichero("/warehouses", "un almacén", "almacenes", "existencias.ver", "existencias.gestionar", 1, G)
ruta("PUT", f"{T}/warehouses", "Fijar qué almacenes usa la tienda", "existencias.gestionar", 1, G)
ruta("GET", f"{T}/inventory", "Existencias de la tienda por variante y almacén", "existencias.ver", 1, G, "lista")
ruta("POST", f"{T}/inventory/adjustments", "Ajustar existencias a mano, con su motivo", "existencias.gestionar", 1, G, "idem")
ruta("POST", f"{T}/inventory/transfers", "Mover existencias de un almacén a otro", "existencias.gestionar", 1, G, "idem")
ruta("GET", f"{T}/inventory/movements", "Entradas y salidas de existencias", "existencias.ver", 1, G, "lista")
ruta("PATCH", f"{T}/inventory/{{varianteId}}/threshold", "Fijar a partir de cuántas unidades avisar", "existencias.gestionar", 1, G)
G = "Compras"
fichero("/suppliers", "un proveedor", "proveedores", "existencias.ver", "compras.gestionar", 1, G)
ruta("PUT", f"{T}/variants/{{varianteId}}/suppliers", "Fijar qué proveedores sirven una variante", "compras.gestionar", 1, G)
C = fichero("/purchase-orders", "un pedido de compra", "pedidos de compra", "existencias.ver", "compras.gestionar", 1, G, clave="pedidoDeCompraId")
ruta("POST", f"{C}/send", "Dar por enviado al proveedor un pedido de compra", "compras.gestionar", 1, G)
ruta("POST", f"{C}/receive", "Apuntar lo recibido de un pedido de compra", "compras.gestionar", 1, G, "idem")

# ───────────────────────── Clientes ─────────────────────────
G = "Clientes"
K = fichero(f"{T}/customers", "un cliente", "clientes", "clientes.ver", "clientes.gestionar", 1, G, sin=("borrar",))
fichero(f"{K}/addresses", "una dirección", "direcciones de un cliente", "clientes.ver", "clientes.gestionar", 1, G, sin=("ver",))
ruta("GET", f"{K}/consents", "Permisos que ha dado y retirado un cliente", "clientes.ver", 1, G)
ruta("POST", f"{K}/consents", "Apuntar un permiso dado o retirado", "clientes.gestionar", 1, G)
ruta("GET", f"{K}/orders", "Pedidos de un cliente", "pedidos.ver", 1, G, "lista")
ruta("POST", f"{K}/anonymize", "Borrar los datos personales de un cliente (derecho al olvido)", "clientes.gestionar", 1, G, "idem")
ruta("GET", f"{K}/export", "Todos los datos de un cliente, para entregárselos", "clientes.exportar", 1, G)
fichero(f"{T}/segments", "un grupo de clientes", "grupos de clientes", "clientes.ver", "clientes.gestionar", 1, G, clave="grupoId")

# ───────────────────────── Pedidos y pagos ─────────────────────────
G = "Pedidos"
O = fichero(f"{T}/orders", "un pedido", "pedidos", "pedidos.ver", "pedidos.gestionar", 1, G, sin=("borrar", "crear"))
ruta("POST", f"{T}/orders", "Crear un pedido a mano", "pedidos.gestionar", 1, G, "idem")
ruta("POST", f"{O}/cancel", "Cancelar un pedido", "pedidos.gestionar", 1, G, "idem")
ruta("GET", f"{O}/history", "Cambios de estado de un pedido", "pedidos.ver", 1, G)
ruta("POST", f"{O}/shipments", "Crear un envío", "pedidos.gestionar", 1, G, "idem")
ruta("PATCH", f"{O}/shipments/{{envioId}}", "Cambiar el estado o el seguimiento de un envío", "pedidos.gestionar", 1, G)
ruta("POST", f"{O}/returns", "Abrir una devolución", "pedidos.gestionar", 1, G, "idem")
ruta("PATCH", f"{O}/returns/{{devolucionId}}", "Aprobar, rechazar o recibir una devolución", "pedidos.gestionar", 1, G)
ruta("GET", f"{O}/invoices", "Facturas de un pedido", "pedidos.ver", 1, G)
ruta("POST", f"{O}/invoices", "Emitir la factura de un pedido", "facturas.emitir", 1, G, "idem")
ruta("POST", f"{O}/invoices/{{facturaId}}/rectify", "Emitir una factura rectificativa", "facturas.emitir", 1, G, "idem")
ruta("GET", f"{O}/invoices/{{facturaId}}/pdf", "Descargar una factura en PDF", "pedidos.ver", 1, G)
ruta("POST", f"{O}/downloads", "Dar los enlaces de descarga que falten (por ejemplo, si el archivo se subió después de cobrar)", "pedidos.gestionar", 1, G)
ruta("POST", f"{O}/downloads/{{descargaId}}/link", "Hacer un enlace de descarga nuevo para mandárselo al cliente (el anterior deja de valer)", "pedidos.gestionar", 1, G)
ruta("POST", f"{O}/downloads/{{descargaId}}/extend", "Dar más descargas o más días a un enlace de descarga", "pedidos.gestionar", 1, G)
ruta("GET", f"{T}/invoices", "Facturas y rectificativas de la tienda", "pedidos.ver", 1, G, "lista")
ruta("GET", f"{T}/invoices/{{facturaId}}", "Ver una factura", "pedidos.ver", 1, G)
G = "Pagos"
ruta("GET", f"{O}/payments", "Cobros y reembolsos de un pedido", "pagos.ver", 1, G)
ruta("POST", f"{O}/payments", "Empezar un cobro con el proveedor de pagos", "pagos.reembolsar", 1, G, "idem")
ruta("POST", f"{T}/payments/{{pagoId}}/capture", "Cobrar un pago que estaba solo autorizado", "pagos.reembolsar", 1, G, "idem")
ruta("POST", f"{T}/payments/{{pagoId}}/refunds", "Reembolsar un cobro, entero o en parte", "pagos.reembolsar", 1, G, "idem")
ruta("POST", "/payments/webhooks/{provider}", "Aviso del proveedor de pagos. Se comprueba su firma y no se atiende dos veces", "firma", 1, G)

# ───────────────────────── Traer y sacar datos ─────────────────────────
G = "Datos"
ruta("POST", f"{T}/imports", "Comprobar un CSV de productos o clientes (sin guardar nada) o empezar a importarlo. Entiende el CSV de ZOCO y el de Shopify", "datos.importar", 1, G, "idem")
ruta("GET", f"{T}/imports", "Importaciones hechas y en marcha", "datos.importar", 1, G, "lista")
ruta("GET", f"{T}/imports/{{importacionId}}", "Avance de una importación", "datos.importar", 1, G)
ruta("GET", f"{T}/imports/{{importacionId}}/errors", "Filas que no se han podido traer, con el motivo", "datos.importar", 1, G, "lista")
ruta("POST", f"{T}/imports/{{importacionId}}/cancel", "Parar una importación", "datos.importar", 1, G)
ruta("POST", "/exports", "Exportar productos, clientes o pedidos de una tienda a un archivo CSV (para Excel o estándar)", "clientes.exportar", 1, G, "idem")
ruta("GET", "/exports", "Exportaciones pedidas", "clientes.exportar", 1, G, "lista")
ruta("GET", "/exports/{exportacionId}", "Estado de una exportación y enlace de descarga", "clientes.exportar", 1, G)
ruta("GET", "/exports/{exportacionId}/download", "Descargar el archivo de una exportación (durante 7 días)", "clientes.exportar", 1, G)

# ───────────────────────── Descuentos ─────────────────────────
G = "Descuentos"
D = fichero(f"{T}/discounts", "un descuento", "descuentos", "productos.ver", "descuentos.gestionar", 2, G)
fichero(f"{D}/coupons", "un cupón", "cupones de un descuento", "productos.ver", "descuentos.gestionar", 2, G, sin=("ver",))
ruta("GET", f"{T}/gift-cards", "Lista de tarjetas regalo", "pagos.ver", 2, G, "lista")
ruta("POST", f"{T}/gift-cards", "Crear una tarjeta regalo. El código se enseña una sola vez", "descuentos.gestionar", 2, G, "idem")
ruta("GET", f"{T}/gift-cards/{{tarjetaId}}", "Ver una tarjeta regalo y sus movimientos", "pagos.ver", 2, G)
ruta("POST", f"{T}/gift-cards/{{tarjetaId}}/disable", "Anular una tarjeta regalo", "descuentos.gestionar", 2, G)
ruta("POST", f"{T}/orders/{{pedidoId}}/gift-card/refund", "Devolver a su tarjeta regalo un pedido que la tarjeta pagó entero", "pagos.reembolsar", 2, G, "idem")

# ───────────────────────── Diseño de la tienda ─────────────────────────
G = "Diseño"
H = fichero(f"{T}/themes", "un tema", "temas", "tiendas.ver", "diseno.editar", 2, G)
ruta("POST", f"{H}/activate", "Activar un tema", "diseno.editar", 2, G)
ruta("PUT", f"{H}/draft", "Guardar el borrador del constructor visual (lo ve la vista previa, no el público)", "diseno.editar", 2, G)
ruta("POST", f"{H}/draft/publish", "Publicar el borrador del constructor visual", "diseno.editar", 2, G, "idem")
ruta("DELETE", f"{H}/draft", "Descartar el borrador del constructor visual", "diseno.editar", 2, G)
# La biblioteca de plantillas de la organización (fase 4).
B = "/library/templates"
ruta("GET", B, "La biblioteca de plantillas de la organización, con las tiendas donde se usa cada una", "tiendas.ver", 4, G)
ruta("POST", B, "Guardar una plantilla nueva: en blanco sobre una de serie o con el aspecto de un tema de una tienda", "diseno.editar", 4, G)
ruta("POST", B + "/import", "Importar una plantilla de un archivo: una de ZOCO exportada, un tema de Shopify en ZIP o una web o proyecto en ZIP. Solo se leen datos: nada se ejecuta", "diseno.editar", 4, G)
ruta("GET", B + "/{templateId}", "Una plantilla de la biblioteca, con sus versiones y dónde se usa", "tiendas.ver", 4, G)
ruta("GET", B + "/{templateId}/export", "Descargar una plantilla de la biblioteca en un archivo, para guardarla o llevarla a otro ZOCO", "tiendas.ver", 4, G)
ruta("PATCH", B + "/{templateId}", "Cambiar el nombre o la descripción de una plantilla", "diseno.editar", 4, G)
ruta("DELETE", B + "/{templateId}", "Borrar una plantilla de la biblioteca. Las tiendas que la usan no cambian", "diseno.editar", 4, G)
ruta("POST", B + "/{templateId}/versions", "Guardar una versión nueva con el aspecto que tiene ahora un tema de una tienda", "diseno.editar", 4, G)
ruta("POST", B + "/{templateId}/restore", "Volver a una versión anterior (se guarda como versión nueva)", "diseno.editar", 4, G)
ruta("POST", B + "/{templateId}/duplicate", "Duplicar una plantilla", "diseno.editar", 4, G, "idem")
ruta("POST", B + "/{templateId}/apply", "Poner una plantilla en una o varias tiendas, como tema guardado de cada una, y activarla si se pide", "diseno.editar", 4, G)
A = fichero(f"{T}/pages", "una página", "páginas", "tiendas.ver", "diseno.editar", 2, G)
ruta("GET", f"{A}/versions", "Versiones guardadas de una página", "tiendas.ver", 2, G, "lista")
ruta("POST", f"{A}/versions", "Guardar una versión nueva de una página (se valida el formato)", "diseno.editar", 2, G)
ruta("GET", f"{A}/versions/{{versionId}}", "Ver una versión de una página", "tiendas.ver", 2, G)
ruta("POST", f"{A}/versions/{{versionId}}/restore", "Recuperar una versión anterior como borrador", "diseno.editar", 2, G)
fichero(f"{T}/sections", "una sección guardada", "secciones guardadas", "tiendas.ver", "diseno.editar", 2, G, clave="seccionId")
ruta("GET", "/components", "Catálogo de piezas para montar páginas", "sesion", 2, G)
ruta("GET", "/templates", "Plantillas que se pueden elegir para una tienda", "sesion", 2, G)
ruta("GET", f"{T}/menus", "Los dos menús de la tienda (el de arriba y el del pie)", "tiendas.ver", 2, G)
ruta("GET", f"{T}/menus/{{menu}}", "Ver un menú («principal» o «pie»)", "tiendas.ver", 2, G)
ruta("PUT", f"{T}/menus/{{menu}}", "Guardar un menú entero, con sus enlaces en orden", "diseno.editar", 2, G)
ruta("DELETE", f"{T}/menus/{{menu}}", "Quitar el menú propio: la tienda vuelve al de siempre", "diseno.editar", 2, G)
fichero(f"{T}/redirects", "una redirección", "redirecciones", "tiendas.ver", "diseno.editar", 2, G, sin=("ver",))
ruta("POST", f"{T}/preview-links", "Crear un enlace privado para ver la tienda sin publicarla", "diseno.editar", 2, G)
ruta("POST", f"{T}/preview-links/builder", "La dirección con la que el constructor visual enseña la tienda dentro del panel, con los cambios sin publicar", "diseno.editar", 2, G)
ruta("DELETE", f"{T}/preview-links", "Anular todos los enlaces de vista previa dados hasta ahora", "diseno.editar", 2, G)

# ───────────────────────── Tienda pública ─────────────────────────
G = "Tienda pública"
ruta("GET", f"{E}", "Datos públicos de la tienda: nombre, marca, idiomas y monedas", "publico", 2, G)
ruta("GET", f"{E}/pages/{{slug}}", "Una página publicada", "publico", 2, G)
ruta("GET", f"{E}/menus/{{key}}", "Un menú de la tienda", "publico", 2, G)
ruta("GET", f"{E}/products", "Productos a la venta, con filtros", "publico", 2, G, "lista")
ruta("GET", f"{E}/products/{{slug}}", "Un producto a la venta", "publico", 2, G)
ruta("GET", f"{E}/categories", "Categorías de la tienda", "publico", 2, G)
ruta("GET", f"{E}/categories/{{slug}}", "Una categoría con sus productos", "publico", 2, G, "lista")
ruta("GET", f"{E}/images/{{archivoId}}", "Una foto de un producto a la venta", "publico", 2, G)
ruta("POST", f"{E}/carts", "Crear un carrito", "publico", 2, G)
ruta("GET", f"{E}/carts/{{cartToken}}", "Ver un carrito con sus importes calculados", "publico", 2, G)
ruta("POST", f"{E}/carts/{{cartToken}}/items", "Añadir un producto al carrito", "publico", 2, G)
ruta("PATCH", f"{E}/carts/{{cartToken}}/items/{{lineaId}}", "Cambiar la cantidad de una línea", "publico", 2, G)
ruta("DELETE", f"{E}/carts/{{cartToken}}/items/{{lineaId}}", "Quitar una línea del carrito", "publico", 2, G)
ruta("POST", f"{E}/carts/{{cartToken}}/coupon", "Aplicar un cupón al carrito", "publico", 2, G)
ruta("DELETE", f"{E}/carts/{{cartToken}}/coupon", "Quitar el cupón del carrito", "publico", 2, G)
ruta("POST", f"{E}/carts/{{cartToken}}/gift-card", "Usar una tarjeta regalo en el carrito", "publico", 2, G)
ruta("DELETE", f"{E}/carts/{{cartToken}}/gift-card", "Quitar la tarjeta regalo del carrito", "publico", 2, G)
ruta("GET", f"{E}/carts/{{cartToken}}/shipping-options", "Formas de envío posibles para una dirección", "publico", 2, G)
ruta("POST", f"{E}/carts/{{cartToken}}/checkout", "Pasar el carrito a pedido y empezar el pago", "publico", 2, G, "idem")
ruta("GET", f"{E}/orders/{{orderToken}}", "Ver un pedido con el enlace recibido por correo", "publico", 2, G)
ruta("POST", f"{E}/orders/{{orderToken}}/pay", "Empezar (o volver a intentar) el pago con tarjeta o desde el banco de un pedido: dice adónde mandar a quien compra", "publico", 2, G)
ruta("POST", f"{E}/orders/{{orderToken}}/pay/check", "Preguntar al proveedor cómo va el pago de un pedido (al volver de su página)", "publico", 2, G)
ruta("GET", f"{E}/downloads/{{downloadToken}}", "Descargar un producto digital comprado", "publico", 1, G)
ruta("POST", f"{E}/customers/register", "Crear una cuenta de cliente", "publico", 2, G)
ruta("POST", f"{E}/customers/login-code", "Mandar un código por correo para entrar como cliente", "publico", 2, G)
ruta("POST", f"{E}/customers/login", "Entrar como cliente (con código o contraseña)", "publico", 2, G)
ruta("POST", f"{E}/customers/logout", "Salir de la cuenta de cliente", "cliente", 2, G)
ruta("GET", f"{E}/customers/me", "Mis datos de cliente", "cliente", 2, G)
ruta("PATCH", f"{E}/customers/me", "Cambiar mis datos de cliente", "cliente", 2, G)
ruta("POST", f"{E}/customers/me/password", "Poner o cambiar mi contraseña de cliente", "cliente", 2, G)
ruta("GET", f"{E}/customers/me/orders", "Mis pedidos", "cliente", 2, G, "lista")
ruta("GET", f"{E}/customers/me/orders/{{number}}", "Uno de mis pedidos", "cliente", 2, G)
ruta("POST", f"{E}/customers/me/orders/{{number}}/pay", "Empezar (o volver a intentar) el pago con tarjeta o desde el banco de uno de mis pedidos", "cliente", 2, G)
ruta("POST", f"{E}/customers/me/orders/{{number}}/pay/check", "Preguntar al proveedor cómo va el pago de uno de mis pedidos (al volver de su página)", "cliente", 2, G)
ruta("GET", f"{E}/customers/me/downloads", "Mis descargas", "cliente", 2, G)
ruta("POST", f"{E}/customers/me/downloads/{{downloadId}}/link", "Un enlace para descargar ahora uno de mis productos digitales", "cliente", 2, G)
ruta("POST", f"{E}/consents", "Guardar los permisos de un visitante (publicidad, analítica)", "publico", 2, G)
ruta("POST", f"{E}/events", "Apuntar lo que pasa en la tienda para la analítica (sin datos personales)", "publico", 3, G)

# ───────────────────────── Centro de mando ─────────────────────────
G = "Analítica"
ruta("GET", "/overview", "La pantalla de inicio: lo cobrado hoy y este mes, lo que hay por hacer (por preparar, por cobrar, pocas unidades) y los últimos pedidos, en las tiendas a las que llega quien llama", "pedidos.ver", 3, G)
ruta("GET", "/analytics/overview", "Cifras de todas las tiendas: vendido, cobrado, margen, pedidos y conversión", "analitica.ver", 3, G)
ruta("GET", "/analytics/stores", "Comparativa entre tiendas", "analitica.ver", 3, G)
ruta("GET", "/analytics/timeseries", "Evolución día a día de una cifra, por tienda", "analitica.ver", 3, G)
ruta("GET", f"{T}/analytics/summary", "Cifras de una tienda en un periodo, comparadas con el anterior", "analitica.ver", 3, G)
ruta("GET", f"{T}/analytics/products", "Productos más vendidos y más rentables", "analitica.ver", 3, G, "lista")
ruta("GET", f"{T}/analytics/funnel", "Embudo: visitas, carritos, pagos empezados y compras", "analitica.ver", 3, G)
ruta("GET", f"{T}/analytics/breakdown", "Reparto por canal, país o dispositivo", "analitica.ver", 3, G)
G = "Informes"
I = fichero("/reports", "un informe", "informes", "analitica.ver", "informes.gestionar", 3, G)
ruta("POST", f"{I}/run", "Generar un informe ahora", "informes.gestionar", 3, G, "idem")
ruta("GET", f"{I}/runs", "Veces que se ha generado un informe, con su archivo", "analitica.ver", 3, G, "lista")
G = "Alertas"
fichero("/alert-rules", "una regla de alerta", "reglas de alerta", "analitica.ver", "alertas.gestionar", 3, G, sin=("ver",), clave="reglaId")
ruta("GET", "/alerts", "Alertas levantadas", "analitica.ver", 3, G, "lista")
ruta("POST", "/alerts/{alertaId}/acknowledge", "Darse por enterado de una alerta", "alertas.gestionar", 3, G)
ruta("POST", "/alerts/{alertaId}/resolve", "Dar por resuelta una alerta", "alertas.gestionar", 3, G)
ruta("GET", "/notifications", "Mis avisos", "sesion", 3, G, "lista")
ruta("POST", "/notifications/{avisoId}/read", "Marcar un aviso como leído", "sesion", 3, G)
ruta("POST", "/notifications/read-all", "Marcar todos mis avisos como leídos", "sesion", 3, G)

# ───────────────────────── Sucesos que la plataforma anuncia por dentro ─────────────────────────
SUCESOS = [
    ("store.created", 1, "Se crea una tienda"), ("store.published", 2, "Se publica una tienda"),
    ("product.created", 1, "Se crea un producto"), ("product.updated", 1, "Cambia un producto"),
    ("inventory.low_stock", 1, "Una variante baja de su mínimo"), ("inventory.out_of_stock", 1, "Una variante se agota"),
    ("customer.created", 1, "Se da de alta un cliente"), ("customer.anonymized", 1, "Se borran los datos personales de un cliente"),
    ("order.created", 1, "Se crea un pedido"), ("order.paid", 1, "Se cobra un pedido"), ("order.cancelled", 1, "Se cancela un pedido"),
    ("order.fulfilled", 1, "Se envía o se entrega todo un pedido"), ("order.partially_fulfilled", 1, "Sale una parte de un pedido"),
    ("shipment.delivered", 1, "Llega un paquete a su destino"), ("order.refunded", 1, "Se reembolsa un pedido"),
    ("payment.failed", 1, "Falla un cobro"), ("payment.unexpected", 1, "Llega un cobro de más (de un pedido cancelado o ya cobrado)"), ("return.requested", 1, "Un cliente pide una devolución"),
    ("import.completed", 1, "Termina una importación"), ("cart.abandoned", 2, "Un carrito se queda sin terminar"),
    ("discount.redeemed", 2, "Un pedido usa un descuento"), ("gift_card.redeemed", 2, "Se gasta una tarjeta regalo"),
    ("download.granted", 1, "Se entrega un producto digital"), ("alert.raised", 3, "Se levanta una alerta"),
    ("report.generated", 3, "Se genera un informe"), ("theme.activated", 2, "Cambia el aspecto de una tienda"), ("theme.published", 2, "Se publican los cambios del constructor visual"),
]

# ───────────────────────── Errores ─────────────────────────
ERRORES = [
    (400, "peticion.invalida", "La petición no se entiende"),
    (401, "acceso.requerido", "Hay que entrar"),
    (401, "acceso.sesion_caducada", "La sesión ha caducado"),
    (401, "acceso.datos_incorrectos", "El correo, la contraseña o el código no son correctos"),
    (403, "acceso.sin_permiso", "No tienes permiso para hacer esto"),
    (403, "acceso.doble_paso_requerido", "Hace falta el segundo paso"),
    (404, "no_encontrado", "No existe, o no es de tu organización"),
    (409, "conflicto", "Choca con algo que ya existe"),
    (409, "idempotencia.en_curso", "Esa misma petición se está atendiendo"),
    (422, "validacion", "Algún dato no es válido. Se dice cuál y por qué"),
    (422, "idempotencia.distinta", "Esa clave ya se usó con otros datos"),
    (422, "existencias.insuficientes", "No hay existencias suficientes"),
    (422, "pago.rechazado", "El proveedor ha rechazado el pago"),
    (429, "demasiadas_peticiones", "Demasiadas peticiones. Se dice cuándo volver a intentarlo"),
    (500, "error_interno", "Algo ha fallado en el servidor. Se da un código para localizarlo"),
    (503, "servicio_no_disponible", "Un servicio del que depende no responde"),
]

# Límite de peticiones por minuto. Son valores de partida: se ajustan con el uso real.
LIMITES = [
    ("Entrar, segundo paso y cambio de contraseña", "5 por dirección de internet y 5 por correo"),
    ("Resto del panel, con sesión", "300 por persona"),
    ("Claves de la API", "600 por clave"),
    ("Buscar y pedir actualizaciones del programa", "12 cada diez minutos por persona"),
    ("Tienda pública: lectura", "600 por dirección de internet"),
    ("Tienda pública: carrito y pago", "60 por dirección de internet"),
    ("Apuntar sucesos de analítica", "120 por visitante"),
    ("Avisos del proveedor de pagos", "Sin límite, pero con firma obligatoria"),
]

# La inteligencia (fase 5): el asistente de cada pantalla, los agentes, lo que han trabajado y lo que dejan preparado.
G = "Inteligencia"
ruta("GET", "/ai", "Cómo está la IA: si está conectada, si está parada, cuánto ha gastado este mes y cuántas propuestas esperan", "ia.usar", 5, G)
ruta("PATCH", "/ai", "Parar o reanudar la IA de la organización, o cambiar su tope de gasto del mes", "ia.gestionar", 5, G)
ruta("GET", "/ai/agents", "Los agentes: de qué se ocupa cada uno, qué herramientas tiene y hasta dónde puede llegar", "ia.usar", 5, G)
ruta("PATCH", "/ai/agents/{agentKey}", "Encender o apagar un agente, bajarle el nivel o darle instrucciones propias", "ia.gestionar", 5, G)
ruta("POST", "/ai/runs", "Preguntar al asistente. Contesta enseguida con la ejecución; cómo avanza se mira aparte", "ia.usar", 5, G)
ruta("GET", "/ai/runs", "Lo que ha trabajado la IA: cada pregunta con su respuesta y lo que costó", "ia.usar", 5, G, "lista")
ruta("GET", "/ai/runs/{runId}", "Una ejecución, con los pasos que ha dado y las propuestas que ha dejado", "ia.usar", 5, G)
ruta("POST", "/ai/runs/{runId}/stop", "Parar una ejecución que está trabajando", "ia.usar", 5, G)
ruta("GET", "/ai/proposals", "Los cambios que la IA ha dejado preparados", "ia.usar", 5, G, "lista")
ruta("POST", "/ai/proposals/{proposalId}/approve", "Aprobar una propuesta: se hace el cambio, con los permisos de quien la aprueba", "ia.usar", 5, G)
ruta("POST", "/ai/proposals/{proposalId}/discard", "Descartar una propuesta: no se cambia nada", "ia.usar", 5, G)
ruta("GET", "/ai/memories", "Lo que la IA tiene apuntado de la organización: cómo quiere que trabaje, datos del negocio y decisiones", "ia.usar", 5, G, "lista")
ruta("POST", "/ai/memories", "Apuntar a mano una nota en la memoria de la IA", "ia.gestionar", 5, G)
ruta("DELETE", "/ai/memories/{memoryId}", "Borrar una nota de la memoria de la IA", "ia.gestionar", 5, G)
