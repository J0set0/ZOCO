# ZOCO · Diseño de la base de datos de las fases 1 a 3.
#
# Este archivo es la única fuente del diseño. De aquí salen, con «python3 diseno/generar.py»:
#   - diseno/fases-1-3.prisma        el esquema completo (lo actual más lo nuevo)
#   - diseno/fases-1-3.reglas.sql    permisos, separación entre organizaciones y comprobaciones
#   - docs/BASE_DE_DATOS_FASES_1_3.md la lista de tablas para leer
#
# Cuando una fase se construya de verdad, su bloque pasa a prisma/schema.prisma con su migración
# y se borra de aquí.
#
# Ámbitos de una tabla:
#   tienda     datos de una tienda (lleva organization_id y store_id)
#   tienda?    datos de la organización que pueden ser de una tienda concreta (store_id opcional)
#   org        datos de la organización, comunes a sus tiendas
#   persona    datos de una persona con acceso (su sesión, sus códigos)
#   reservada  la aplicación no la toca: solo a través de funciones de acceso
#   sistema    filas comunes de sistema más las propias de cada organización
#   seguridad  sucesos de seguridad: pueden no tener organización (un intento de entrada fallido)

ENUMS = {}
TABLAS = []


def enum(nombre, tabla, valores):
    ENUMS[nombre] = (tabla, valores.split())


def c(nombre, tipo, defecto=None, nulo=False):
    """Una columna. Tipos: texto, codigo (texto que no distingue mayúsculas), entero, grande, si_no, dinero, tasa, numero, fecha_hora, fecha, json,
    moneda, pais, correo, textos, ip, uuid, o el nombre de una lista cerrada."""
    return {"nombre": nombre, "tipo": tipo, "defecto": defecto, "nulo": nulo}


def r(nombre, tabla, nulo=False, borrar=None):
    """Una referencia a otra tabla. La columna se llama «<nombre>_id»."""
    return {"nombre": nombre, "tabla": tabla, "nulo": nulo, "borrar": borrar}


def t(modelo, tabla, fase, ambito, que, campos=(), refs=(), unicos=(), indices=(), borrado="directo",
      solo_anadir=False, sin_borrar=False, sin_actualizar=False, sql=()):
    TABLAS.append(dict(modelo=modelo, tabla=tabla, fase=fase, ambito=ambito, que=que, campos=list(campos),
                       refs=list(refs), unicos=list(unicos), indices=list(indices), borrado=borrado,
                       solo_anadir=solo_anadir, sin_borrar=sin_borrar or solo_anadir,
                       sin_actualizar=sin_actualizar or solo_anadir, sql=list(sql)))


# Tablas que ya existen (migraciones 1 y 2) y lo que el diseño les añade.
EXISTENTES = {
    "organizations": ("Organization", "raiz"), "users": ("User", "global"), "roles": ("Role", "sistema"),
    "permissions": ("Permission", "global"), "role_permissions": ("RolePermission", "global"),
    "memberships": ("Membership", "org"), "stores": ("Store", "org"), "store_domains": ("StoreDomain", "tienda"),
    "store_settings": ("StoreSettings", "tienda"), "audit_logs": ("AuditLog", "tienda?"),
}
COLUMNAS_NUEVAS = {
    "User": [c("email_verified_at", "fecha_hora", nulo=True), c("last_login_at", "fecha_hora", nulo=True),
             c("mfa_enabled_at", "fecha_hora", nulo=True)],
    "Store": [c("country", "pais", "ES"), c("timezone", "texto", "Europe/Madrid"), c("prices_include_tax", "si_no", True),
              c("published_at", "fecha_hora", nulo=True), c("duplicated_from_store_id", "uuid", nulo=True)],
    "StoreDomain": [c("verification_token", "texto", nulo=True), c("verified_at", "fecha_hora", nulo=True),
                    c("ssl_issued_at", "fecha_hora", nulo=True), c("ssl_expires_at", "fecha_hora", nulo=True)],
}

# Permisos nuevos (los cuatro primeros ya existen). clave: (descripción, también para «Solo lectura»)
PERMISOS = {
    "organizacion.administrar": ("Cambiar los datos y los usuarios de la organización", False),
    "tiendas.ver": ("Ver las tiendas", True),
    "tiendas.gestionar": ("Crear, editar, publicar y archivar tiendas", False),
    "auditoria.ver": ("Consultar el registro de actividad", False),
    "usuarios.gestionar": ("Invitar personas y cambiar sus permisos", False),
    "claves_api.gestionar": ("Crear y anular claves de la API", False),
    "seguridad.ver": ("Ver los sucesos de seguridad", False),
    "tiendas.publicar": ("Publicar una tienda y volver a una publicación anterior", False),
    "productos.ver": ("Ver productos, categorías y precios", True),
    "productos.gestionar": ("Crear y cambiar productos, variantes, precios y archivos", False),
    "existencias.ver": ("Ver almacenes y existencias", True),
    "existencias.gestionar": ("Ajustar existencias y gestionar almacenes", False),
    "compras.gestionar": ("Gestionar proveedores y pedidos de compra", False),
    "clientes.ver": ("Ver clientes", True),
    "clientes.gestionar": ("Crear, cambiar y anonimizar clientes", False),
    "clientes.exportar": ("Exportar datos de clientes", False),
    "pedidos.ver": ("Ver pedidos, envíos y devoluciones", True),
    "pedidos.gestionar": ("Crear y cambiar pedidos, envíos y devoluciones", False),
    "pagos.ver": ("Ver pagos y reembolsos", True),
    "pagos.reembolsar": ("Cobrar y reembolsar", False),
    "facturas.emitir": ("Emitir facturas y facturas rectificativas", False),
    "diseno.editar": ("Editar temas, páginas, secciones y menús", False),
    "analitica.ver": ("Ver la analítica y las comparativas", True),
    "informes.gestionar": ("Crear y programar informes", False),
    "alertas.gestionar": ("Configurar alertas y atenderlas", False),
    "datos.importar": ("Traer productos, clientes y pedidos de un archivo o de otra tienda", False),
    "descuentos.gestionar": ("Crear descuentos, cupones y tarjetas regalo", False),
    "ia.usar": ("Preguntar a la IA y aprobar o descartar lo que propone", False),
    "ia.gestionar": ("Parar la IA, fijar cuánto puede gastar y cambiar sus agentes y su memoria", False),
}

# ───────────────────────── Listas cerradas ─────────────────────────
enum("TokenPurpose", "token_purpose", "password_reset email_verification")
enum("Severity", "severity", "info warning critical")
enum("AssetKind", "asset_kind", "image video document font download")
enum("ProductStatus", "product_status", "draft active archived")
enum("ProductDelivery", "product_delivery", "shipped download")
enum("ProductRelationKind", "product_relation_kind", "related upsell cross_sell")
enum("StockMovementReason", "stock_movement_reason", "purchase sale return adjustment transfer_in transfer_out")
enum("ReservationStatus", "reservation_status", "active consumed released expired")
enum("PurchaseOrderStatus", "purchase_order_status", "draft sent partially_received received cancelled")
enum("ConsentPurpose", "consent_purpose", "terms privacy marketing_email marketing_sms analytics")
enum("CartStatus", "cart_status", "open converted abandoned")
enum("OrderStatus", "order_status", "pending confirmed processing completed cancelled")
enum("OrderPaymentStatus", "order_payment_status", "unpaid authorized paid partially_refunded refunded failed")
enum("FulfillmentStatus", "fulfillment_status", "unfulfilled partially_fulfilled fulfilled returned")
enum("PaymentState", "payment_state", "pending authorized captured failed cancelled")
enum("RefundStatus", "refund_status", "pending succeeded failed")
enum("ShipmentStatus", "shipment_status", "pending shipped in_transit delivered failed returned")
enum("ReturnStatus", "return_status", "requested approved rejected received refunded")
enum("InvoiceKind", "invoice_kind", "invoice credit_note")
enum("AddressKind", "address_kind", "billing shipping")
enum("PageKind", "page_kind", "home product category cart checkout account legal custom not_found")
enum("PageStatus", "page_status", "draft published")
enum("LinkKind", "link_kind", "page product category url")
enum("ReportRunStatus", "report_run_status", "queued running done failed")
enum("AlertStatus", "alert_status", "open acknowledged resolved")
enum("JobStatus", "job_status", "queued running done failed cancelled")
enum("DiscountKind", "discount_kind", "percentage fixed_amount free_shipping buy_x_get_y")

NO_NEGATIVO = lambda tabla, *cols: [f'ALTER TABLE "{tabla}" ADD CONSTRAINT "{tabla}_{col}_no_negativo" CHECK ("{col}" >= 0);' for col in cols]
POSITIVO = lambda tabla, col: [f'ALTER TABLE "{tabla}" ADD CONSTRAINT "{tabla}_{col}_positivo" CHECK ("{col}" > 0);']
UNO_POR = lambda tabla, nombre, cols, donde: [f'CREATE UNIQUE INDEX "{tabla}_{nombre}" ON "{tabla}" ({cols}) WHERE {donde};']

# ═════════════════════════ FASE 1 · Acceso y seguridad ═════════════════════════
t("Session", "sessions", 1, "persona", "Sesiones abiertas de cada persona. Se guarda la huella de la clave de sesión, nunca la clave",
  [c("token_hash", "texto"), c("ip", "ip", nulo=True), c("user_agent", "texto", nulo=True), c("mfa_verified_at", "fecha_hora", nulo=True),
   c("last_seen_at", "fecha_hora", "now"), c("expires_at", "fecha_hora"), c("revoked_at", "fecha_hora", nulo=True)],
  [r("user", "users", borrar="Cascade"), r("active_organization", "organizations", nulo=True, borrar="SetNull")],
  unicos=[["token_hash"]], sin_actualizar=True)
t("UserToken", "user_tokens", 1, "reservada", "Enlaces de un solo uso para cambiar la contraseña o confirmar el correo",
  [c("purpose", "TokenPurpose"), c("token_hash", "texto"), c("expires_at", "fecha_hora"), c("used_at", "fecha_hora", nulo=True)],
  [r("user", "users", borrar="Cascade")], unicos=[["token_hash"]], sin_actualizar=True)
t("MfaRecoveryCode", "mfa_recovery_codes", 1, "persona", "Códigos de rescate del doble paso, por si se pierde el móvil",
  [c("code_hash", "texto"), c("used_at", "fecha_hora", nulo=True)], [r("user", "users", borrar="Cascade")],
  unicos=[["user_id", "code_hash"]], sin_actualizar=True)
t("Invitation", "invitations", 1, "tienda?", "Invitaciones a entrar en la organización, con el rol que tendrá la persona",
  [c("email", "correo"), c("token_hash", "texto"), c("expires_at", "fecha_hora"), c("accepted_at", "fecha_hora", nulo=True),
   c("revoked_at", "fecha_hora", nulo=True)],
  [r("role", "roles"), r("invited_by", "users", nulo=True, borrar="SetNull")], unicos=[["token_hash"]], indices=[["organization_id", "email"]])
t("ApiKey", "api_keys", 1, "tienda?", "Claves para conectar otros programas. Se guarda su huella y el principio, para reconocerla",
  [c("name", "texto"), c("key_prefix", "texto"), c("key_hash", "texto"), c("scopes", "textos"), c("last_used_at", "fecha_hora", nulo=True),
   c("expires_at", "fecha_hora", nulo=True), c("revoked_at", "fecha_hora", nulo=True)],
  [r("created_by", "users", nulo=True, borrar="SetNull")], unicos=[["key_hash"]])
t("SecurityEvent", "security_events", 1, "seguridad", "Sucesos de seguridad: entradas fallidas, bloqueos, cambios de contraseña, avisos falsos de pago",
  [c("type", "texto"), c("severity", "Severity", "info"), c("ip", "ip", nulo=True), c("user_agent", "texto", nulo=True), c("data", "json", "{}")],
  [r("user", "users", nulo=True, borrar="SetNull")], indices=[["organization_id", "created_at"], ["type", "created_at"]],
  borrado="nunca", solo_anadir=True)
t("IdempotencyKey", "idempotency_keys", 1, "org", "Recuerda las peticiones ya atendidas para que repetir una (un cobro, un pedido) no la haga dos veces",
  [c("scope", "texto"), c("key", "texto"), c("request_hash", "texto"), c("response_status", "entero", nulo=True),
   c("response_body", "json", nulo=True), c("completed_at", "fecha_hora", nulo=True), c("expires_at", "fecha_hora")],
  unicos=[["organization_id", "scope", "key"]], indices=[["expires_at"]])
t("DomainEvent", "domain_events", 1, "tienda?", "Lo que ha pasado (pedido pagado, producto creado) pendiente de avisar al resto del sistema",
  [c("type", "texto"), c("entity_type", "texto"), c("entity_id", "uuid", nulo=True), c("payload", "json", "{}"),
   c("occurred_at", "fecha_hora", "now"), c("published_at", "fecha_hora", nulo=True), c("attempts", "entero", 0)],
  indices=[["published_at", "occurred_at"], ["organization_id", "type", "occurred_at"]], sin_actualizar=True)
t("WebhookEvent", "webhook_events", 1, "tienda?", "Avisos recibidos del proveedor de pagos, para comprobar su firma y no atender dos veces el mismo",
  [c("provider", "texto"), c("external_id", "texto"), c("type", "texto"), c("payload", "json"), c("signature_valid", "si_no"),
   c("received_at", "fecha_hora", "now"), c("processed_at", "fecha_hora", nulo=True), c("error", "texto", nulo=True)],
  unicos=[["provider", "external_id"]], sin_actualizar=True)
t("StoreCounter", "store_counters", 1, "tienda", "Contadores correlativos de cada tienda: número de pedido y de factura",
  [c("key", "texto"), c("value", "grande", 0)], unicos=[["store_id", "key"]], sql=NO_NEGATIVO("store_counters", "value"))

# ═════════════════════════ FASE 1 · Configuración de la tienda ═════════════════════════
t("StoreLanguage", "store_languages", 1, "tienda", "Idiomas de cada tienda",
  [c("language", "texto"), c("is_default", "si_no", False)], unicos=[["store_id", "language"]],
  sql=UNO_POR("store_languages", "un_idioma_principal", '"store_id"', '"is_default"'))
t("StoreCurrency", "store_currencies", 1, "tienda", "Monedas en las que vende cada tienda",
  [c("currency", "moneda"), c("is_default", "si_no", False)], unicos=[["store_id", "currency"]],
  sql=UNO_POR("store_currencies", "una_moneda_principal", '"store_id"', '"is_default"'))
t("TaxClass", "tax_classes", 1, "tienda", "Tipos de impuesto de la tienda: general, reducido, superreducido, exento",
  [c("key", "texto"), c("name", "texto")], unicos=[["store_id", "key"]])
t("TaxRate", "tax_rates", 1, "tienda", "Porcentaje de cada tipo de impuesto según el país y la región de entrega",
  [c("country", "pais"), c("region", "texto", nulo=True), c("name", "texto"), c("rate", "tasa")],
  [r("tax_class", "tax_classes", borrar="Cascade")], indices=[["tax_class_id", "country", "region"]],
  sql=['ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_rate_entre_0_y_1" CHECK ("rate" >= 0 AND "rate" <= 1);'])
t("PaymentMethod", "payment_methods", 1, "tienda", "Formas de pago activadas. Las claves del proveedor no se guardan aquí: solo dónde están",
  [c("provider", "texto"), c("display_name", "texto"), c("is_enabled", "si_no", False), c("is_test_mode", "si_no", True),
   c("credentials_ref", "texto", nulo=True), c("config", "json", "{}")], unicos=[["store_id", "provider"]])
t("ShippingZone", "shipping_zones", 1, "tienda", "Zonas de envío: a qué países se envía",
  [c("name", "texto"), c("countries", "textos")])
t("ShippingMethod", "shipping_methods", 1, "tienda", "Formas de envío de cada zona, con su precio y su plazo",
  [c("name", "texto"), c("carrier", "texto", nulo=True), c("price", "dinero"), c("free_over", "dinero", nulo=True),
   c("min_order_amount", "dinero", nulo=True), c("max_order_amount", "dinero", nulo=True), c("min_weight_grams", "entero", nulo=True),
   c("max_weight_grams", "entero", nulo=True), c("min_days", "entero", nulo=True), c("max_days", "entero", nulo=True),
   c("is_enabled", "si_no", True), c("position", "entero", 0)],
  [r("zone", "shipping_zones", borrar="Cascade")],
  sql=NO_NEGATIVO("shipping_methods", "price", "free_over", "min_order_amount", "max_order_amount", "min_weight_grams", "max_weight_grams"))

# ═════════════════════════ FASE 1 · Archivos ═════════════════════════
t("Asset", "assets", 1, "tienda?", "Archivos subidos: fotos, vídeos y lo que se descarga. Cada organización tiene su carpeta",
  [c("storage_key", "texto"), c("kind", "AssetKind"), c("mime_type", "texto"), c("byte_size", "grande"), c("width", "entero", nulo=True),
   c("height", "entero", nulo=True), c("checksum_sha256", "texto"), c("original_name", "texto"), c("is_public", "si_no", False)],
  [r("created_by", "users", nulo=True, borrar="SetNull")], unicos=[["storage_key"]], borrado="marcar",
  sql=NO_NEGATIVO("assets", "byte_size") + [
      'ALTER TABLE "assets" ADD CONSTRAINT "assets_en_su_carpeta" CHECK ("storage_key" LIKE \'org/\' || "organization_id"::text || \'/%\' AND "storage_key" NOT LIKE \'%..%\');'])

# ═════════════════════════ FASE 1 · Catálogo ═════════════════════════
t("ProductCategory", "product_categories", 1, "tienda", "Categorías de productos, que pueden ir unas dentro de otras",
  [c("name", "texto"), c("slug", "texto"), c("description", "texto", nulo=True), c("position", "entero", 0),
   c("seo_title", "texto", nulo=True), c("seo_description", "texto", nulo=True)],
  [r("parent", "product_categories", nulo=True), r("image", "assets", nulo=True)], unicos=[["store_id", "slug"]])
t("Product", "products", 1, "tienda", "Los productos. Cada uno se envía o se descarga",
  [c("title", "texto"), c("slug", "texto"), c("description", "texto", nulo=True), c("status", "ProductStatus", "draft"),
   c("delivery", "ProductDelivery", "shipped"), c("is_bundle", "si_no", False), c("vendor", "texto", nulo=True), c("seo_title", "texto", nulo=True),
   c("seo_description", "texto", nulo=True), c("published_at", "fecha_hora", nulo=True)],
  [r("tax_class", "tax_classes", nulo=True)], unicos=[["store_id", "slug"]], indices=[["store_id", "status"]], borrado="marcar")
t("ProductCategoryLink", "product_category_links", 1, "tienda", "En qué categorías está cada producto",
  [c("position", "entero", 0)], [r("product", "products", borrar="Cascade"), r("category", "product_categories", borrar="Cascade")],
  unicos=[["product_id", "category_id"]], sin_actualizar=True)
t("ProductAttribute", "product_attributes", 1, "tienda", "Características que diferencian variantes: talla, color, formato",
  [c("key", "texto"), c("name", "texto"), c("position", "entero", 0)], unicos=[["store_id", "key"]])
t("ProductAttributeValue", "product_attribute_values", 1, "tienda", "Valores de cada característica: M, L, rojo, PDF",
  [c("value", "texto"), c("position", "entero", 0)], [r("attribute", "product_attributes", borrar="Cascade")],
  unicos=[["attribute_id", "value"]])
t("ProductVariant", "product_variants", 1, "tienda", "Variantes de cada producto: lo que de verdad se vende, con su referencia y su código de barras",
  [c("title", "texto"), c("sku", "texto", nulo=True), c("barcode", "texto", nulo=True), c("position", "entero", 0),
   c("is_default", "si_no", False), c("weight_grams", "entero", nulo=True), c("track_inventory", "si_no", True)],
  [r("product", "products", borrar="Cascade")], unicos=[["store_id", "sku"]], borrado="marcar",
  sql=NO_NEGATIVO("product_variants", "weight_grams") + UNO_POR("product_variants", "una_variante_principal", '"product_id"', '"is_default" AND "deleted_at" IS NULL'))
t("VariantAttributeValue", "variant_attribute_values", 1, "tienda", "Qué valores tiene cada variante (talla M, color rojo)",
  [], [r("variant", "product_variants", borrar="Cascade"), r("attribute_value", "product_attribute_values", borrar="Cascade")],
  unicos=[["variant_id", "attribute_value_id"]], sin_actualizar=True)
t("ProductImage", "product_images", 1, "tienda", "Fotos y vídeos de cada producto, en su orden",
  [c("alt", "texto", nulo=True), c("position", "entero", 0)],
  [r("product", "products", borrar="Cascade"), r("variant", "product_variants", nulo=True), r("asset", "assets")])
t("ProductPrice", "product_prices", 1, "tienda", "Precio, precio anterior y coste de cada variante en cada moneda, con su fecha de entrada en vigor",
  [c("currency", "moneda"), c("amount", "dinero"), c("compare_at_amount", "dinero", nulo=True), c("cost_amount", "dinero", nulo=True),
   c("valid_from", "fecha_hora", "now")],
  [r("variant", "product_variants", borrar="Cascade")], unicos=[["variant_id", "currency", "valid_from"]], sin_actualizar=True,
  sql=NO_NEGATIVO("product_prices", "amount", "compare_at_amount", "cost_amount"))
t("ProductRelation", "product_relations", 1, "tienda", "Productos relacionados y sugerencias de venta",
  [c("kind", "ProductRelationKind", "related"), c("position", "entero", 0)],
  [r("product", "products", borrar="Cascade"), r("related_product", "products", borrar="Cascade")],
  unicos=[["product_id", "related_product_id", "kind"]], sin_actualizar=True,
  sql=['ALTER TABLE "product_relations" ADD CONSTRAINT "product_relations_no_consigo_mismo" CHECK ("product_id" <> "related_product_id");'])
t("DigitalFile", "digital_files", 1, "tienda", "El archivo que recibe quien compra una variante digital",
  [c("name", "texto"), c("version", "texto", "1"), c("download_limit", "entero", nulo=True), c("expires_days", "entero", nulo=True)],
  [r("variant", "product_variants", borrar="Cascade"), r("asset", "assets")],
  sql=NO_NEGATIVO("digital_files", "download_limit", "expires_days"))

t("BundleItem", "bundle_items", 2, "tienda", "De qué variantes se compone un pack y cuántas unidades lleva de cada una",
  [c("quantity", "entero"), c("position", "entero", 0)],
  [r("bundle_variant", "product_variants", borrar="Cascade"), r("component_variant", "product_variants")],
  unicos=[["bundle_variant_id", "component_variant_id"]],
  sql=POSITIVO("bundle_items", "quantity") + ['ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_no_consigo_mismo" CHECK ("bundle_variant_id" <> "component_variant_id");'])

# ═════════════════════════ FASE 1 · Existencias ═════════════════════════
t("Warehouse", "warehouses", 1, "org", "Almacenes de la organización",
  [c("code", "texto"), c("name", "texto"), c("line1", "texto", nulo=True), c("city", "texto", nulo=True), c("region", "texto", nulo=True),
   c("postal_code", "texto", nulo=True), c("country", "pais", "ES"), c("is_active", "si_no", True)],
  unicos=[["organization_id", "code"]], borrado="marcar")
t("StoreWarehouse", "store_warehouses", 1, "tienda", "Qué almacenes usa cada tienda. Compartir existencias exige apuntarlo aquí",
  [c("priority", "entero", 0)], [r("warehouse", "warehouses", borrar="Cascade")], unicos=[["store_id", "warehouse_id"]])
t("StockItem", "stock_items", 1, "tienda", "Cuánto hay de cada variante en cada almacén, y cuánto está apartado",
  [c("on_hand", "entero", 0), c("reserved", "entero", 0), c("low_stock_threshold", "entero", nulo=True)],
  [r("warehouse", "warehouses"), r("variant", "product_variants", borrar="Cascade")], unicos=[["warehouse_id", "variant_id"]],
  sql=NO_NEGATIVO("stock_items", "on_hand", "reserved", "low_stock_threshold"))
t("StockMovement", "stock_movements", 1, "tienda", "Cada entrada y salida de existencias, con su motivo",
  [c("quantity", "entero"), c("reason", "StockMovementReason"), c("reference_type", "texto", nulo=True), c("reference_id", "uuid", nulo=True),
   c("note", "texto", nulo=True)],
  [r("warehouse", "warehouses"), r("variant", "product_variants"), r("created_by", "users", nulo=True, borrar="SetNull")],
  indices=[["variant_id", "created_at"]], borrado="nunca", solo_anadir=True,
  sql=['ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_quantity_no_cero" CHECK ("quantity" <> 0);'])
t("Supplier", "suppliers", 1, "org", "Proveedores, incluidos los de dropshipping",
  [c("name", "texto"), c("email", "correo", nulo=True), c("phone", "texto", nulo=True), c("country", "pais", nulo=True),
   c("is_dropshipper", "si_no", False), c("lead_time_days", "entero", nulo=True), c("notes", "texto", nulo=True)],
  borrado="marcar", sql=NO_NEGATIVO("suppliers", "lead_time_days"))
t("SupplierProduct", "supplier_products", 1, "tienda", "Qué proveedor sirve cada variante, con su referencia y su coste",
  [c("supplier_sku", "texto", nulo=True), c("cost_amount", "dinero"), c("currency", "moneda"), c("is_primary", "si_no", False)],
  [r("supplier", "suppliers", borrar="Cascade"), r("variant", "product_variants", borrar="Cascade")],
  unicos=[["supplier_id", "variant_id"]], sql=NO_NEGATIVO("supplier_products", "cost_amount"))
t("PurchaseOrder", "purchase_orders", 1, "org", "Pedidos de compra a proveedores",
  [c("number", "texto"), c("status", "PurchaseOrderStatus", "draft"), c("currency", "moneda"), c("total", "dinero", 0),
   c("ordered_at", "fecha_hora", nulo=True), c("expected_at", "fecha_hora", nulo=True), c("received_at", "fecha_hora", nulo=True)],
  [r("supplier", "suppliers"), r("warehouse", "warehouses"), r("created_by", "users", nulo=True, borrar="SetNull")],
  unicos=[["organization_id", "number"]], sql=NO_NEGATIVO("purchase_orders", "total"))
t("PurchaseOrderItem", "purchase_order_items", 1, "org", "Líneas de cada pedido de compra",
  [c("quantity_ordered", "entero"), c("quantity_received", "entero", 0), c("unit_cost", "dinero")],
  [r("purchase_order", "purchase_orders", borrar="Cascade"), r("variant", "product_variants")],
  sql=POSITIVO("purchase_order_items", "quantity_ordered") + NO_NEGATIVO("purchase_order_items", "quantity_received", "unit_cost"))

# ═════════════════════════ FASE 1 · Clientes ═════════════════════════
t("Customer", "customers", 1, "tienda", "Clientes de cada tienda. Cada tienda guarda los suyos por separado",
  [c("email", "correo"), c("first_name", "texto", nulo=True), c("last_name", "texto", nulo=True), c("phone", "texto", nulo=True),
   c("password_hash", "texto", nulo=True), c("locale", "texto", nulo=True), c("notes", "texto", nulo=True),
   c("anonymized_at", "fecha_hora", nulo=True)],
  unicos=[["store_id", "email"]], borrado="marcar")
t("CustomerAddress", "customer_addresses", 1, "tienda", "Direcciones de envío y de facturación de cada cliente",
  [c("name", "texto"), c("company", "texto", nulo=True), c("tax_id", "texto", nulo=True), c("line1", "texto"), c("line2", "texto", nulo=True),
   c("city", "texto"), c("region", "texto", nulo=True), c("postal_code", "texto"), c("country", "pais"), c("phone", "texto", nulo=True),
   c("is_default_shipping", "si_no", False), c("is_default_billing", "si_no", False)],
  [r("customer", "customers", borrar="Cascade")])
t("CustomerSegment", "customer_segments", 1, "tienda", "Grupos de clientes, hechos a mano o con reglas",
  [c("name", "texto"), c("is_dynamic", "si_no", False), c("rules", "json", "{}")], unicos=[["store_id", "name"]])
t("CustomerSegmentMember", "customer_segment_members", 1, "tienda", "Qué clientes están en cada grupo",
  [], [r("segment", "customer_segments", borrar="Cascade"), r("customer", "customers", borrar="Cascade")],
  unicos=[["segment_id", "customer_id"]], sin_actualizar=True)
t("CustomerConsent", "customer_consents", 1, "tienda", "Cada permiso que da o retira un cliente (publicidad, condiciones), con su fecha y su origen",
  [c("purpose", "ConsentPurpose"), c("granted", "si_no"), c("source", "texto"), c("policy_version", "texto", nulo=True), c("ip", "ip", nulo=True)],
  [r("customer", "customers")], indices=[["customer_id", "purpose", "created_at"]], borrado="nunca", solo_anadir=True)

# ═════════════════════════ FASE 1 · Compra ═════════════════════════
t("Cart", "carts", 1, "tienda", "Carritos, también los de quien no ha entrado con su cuenta",
  [c("token_hash", "texto"), c("currency", "moneda"), c("status", "CartStatus", "open"), c("email", "correo", nulo=True),
   c("last_activity_at", "fecha_hora", "now"), c("abandoned_at", "fecha_hora", nulo=True), c("expires_at", "fecha_hora", nulo=True)],
  [r("customer", "customers", nulo=True)], unicos=[["token_hash"]], indices=[["store_id", "status", "last_activity_at"]])
t("CartItem", "cart_items", 1, "tienda", "Lo que hay en cada carrito",
  [c("quantity", "entero"), c("unit_price", "dinero")],
  [r("cart", "carts", borrar="Cascade"), r("variant", "product_variants", borrar="Cascade")], unicos=[["cart_id", "variant_id"]],
  sql=POSITIVO("cart_items", "quantity") + NO_NEGATIVO("cart_items", "unit_price"))
t("Order", "orders", 1, "tienda", "Los pedidos, con sus importes congelados en el momento de la compra",
  [c("number", "grande"), c("email", "correo"), c("status", "OrderStatus", "pending"), c("payment_status", "OrderPaymentStatus", "unpaid"),
   c("fulfillment_status", "FulfillmentStatus", "unfulfilled"), c("currency", "moneda"), c("prices_include_tax", "si_no", True),
   c("subtotal", "dinero"), c("discount_total", "dinero", 0), c("shipping_total", "dinero", 0), c("tax_total", "dinero", 0), c("total", "dinero"),
   c("shipping_method_name", "texto", nulo=True), c("customer_note", "texto", nulo=True), c("source", "texto", "web"), c("ip", "ip", nulo=True),
   c("placed_at", "fecha_hora", "now"), c("paid_at", "fecha_hora", nulo=True), c("cancelled_at", "fecha_hora", nulo=True),
   c("cancel_reason", "texto", nulo=True)],
  [r("customer", "customers", nulo=True), r("cart", "carts", nulo=True)], unicos=[["store_id", "number"]],
  indices=[["store_id", "placed_at"], ["store_id", "status"]], borrado="nunca", sin_borrar=True,
  sql=NO_NEGATIVO("orders", "subtotal", "discount_total", "shipping_total", "tax_total", "total"))
t("OrderItem", "order_items", 1, "tienda", "Líneas de cada pedido, con el nombre, el precio y el coste de ese momento",
  [c("product_title", "texto"), c("variant_title", "texto", nulo=True), c("sku", "texto", nulo=True), c("delivery", "ProductDelivery"),
   c("quantity", "entero"), c("unit_price", "dinero"), c("unit_cost", "dinero", nulo=True), c("tax_rate", "tasa", 0),
   c("tax_amount", "dinero", 0), c("discount_amount", "dinero", 0), c("total", "dinero")],
  [r("order", "orders", borrar="Cascade"), r("variant", "product_variants", nulo=True)],
  sql=POSITIVO("order_items", "quantity") + NO_NEGATIVO("order_items", "unit_price", "unit_cost", "tax_amount", "discount_amount", "total"))
t("OrderAddress", "order_addresses", 1, "tienda", "Dirección de envío y de facturación de cada pedido, tal como eran al comprar",
  [c("kind", "AddressKind"), c("name", "texto"), c("company", "texto", nulo=True), c("tax_id", "texto", nulo=True), c("line1", "texto"),
   c("line2", "texto", nulo=True), c("city", "texto"), c("region", "texto", nulo=True), c("postal_code", "texto"), c("country", "pais"),
   c("phone", "texto", nulo=True)],
  [r("order", "orders", borrar="Cascade")], unicos=[["order_id", "kind"]])
t("OrderStatusHistory", "order_status_history", 1, "tienda", "Cada cambio de estado de un pedido: quién lo hizo y cuándo",
  [c("from_status", "texto", nulo=True), c("to_status", "texto"), c("note", "texto", nulo=True), c("actor_type", "ActorType", "user")],
  [r("order", "orders", borrar="Cascade"), r("actor_user", "users", nulo=True, borrar="SetNull")], borrado="nunca", solo_anadir=True)
t("StockReservation", "stock_reservations", 1, "tienda", "Existencias apartadas para un carrito o un pedido mientras se paga",
  [c("quantity", "entero"), c("status", "ReservationStatus", "active"), c("expires_at", "fecha_hora"), c("released_at", "fecha_hora", nulo=True)],
  [r("warehouse", "warehouses"), r("variant", "product_variants", borrar="Cascade"), r("cart", "carts", nulo=True, borrar="Cascade"),
   r("order", "orders", nulo=True)],
  indices=[["status", "expires_at"]], sql=POSITIVO("stock_reservations", "quantity"))
t("Payment", "payments", 1, "tienda", "Cobros. Solo la referencia del proveedor y los cuatro últimos números: nunca la tarjeta ni su código",
  [c("provider", "texto"), c("provider_payment_id", "texto", nulo=True), c("method_type", "texto", nulo=True), c("status", "PaymentState", "pending"),
   c("amount", "dinero"), c("currency", "moneda"), c("card_brand", "texto", nulo=True), c("card_last4", "texto", nulo=True),
   c("idempotency_key", "texto"), c("error_code", "texto", nulo=True), c("error_message", "texto", nulo=True),
   c("authorized_at", "fecha_hora", nulo=True), c("captured_at", "fecha_hora", nulo=True)],
  [r("order", "orders"), r("payment_method", "payment_methods", nulo=True)],
  unicos=[["store_id", "idempotency_key"], ["provider", "provider_payment_id"]], borrado="nunca", sin_borrar=True,
  sql=POSITIVO("payments", "amount") + ['ALTER TABLE "payments" ADD CONSTRAINT "payments_solo_cuatro_cifras" CHECK ("card_last4" IS NULL OR "card_last4" ~ \'^[0-9]{4}$\');'])
t("Return", "returns", 1, "tienda", "Devoluciones pedidas por los clientes",
  [c("status", "ReturnStatus", "requested"), c("reason", "texto", nulo=True), c("customer_note", "texto", nulo=True),
   c("requested_at", "fecha_hora", "now"), c("received_at", "fecha_hora", nulo=True)],
  [r("order", "orders")], borrado="nunca", sin_borrar=True)
t("ReturnItem", "return_items", 1, "tienda", "Qué líneas del pedido se devuelven y si vuelven al almacén",
  [c("quantity", "entero"), c("restock", "si_no", True)], [r("return", "returns", borrar="Cascade"), r("order_item", "order_items")],
  sql=POSITIVO("return_items", "quantity"))
t("Refund", "refunds", 1, "tienda", "Reembolsos de un cobro",
  [c("amount", "dinero"), c("currency", "moneda"), c("reason", "texto", nulo=True), c("status", "RefundStatus", "pending"),
   c("provider_refund_id", "texto", nulo=True), c("idempotency_key", "texto")],
  [r("payment", "payments"), r("order", "orders"), r("return", "returns", nulo=True), r("created_by", "users", nulo=True, borrar="SetNull")],
  unicos=[["store_id", "idempotency_key"]], borrado="nunca", sin_borrar=True, sql=POSITIVO("refunds", "amount"))
t("Shipment", "shipments", 1, "tienda", "Envíos de cada pedido, desde un almacén propio o desde el proveedor de dropshipping",
  [c("carrier", "texto", nulo=True), c("tracking_number", "texto", nulo=True), c("tracking_url", "texto", nulo=True),
   c("status", "ShipmentStatus", "pending"), c("shipped_at", "fecha_hora", nulo=True), c("delivered_at", "fecha_hora", nulo=True)],
  [r("order", "orders"), r("warehouse", "warehouses", nulo=True), r("supplier", "suppliers", nulo=True)])
t("ShipmentItem", "shipment_items", 1, "tienda", "Qué líneas del pedido van en cada envío",
  [c("quantity", "entero")], [r("shipment", "shipments", borrar="Cascade"), r("order_item", "order_items")],
  sql=POSITIVO("shipment_items", "quantity"))
t("Invoice", "invoices", 1, "tienda", "Facturas y facturas rectificativas, con numeración correlativa. Una vez emitidas no se tocan",
  [c("kind", "InvoiceKind", "invoice"), c("series", "texto"), c("number", "grande"), c("issued_at", "fecha_hora", "now"), c("currency", "moneda"),
   c("subtotal", "dinero"), c("tax_total", "dinero"), c("total", "dinero"), c("seller", "json"), c("buyer", "json"), c("lines", "json")],
  [r("order", "orders"), r("rectifies", "invoices", nulo=True)], unicos=[["store_id", "series", "number"]], borrado="nunca", solo_anadir=True)
t("DownloadGrant", "download_grants", 1, "tienda", "Permiso de descarga que recibe quien compra un producto digital",
  [c("token_hash", "texto"), c("downloads_count", "entero", 0), c("download_limit", "entero", nulo=True),
   c("expires_at", "fecha_hora", nulo=True), c("revoked_at", "fecha_hora", nulo=True)],
  [r("order_item", "order_items", borrar="Cascade"), r("digital_file", "digital_files"), r("customer", "customers", nulo=True)],
  unicos=[["token_hash"]], sql=NO_NEGATIVO("download_grants", "downloads_count", "download_limit"))

# ═════════════════════════ FASE 1 · Traer y sacar datos ═════════════════════════
t("ImportJob", "import_jobs", 1, "tienda", "Cada importación de productos, clientes o pedidos desde un archivo o desde otra tienda, con su avance",
  [c("source", "texto"), c("entity", "texto"), c("status", "JobStatus", "queued"), c("options", "json", "{}"), c("total_rows", "entero", 0),
   c("processed_rows", "entero", 0), c("created_rows", "entero", 0), c("updated_rows", "entero", 0), c("failed_rows", "entero", 0),
   c("error", "texto", nulo=True), c("started_at", "fecha_hora", nulo=True), c("finished_at", "fecha_hora", nulo=True)],
  [r("asset", "assets", nulo=True), r("created_by", "users", nulo=True, borrar="SetNull")], indices=[["store_id", "created_at"]],
  sql=NO_NEGATIVO("import_jobs", "total_rows", "processed_rows", "created_rows", "updated_rows", "failed_rows"))
t("ImportJobError", "import_job_errors", 1, "tienda", "Las filas de una importación que no se han podido traer, con el motivo",
  [c("row_number", "entero"), c("message", "texto"), c("data", "json", "{}")], [r("import_job", "import_jobs", borrar="Cascade")],
  sin_actualizar=True)
t("ImportMapping", "import_mappings", 1, "tienda", "Qué ficha de ZOCO corresponde a cada ficha de la tienda de origen, para no duplicar al repetir una importación",
  [c("source", "texto"), c("entity_type", "texto"), c("external_id", "texto"), c("entity_id", "uuid")],
  unicos=[["store_id", "source", "entity_type", "external_id"]], indices=[["entity_id"]], sin_actualizar=True)
t("ExportJob", "export_jobs", 1, "tienda?", "Cada exportación de datos a un archivo, que caduca a los pocos días",
  [c("entity", "texto"), c("format", "texto", "csv"), c("status", "JobStatus", "queued"), c("filters", "json", "{}"),
   c("error", "texto", nulo=True), c("finished_at", "fecha_hora", nulo=True), c("expires_at", "fecha_hora", nulo=True)],
  [r("asset", "assets", nulo=True), r("created_by", "users", nulo=True, borrar="SetNull")],
  sql=['ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_formato_valido" CHECK ("format" IN (\'csv\', \'json\', \'zip\'));'])

# ═════════════════════════ FASE 2 · Descuentos, cupones y tarjetas regalo ═════════════════════════
t("Discount", "discounts", 2, "tienda", "Descuentos: porcentaje, importe fijo, envío gratis o «lleva X y paga Y». Automáticos o con cupón",
  [c("name", "texto"), c("kind", "DiscountKind"), c("percent", "tasa", nulo=True), c("amount", "dinero", nulo=True), c("currency", "moneda", nulo=True),
   c("buy_quantity", "entero", nulo=True), c("get_quantity", "entero", nulo=True), c("min_order_amount", "dinero", nulo=True),
   c("is_automatic", "si_no", False), c("is_combinable", "si_no", False), c("is_enabled", "si_no", True), c("usage_limit", "entero", nulo=True),
   c("usage_limit_per_customer", "entero", nulo=True), c("times_used", "entero", 0), c("starts_at", "fecha_hora", nulo=True),
   c("ends_at", "fecha_hora", nulo=True)],
  borrado="marcar",
  sql=NO_NEGATIVO("discounts", "amount", "min_order_amount", "times_used", "usage_limit", "usage_limit_per_customer") + [
      'ALTER TABLE "discounts" ADD CONSTRAINT "discounts_percent_entre_0_y_1" CHECK ("percent" IS NULL OR ("percent" > 0 AND "percent" <= 1));',
      'ALTER TABLE "discounts" ADD CONSTRAINT "discounts_datos_segun_tipo" CHECK (("kind" = \'percentage\' AND "percent" IS NOT NULL) OR ("kind" = \'fixed_amount\' AND "amount" IS NOT NULL AND "currency" IS NOT NULL) OR ("kind" = \'free_shipping\') OR ("kind" = \'buy_x_get_y\' AND "buy_quantity" > 0 AND "get_quantity" > 0));'])
t("DiscountTarget", "discount_targets", 2, "tienda", "A qué productos o categorías se aplica un descuento. Sin filas, se aplica a todo el pedido",
  [], [r("discount", "discounts", borrar="Cascade"), r("product", "products", nulo=True, borrar="Cascade"),
       r("category", "product_categories", nulo=True, borrar="Cascade")], sin_actualizar=True,
  sql=['ALTER TABLE "discount_targets" ADD CONSTRAINT "discount_targets_uno_u_otro" CHECK (("product_id" IS NULL) <> ("category_id" IS NULL));'])
t("Coupon", "coupons", 2, "tienda", "Códigos de cupón de un descuento",
  [c("code", "codigo"), c("usage_limit", "entero", nulo=True), c("times_used", "entero", 0), c("expires_at", "fecha_hora", nulo=True),
   c("is_enabled", "si_no", True)],
  [r("discount", "discounts", borrar="Cascade")], unicos=[["store_id", "code"]], sql=NO_NEGATIVO("coupons", "usage_limit", "times_used"))
t("DiscountRedemption", "discount_redemptions", 2, "tienda", "Cada vez que un pedido usa un descuento, con lo que ahorró",
  [c("amount", "dinero")], [r("discount", "discounts"), r("coupon", "coupons", nulo=True), r("order", "orders", borrar="Cascade"),
                            r("customer", "customers", nulo=True)],
  borrado="nunca", solo_anadir=True, sql=NO_NEGATIVO("discount_redemptions", "amount"))
t("GiftCard", "gift_cards", 2, "tienda", "Tarjetas regalo. Se guarda la huella del código y sus cuatro últimos caracteres, nunca el código",
  [c("code_hash", "texto"), c("code_last4", "texto"), c("currency", "moneda"), c("initial_amount", "dinero"), c("balance_amount", "dinero"),
   c("expires_at", "fecha_hora", nulo=True), c("disabled_at", "fecha_hora", nulo=True), c("note", "texto", nulo=True)],
  [r("customer", "customers", nulo=True), r("order_item", "order_items", nulo=True)], unicos=[["code_hash"]], borrado="nunca", sin_borrar=True,
  sql=POSITIVO("gift_cards", "initial_amount") + ['ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_saldo_valido" CHECK ("balance_amount" >= 0 AND "balance_amount" <= "initial_amount");'])
t("GiftCardTransaction", "gift_card_transactions", 2, "tienda", "Cada carga y cada gasto de una tarjeta regalo",
  [c("amount", "dinero"), c("note", "texto", nulo=True)], [r("gift_card", "gift_cards"), r("order", "orders", nulo=True)],
  borrado="nunca", solo_anadir=True,
  sql=['ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_amount_no_cero" CHECK ("amount" <> 0);'])

# ═════════════════════════ FASE 2 · Tienda pública ═════════════════════════
t("Translation", "translations", 2, "tienda", "Traducciones de los textos de la tienda (productos, categorías, páginas, menús y textos fijos), propuestas por la IA o escritas a mano. Solo se enseñan en la tienda las revisadas, y mientras el original no cambie",
  [c("entity_type", "texto"), c("entity_id", "uuid"), c("field", "texto"), c("language", "texto"), c("value", "texto"),
   c("is_machine", "si_no", False), c("reviewed_at", "fecha_hora", nulo=True), c("source_hash", "texto")],
  unicos=[["store_id", "entity_type", "entity_id", "field", "language"]])
t("Theme", "themes", 2, "tienda", "Temas de cada tienda: colores, tipografías y medidas. Solo uno está activo",
  [c("name", "texto"), c("design_tokens", "json", "{}"), c("is_active", "si_no", False), c("library_version", "entero", nulo=True)],
  [r("library_template", "library_templates", nulo=True)],
  sql=UNO_POR("themes", "un_tema_activo", '"store_id"', '"is_active"'))
# La biblioteca de plantillas (fase 4). Una plantilla de la biblioteca es un aspecto guardado con nombre: la plantilla de serie de la
# que parte y lo que se ha cambiado sobre ella. Es de la organización, no de una tienda: se usa en las tiendas que se quiera.
# Cada vez que se guarda queda una versión nueva; las anteriores no se tocan.
t("LibraryTemplate", "library_templates", 4, "org", "La biblioteca de plantillas de la organización: un aspecto guardado con nombre, para usarlo en cualquier tienda",
  [c("name", "texto"), c("description", "texto", nulo=True), c("base_key", "texto"), c("origin", "texto", "own"), c("source", "texto", nulo=True),
   c("license", "texto", nulo=True), c("import_report", "json", nulo=True), c("current_version", "entero", 1)],
  [r("created_by", "users", nulo=True, borrar="SetNull")], borrado="marcar",
  sql=['ALTER TABLE "library_templates" ADD CONSTRAINT "library_templates_origin_check" CHECK ("origin" IN (\'own\', \'imported\', \'ai\'));',
       'ALTER TABLE "library_templates" ADD CONSTRAINT "library_templates_name_check" CHECK (length("name") BETWEEN 1 AND 80);',
       'ALTER TABLE "library_templates" ADD CONSTRAINT "library_templates_version_check" CHECK ("current_version" >= 1);'])
t("LibraryTemplateVersion", "library_template_versions", 4, "org", "Cada versión guardada de una plantilla de la biblioteca. No se cambian: se añade otra",
  [c("number", "entero"), c("design", "json", "{}"), c("note", "texto", nulo=True)],
  [r("template", "library_templates", borrar="Cascade"), r("created_by", "users", nulo=True, borrar="SetNull")],
  unicos=[["template_id", "number"]], sin_actualizar=True,
  sql=['ALTER TABLE "library_template_versions" ADD CONSTRAINT "library_template_versions_number_check" CHECK ("number" >= 1);'])
t("Component", "components", 2, "sistema", "Catálogo de piezas con las que se montan las páginas. Las de sistema las ven todas las organizaciones",
  [c("key", "texto"), c("name", "texto"), c("category", "texto"), c("version", "texto", "1"), c("props_schema", "json", "{}"),
   c("is_enabled", "si_no", True)], unicos=[["organization_id", "key"]])
t("Section", "sections", 2, "tienda", "Secciones guardadas para reutilizar, como la cabecera y el pie",
  [c("key", "texto"), c("name", "texto"), c("kind", "texto"), c("content", "json"), c("format_version", "texto", "1.0"),
   c("is_global", "si_no", False)], unicos=[["store_id", "key"]])
t("Page", "pages", 2, "tienda", "Páginas de cada tienda: portada, producto, categoría, carrito, pago, legales y las propias",
  [c("kind", "PageKind", "custom"), c("slug", "texto"), c("language", "texto", "es"), c("title", "texto"), c("status", "PageStatus", "draft"),
   c("seo_title", "texto", nulo=True), c("seo_description", "texto", nulo=True)],
  [r("published_version", "page_versions", nulo=True)], unicos=[["store_id", "language", "slug"]], borrado="marcar")
t("PageVersion", "page_versions", 2, "tienda", "Cada versión guardada de una página, en el formato propio de plantillas. No se cambian: se crea otra",
  [c("version", "entero"), c("content", "json"), c("format_version", "texto", "1.0"), c("note", "texto", nulo=True)],
  [r("page", "pages", borrar="Cascade"), r("created_by", "users", nulo=True, borrar="SetNull")], unicos=[["page_id", "version"]],
  borrado="cascada", solo_anadir=True, sql=POSITIVO("page_versions", "version"))
t("NavigationMenu", "navigation_menus", 2, "tienda", "Menús de la tienda: el principal y el del pie",
  [c("key", "texto"), c("name", "texto")], unicos=[["store_id", "key"]])
t("NavigationItem", "navigation_items", 2, "tienda", "Enlaces de cada menú, que pueden ir unos dentro de otros",
  [c("label", "texto"), c("link_kind", "LinkKind"), c("url", "texto", nulo=True), c("position", "entero", 0)],
  [r("menu", "navigation_menus", borrar="Cascade"), r("parent", "navigation_items", nulo=True, borrar="Cascade"),
   r("page", "pages", nulo=True), r("product", "products", nulo=True), r("category", "product_categories", nulo=True)])
t("StorePublication", "store_publications", 2, "tienda", "Cada publicación de la tienda. Permite volver a una anterior",
  [c("version", "entero"), c("design_tokens", "json"), c("note", "texto", nulo=True)],
  [r("theme", "themes"), r("published_by", "users", nulo=True, borrar="SetNull")], unicos=[["store_id", "version"]],
  borrado="nunca", solo_anadir=True, sql=POSITIVO("store_publications", "version"))
t("PublicationPage", "publication_pages", 2, "tienda", "Qué versión de cada página salió en cada publicación",
  [], [r("publication", "store_publications", borrar="Cascade"), r("page", "pages"), r("page_version", "page_versions")],
  unicos=[["publication_id", "page_id"]], borrado="nunca", solo_anadir=True)
t("Redirect", "redirects", 2, "tienda", "Redirecciones de direcciones antiguas a nuevas",
  [c("from_path", "texto"), c("to_path", "texto"), c("status_code", "entero", 301)], unicos=[["store_id", "from_path"]],
  sql=['ALTER TABLE "redirects" ADD CONSTRAINT "redirects_codigo_valido" CHECK ("status_code" IN (301, 302, 307, 308));'])
t("CustomerSession", "customer_sessions", 2, "tienda", "Sesiones de los clientes en la tienda pública",
  [c("token_hash", "texto"), c("ip", "ip", nulo=True), c("user_agent", "texto", nulo=True), c("expires_at", "fecha_hora"),
   c("revoked_at", "fecha_hora", nulo=True)],
  [r("customer", "customers", borrar="Cascade")], unicos=[["token_hash"]], sin_actualizar=True)

# ═════════════════════════ FASE 3 · Centro de mando ═════════════════════════
t("DailyStoreMetric", "daily_store_metrics", 3, "tienda", "Resumen diario de cada tienda. Separa lo vendido, lo cobrado y el coste",
  [c("date", "fecha"), c("currency", "moneda"), c("orders_count", "entero", 0), c("units_sold", "entero", 0), c("gross_revenue", "dinero", 0),
   c("discounts_total", "dinero", 0), c("refunds_total", "dinero", 0), c("tax_total", "dinero", 0), c("shipping_total", "dinero", 0),
   c("net_sales", "dinero", 0), c("cost_of_goods", "dinero", 0), c("cash_collected", "dinero", 0), c("sessions", "entero", 0),
   c("carts", "entero", 0), c("checkouts", "entero", 0), c("new_customers", "entero", 0)],
  unicos=[["store_id", "date", "currency"]])
t("DailyProductMetric", "daily_product_metrics", 3, "tienda", "Resumen diario de cada variante: visitas, carritos, unidades, ingresos y coste",
  [c("date", "fecha"), c("currency", "moneda"), c("views", "entero", 0), c("add_to_carts", "entero", 0), c("units_sold", "entero", 0),
   c("revenue", "dinero", 0), c("cost", "dinero", 0)],
  [r("product", "products", borrar="Cascade"), r("variant", "product_variants", borrar="Cascade")],
  unicos=[["variant_id", "date", "currency"]], indices=[["store_id", "date"]])
# Las visitas de la tienda se guardan aquí, en PostgreSQL, y no en ClickHouse: un servidor pequeño no lo tiene, y a esta escala
# no hace falta. No hay datos personales: ni dirección IP, ni cookies. El visitante es una huella que cambia cada día.
t("StoreVisit", "store_visits", 3, "tienda", "Una fila por visitante y día en cada tienda: qué hizo (ver un producto, añadir al carrito, empezar a pagar, comprar), de dónde vino y con qué aparato. Sin datos personales",
  [c("date", "fecha"), c("visitor", "texto"), c("page_views", "entero", 0), c("saw_product", "si_no", False), c("added_to_cart", "si_no", False),
   c("began_checkout", "si_no", False), c("purchased", "si_no", False), c("source", "texto", nulo=True), c("device", "texto"), c("landing", "texto", nulo=True)],
  unicos=[["store_id", "date", "visitor"]],
  sql=['ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_visitor_check" CHECK ("visitor" ~ \'^[0-9a-f]{32}$\');',
       'ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_device_check" CHECK ("device" IN (\'movil\', \'tableta\', \'ordenador\'));',
       'ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_source_check" CHECK ("source" IS NULL OR length("source") BETWEEN 1 AND 120);',
       'ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_landing_check" CHECK ("landing" IS NULL OR "landing" IN (\'inicio\', \'producto\', \'categoria\', \'pagina\', \'carrito\', \'otra\'));',
       'ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_page_views_check" CHECK ("page_views" >= 0);'])
t("ProductView", "product_views", 3, "tienda", "Cuántas veces se ha visto y se ha añadido al carrito cada producto, por día",
  [c("date", "fecha"), c("views", "entero", 0), c("add_to_carts", "entero", 0)],
  [r("product", "products", borrar="Cascade")], unicos=[["product_id", "date"]], indices=[["store_id", "date"]],
  sql=['ALTER TABLE "product_views" ADD CONSTRAINT "product_views_no_negativos" CHECK ("views" >= 0 AND "add_to_carts" >= 0);'])
t("Report", "reports", 3, "tienda?", "Informes guardados, con su programación y a quién se envían",
  [c("name", "texto"), c("definition", "json"), c("schedule", "texto", nulo=True), c("recipients", "textos"),
   c("last_run_at", "fecha_hora", nulo=True)], [r("created_by", "users", nulo=True, borrar="SetNull")])
t("ReportRun", "report_runs", 3, "org", "Cada vez que se genera un informe, con su archivo",
  [c("status", "ReportRunStatus", "queued"), c("period_start", "fecha"), c("period_end", "fecha"),
   c("started_at", "fecha_hora", nulo=True), c("finished_at", "fecha_hora", nulo=True), c("error", "texto", nulo=True)],
  [r("report", "reports", borrar="Cascade"), r("asset", "assets", nulo=True)])
t("AlertRule", "alert_rules", 3, "tienda?", "Reglas de alerta: qué cifra vigilar y cuándo avisar",
  [c("name", "texto"), c("metric", "texto"), c("operator", "texto"), c("threshold", "numero"), c("window_minutes", "entero", 60),
   c("severity", "Severity", "warning"), c("is_enabled", "si_no", True), c("channels", "textos")],
  sql=POSITIVO("alert_rules", "window_minutes") + ['ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_operador_valido" CHECK ("operator" IN (\'<\', \'<=\', \'>\', \'>=\', \'=\'));'])
t("Alert", "alerts", 3, "tienda?", "Alertas levantadas: pocas existencias, pagos que fallan, un servicio caído",
  [c("type", "texto"), c("severity", "Severity"), c("title", "texto"), c("body", "texto", nulo=True), c("data", "json", "{}"),
   c("status", "AlertStatus", "open"), c("acknowledged_at", "fecha_hora", nulo=True), c("resolved_at", "fecha_hora", nulo=True)],
  [r("rule", "alert_rules", nulo=True), r("acknowledged_by", "users", nulo=True, borrar="SetNull")],
  indices=[["organization_id", "status", "created_at"]])
t("Notification", "notifications", 3, "org", "Avisos para cada persona dentro del panel",
  [c("title", "texto"), c("body", "texto", nulo=True), c("link", "texto", nulo=True), c("read_at", "fecha_hora", nulo=True)],
  [r("user", "users", borrar="Cascade"), r("alert", "alerts", nulo=True, borrar="Cascade")], indices=[["user_id", "read_at"]])

# ═════════════════════════ FASE 5 · Inteligencia ═════════════════════════
# La IA trabaja como una persona más, pero con menos manos: lee con las herramientas que se le dan y, cuando quiere cambiar algo,
# deja una propuesta que alguien aprueba o descarta. Cada vez que trabaja queda una ejecución con sus pasos y con lo que ha costado.
t("AiSettings", "ai_settings", 5, "org", "Cómo quiere la organización su IA: si está parada y cuánto puede gastar al mes",
  [c("paused_at", "fecha_hora", nulo=True), c("monthly_limit_cents", "entero", 500)],
  [r("paused_by", "users", nulo=True, borrar="SetNull")], unicos=[["organization_id"]],
  sql=NO_NEGATIVO("ai_settings", "monthly_limit_cents"))
t("AiAgent", "ai_agents", 5, "org", "Lo que la organización ha cambiado de cada agente: si está activo, hasta dónde puede llegar y sus instrucciones propias",
  [c("key", "texto"), c("is_enabled", "si_no", True), c("autonomy", "entero", 2), c("extra_instructions", "texto", nulo=True)],
  unicos=[["organization_id", "key"]],
  sql=['ALTER TABLE "ai_agents" ADD CONSTRAINT "ai_agents_autonomy_check" CHECK ("autonomy" BETWEEN 0 AND 2);',
       'ALTER TABLE "ai_agents" ADD CONSTRAINT "ai_agents_instructions_check" CHECK ("extra_instructions" IS NULL OR length("extra_instructions") <= 2000);'])
t("AiRun", "ai_runs", 5, "tienda?", "Cada vez que un agente trabaja: quién se lo pidió, desde qué pantalla, qué contestó y cuánto costó",
  [c("agent_key", "texto"), c("conversation_id", "uuid"), c("parent_run_id", "uuid", nulo=True), c("screen", "texto", nulo=True),
   c("instruction", "texto"), c("status", "texto", "running"), c("answer", "texto", nulo=True), c("error", "texto", nulo=True),
   c("model", "texto"), c("input_tokens", "entero", 0), c("output_tokens", "entero", 0), c("cost_micros", "grande", 0),
   c("steps", "entero", 0), c("finished_at", "fecha_hora", nulo=True)],
  [r("user", "users", nulo=True, borrar="SetNull")],
  indices=[["organization_id", "created_at"], ["conversation_id", "created_at"], ["parent_run_id"]],
  sql=NO_NEGATIVO("ai_runs", "input_tokens", "output_tokens", "cost_micros", "steps")
      + ['ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_status_check" CHECK ("status" IN (\'running\', \'done\', \'failed\', \'stopped\'));'])
t("AiRunStep", "ai_run_steps", 5, "org", "Cada herramienta que usa un agente en una ejecución, con lo que pidió y un resumen de lo que recibió",
  [c("position", "entero"), c("tool", "texto"), c("input", "json", "{}"), c("output", "texto", nulo=True), c("is_error", "si_no", False)],
  [r("run", "ai_runs", borrar="Cascade")], unicos=[["run_id", "position"]], sin_actualizar=True)
t("AiProposal", "ai_proposals", 5, "tienda?", "Un cambio que un agente deja preparado para que una persona lo apruebe o lo descarte",
  [c("agent_key", "texto"), c("kind", "texto"), c("title", "texto"), c("summary", "texto"), c("payload", "json", "{}"),
   c("before", "json", nulo=True), c("status", "texto", "pending"), c("result", "json", nulo=True), c("error", "texto", nulo=True),
   c("decided_at", "fecha_hora", nulo=True)],
  [r("run", "ai_runs", borrar="Cascade"), r("decided_by", "users", nulo=True, borrar="SetNull")],
  indices=[["organization_id", "status", "created_at"]],
  sql=['ALTER TABLE "ai_proposals" ADD CONSTRAINT "ai_proposals_status_check" CHECK ("status" IN (\'pending\', \'applied\', \'discarded\', \'failed\'));'])
t("AiMemory", "ai_memories", 5, "tienda?", "Lo que la IA recuerda de la organización o de una tienda: datos, gustos, decisiones e investigaciones",
  [c("kind", "texto", "fact"), c("text", "texto"), c("agent_key", "texto", nulo=True)],
  [r("run", "ai_runs", nulo=True), r("created_by", "users", nulo=True, borrar="SetNull")],
  indices=[["organization_id", "created_at"]],
  sql=['ALTER TABLE "ai_memories" ADD CONSTRAINT "ai_memories_kind_check" CHECK ("kind" IN (\'fact\', \'preference\', \'decision\', \'research\'));',
       'ALTER TABLE "ai_memories" ADD CONSTRAINT "ai_memories_text_check" CHECK (length("text") BETWEEN 1 AND 4000);'])
