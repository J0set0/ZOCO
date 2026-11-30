-- ZOCO · DISEÑO de las fases 1 a 3: permisos, separación entre organizaciones y comprobaciones.
-- Archivo generado a partir de diseno/definicion.py: no se edita a mano.
-- Se aplica después de crear las tablas. En la fase 1 cada bloque pasa a su migración.

-- sessions · Sesiones abiertas de cada persona. Se guarda la huella de la clave de sesión, nunca la clave
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sessions" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "sessions" TO zoco_app;
CREATE POLICY sessions_propia ON "sessions" TO zoco_app USING ("user_id" = app_user_id()) WITH CHECK ("user_id" = app_user_id());

-- user_tokens · Enlaces de un solo uso para cambiar la contraseña o confirmar el correo
ALTER TABLE "user_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_tokens" FORCE ROW LEVEL SECURITY;
-- La aplicación no tiene ningún permiso sobre esta tabla: solo se usa a través de las funciones de acceso.

-- mfa_recovery_codes · Códigos de rescate del doble paso, por si se pierde el móvil
ALTER TABLE "mfa_recovery_codes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mfa_recovery_codes" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "mfa_recovery_codes" TO zoco_app;
CREATE POLICY mfa_recovery_codes_propia ON "mfa_recovery_codes" TO zoco_app USING ("user_id" = app_user_id()) WITH CHECK ("user_id" = app_user_id());

-- invitations · Invitaciones a entrar en la organización, con el rol que tendrá la persona
ALTER TABLE "invitations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invitations" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "invitations" TO zoco_app;
CREATE POLICY invitations_propia ON "invitations" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- api_keys · Claves para conectar otros programas. Se guarda su huella y el principio, para reconocerla
ALTER TABLE "api_keys" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "api_keys" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "api_keys" TO zoco_app;
CREATE POLICY api_keys_propia ON "api_keys" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- security_events · Sucesos de seguridad: entradas fallidas, bloqueos, cambios de contraseña, avisos falsos de pago
ALTER TABLE "security_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "security_events" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "security_events" TO zoco_app;
CREATE POLICY security_events_ver ON "security_events" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY security_events_anotar ON "security_events" FOR INSERT TO zoco_app WITH CHECK ("organization_id" IS NULL OR "organization_id" = app_organization_id());

-- idempotency_keys · Recuerda las peticiones ya atendidas para que repetir una (un cobro, un pedido) no la haga dos veces
ALTER TABLE "idempotency_keys" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "idempotency_keys" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "idempotency_keys" TO zoco_app;
CREATE POLICY idempotency_keys_propia ON "idempotency_keys" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- domain_events · Lo que ha pasado (pedido pagado, producto creado) pendiente de avisar al resto del sistema
ALTER TABLE "domain_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "domain_events" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "domain_events" TO zoco_app;
CREATE POLICY domain_events_propia ON "domain_events" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- webhook_events · Avisos recibidos del proveedor de pagos, para comprobar su firma y no atender dos veces el mismo
ALTER TABLE "webhook_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "webhook_events" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "webhook_events" TO zoco_app;
CREATE POLICY webhook_events_propia ON "webhook_events" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- store_counters · Contadores correlativos de cada tienda: número de pedido y de factura
ALTER TABLE "store_counters" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "store_counters" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "store_counters" TO zoco_app;
CREATE POLICY store_counters_propia ON "store_counters" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "store_counters" ADD CONSTRAINT "store_counters_value_no_negativo" CHECK ("value" >= 0);

-- store_languages · Idiomas de cada tienda
ALTER TABLE "store_languages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "store_languages" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "store_languages" TO zoco_app;
CREATE POLICY store_languages_propia ON "store_languages" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
CREATE UNIQUE INDEX "store_languages_un_idioma_principal" ON "store_languages" ("store_id") WHERE "is_default";

-- store_currencies · Monedas en las que vende cada tienda
ALTER TABLE "store_currencies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "store_currencies" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "store_currencies" TO zoco_app;
CREATE POLICY store_currencies_propia ON "store_currencies" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
CREATE UNIQUE INDEX "store_currencies_una_moneda_principal" ON "store_currencies" ("store_id") WHERE "is_default";

-- tax_classes · Tipos de impuesto de la tienda: general, reducido, superreducido, exento
ALTER TABLE "tax_classes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tax_classes" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "tax_classes" TO zoco_app;
CREATE POLICY tax_classes_propia ON "tax_classes" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- tax_rates · Porcentaje de cada tipo de impuesto según el país y la región de entrega
ALTER TABLE "tax_rates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tax_rates" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "tax_rates" TO zoco_app;
CREATE POLICY tax_rates_propia ON "tax_rates" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_rate_entre_0_y_1" CHECK ("rate" >= 0 AND "rate" <= 1);

-- payment_methods · Formas de pago activadas. Las claves del proveedor no se guardan aquí: solo dónde están
ALTER TABLE "payment_methods" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payment_methods" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "payment_methods" TO zoco_app;
CREATE POLICY payment_methods_propia ON "payment_methods" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- shipping_zones · Zonas de envío: a qué países se envía
ALTER TABLE "shipping_zones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipping_zones" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "shipping_zones" TO zoco_app;
CREATE POLICY shipping_zones_propia ON "shipping_zones" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- shipping_methods · Formas de envío de cada zona, con su precio y su plazo
ALTER TABLE "shipping_methods" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipping_methods" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "shipping_methods" TO zoco_app;
CREATE POLICY shipping_methods_propia ON "shipping_methods" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "shipping_methods" ADD CONSTRAINT "shipping_methods_price_no_negativo" CHECK ("price" >= 0);
ALTER TABLE "shipping_methods" ADD CONSTRAINT "shipping_methods_free_over_no_negativo" CHECK ("free_over" >= 0);
ALTER TABLE "shipping_methods" ADD CONSTRAINT "shipping_methods_min_order_amount_no_negativo" CHECK ("min_order_amount" >= 0);
ALTER TABLE "shipping_methods" ADD CONSTRAINT "shipping_methods_max_order_amount_no_negativo" CHECK ("max_order_amount" >= 0);
ALTER TABLE "shipping_methods" ADD CONSTRAINT "shipping_methods_min_weight_grams_no_negativo" CHECK ("min_weight_grams" >= 0);
ALTER TABLE "shipping_methods" ADD CONSTRAINT "shipping_methods_max_weight_grams_no_negativo" CHECK ("max_weight_grams" >= 0);

-- assets · Archivos subidos: fotos, vídeos y lo que se descarga. Cada organización tiene su carpeta
ALTER TABLE "assets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "assets" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "assets" TO zoco_app;
CREATE POLICY assets_propia ON "assets" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "assets" ADD CONSTRAINT "assets_byte_size_no_negativo" CHECK ("byte_size" >= 0);
ALTER TABLE "assets" ADD CONSTRAINT "assets_en_su_carpeta" CHECK ("storage_key" LIKE 'org/' || "organization_id"::text || '/%' AND "storage_key" NOT LIKE '%..%');

-- product_categories · Categorías de productos, que pueden ir unas dentro de otras
ALTER TABLE "product_categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_categories" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "product_categories" TO zoco_app;
CREATE POLICY product_categories_propia ON "product_categories" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- products · Los productos. Cada uno se envía o se descarga
ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "products" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "products" TO zoco_app;
CREATE POLICY products_propia ON "products" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- product_category_links · En qué categorías está cada producto
ALTER TABLE "product_category_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_category_links" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "product_category_links" TO zoco_app;
CREATE POLICY product_category_links_propia ON "product_category_links" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- product_attributes · Características que diferencian variantes: talla, color, formato
ALTER TABLE "product_attributes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_attributes" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "product_attributes" TO zoco_app;
CREATE POLICY product_attributes_propia ON "product_attributes" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- product_attribute_values · Valores de cada característica: M, L, rojo, PDF
ALTER TABLE "product_attribute_values" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_attribute_values" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "product_attribute_values" TO zoco_app;
CREATE POLICY product_attribute_values_propia ON "product_attribute_values" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- product_variants · Variantes de cada producto: lo que de verdad se vende, con su referencia y su código de barras
ALTER TABLE "product_variants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_variants" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "product_variants" TO zoco_app;
CREATE POLICY product_variants_propia ON "product_variants" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_weight_grams_no_negativo" CHECK ("weight_grams" >= 0);
CREATE UNIQUE INDEX "product_variants_una_variante_principal" ON "product_variants" ("product_id") WHERE "is_default" AND "deleted_at" IS NULL;

-- variant_attribute_values · Qué valores tiene cada variante (talla M, color rojo)
ALTER TABLE "variant_attribute_values" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "variant_attribute_values" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "variant_attribute_values" TO zoco_app;
CREATE POLICY variant_attribute_values_propia ON "variant_attribute_values" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- product_images · Fotos y vídeos de cada producto, en su orden
ALTER TABLE "product_images" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_images" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "product_images" TO zoco_app;
CREATE POLICY product_images_propia ON "product_images" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- product_prices · Precio, precio anterior y coste de cada variante en cada moneda, con su fecha de entrada en vigor
ALTER TABLE "product_prices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_prices" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "product_prices" TO zoco_app;
CREATE POLICY product_prices_propia ON "product_prices" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "product_prices" ADD CONSTRAINT "product_prices_amount_no_negativo" CHECK ("amount" >= 0);
ALTER TABLE "product_prices" ADD CONSTRAINT "product_prices_compare_at_amount_no_negativo" CHECK ("compare_at_amount" >= 0);
ALTER TABLE "product_prices" ADD CONSTRAINT "product_prices_cost_amount_no_negativo" CHECK ("cost_amount" >= 0);

-- product_relations · Productos relacionados y sugerencias de venta
ALTER TABLE "product_relations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_relations" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "product_relations" TO zoco_app;
CREATE POLICY product_relations_propia ON "product_relations" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "product_relations" ADD CONSTRAINT "product_relations_no_consigo_mismo" CHECK ("product_id" <> "related_product_id");

-- digital_files · El archivo que recibe quien compra una variante digital
ALTER TABLE "digital_files" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "digital_files" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "digital_files" TO zoco_app;
CREATE POLICY digital_files_propia ON "digital_files" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "digital_files" ADD CONSTRAINT "digital_files_download_limit_no_negativo" CHECK ("download_limit" >= 0);
ALTER TABLE "digital_files" ADD CONSTRAINT "digital_files_expires_days_no_negativo" CHECK ("expires_days" >= 0);

-- bundle_items · De qué variantes se compone un pack y cuántas unidades lleva de cada una
ALTER TABLE "bundle_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bundle_items" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "bundle_items" TO zoco_app;
CREATE POLICY bundle_items_propia ON "bundle_items" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_quantity_positivo" CHECK ("quantity" > 0);
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_no_consigo_mismo" CHECK ("bundle_variant_id" <> "component_variant_id");

-- warehouses · Almacenes de la organización
ALTER TABLE "warehouses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "warehouses" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "warehouses" TO zoco_app;
CREATE POLICY warehouses_propia ON "warehouses" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- store_warehouses · Qué almacenes usa cada tienda. Compartir existencias exige apuntarlo aquí
ALTER TABLE "store_warehouses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "store_warehouses" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "store_warehouses" TO zoco_app;
CREATE POLICY store_warehouses_propia ON "store_warehouses" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- stock_items · Cuánto hay de cada variante en cada almacén, y cuánto está apartado
ALTER TABLE "stock_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_items" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "stock_items" TO zoco_app;
CREATE POLICY stock_items_propia ON "stock_items" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_on_hand_no_negativo" CHECK ("on_hand" >= 0);
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_reserved_no_negativo" CHECK ("reserved" >= 0);
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_low_stock_threshold_no_negativo" CHECK ("low_stock_threshold" >= 0);

-- stock_movements · Cada entrada y salida de existencias, con su motivo
ALTER TABLE "stock_movements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_movements" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "stock_movements" TO zoco_app;
CREATE POLICY stock_movements_ver ON "stock_movements" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY stock_movements_anotar ON "stock_movements" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_quantity_no_cero" CHECK ("quantity" <> 0);

-- suppliers · Proveedores, incluidos los de dropshipping
ALTER TABLE "suppliers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "suppliers" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "suppliers" TO zoco_app;
CREATE POLICY suppliers_propia ON "suppliers" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_lead_time_days_no_negativo" CHECK ("lead_time_days" >= 0);

-- supplier_products · Qué proveedor sirve cada variante, con su referencia y su coste
ALTER TABLE "supplier_products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "supplier_products" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "supplier_products" TO zoco_app;
CREATE POLICY supplier_products_propia ON "supplier_products" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_cost_amount_no_negativo" CHECK ("cost_amount" >= 0);

-- purchase_orders · Pedidos de compra a proveedores
ALTER TABLE "purchase_orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "purchase_orders" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "purchase_orders" TO zoco_app;
CREATE POLICY purchase_orders_propia ON "purchase_orders" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_total_no_negativo" CHECK ("total" >= 0);

-- purchase_order_items · Líneas de cada pedido de compra
ALTER TABLE "purchase_order_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "purchase_order_items" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "purchase_order_items" TO zoco_app;
CREATE POLICY purchase_order_items_propia ON "purchase_order_items" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_quantity_ordered_positivo" CHECK ("quantity_ordered" > 0);
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_quantity_received_no_negativo" CHECK ("quantity_received" >= 0);
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_unit_cost_no_negativo" CHECK ("unit_cost" >= 0);

-- customers · Clientes de cada tienda. Cada tienda guarda los suyos por separado
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customers" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "customers" TO zoco_app;
CREATE POLICY customers_propia ON "customers" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- customer_addresses · Direcciones de envío y de facturación de cada cliente
ALTER TABLE "customer_addresses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customer_addresses" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "customer_addresses" TO zoco_app;
CREATE POLICY customer_addresses_propia ON "customer_addresses" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- customer_segments · Grupos de clientes, hechos a mano o con reglas
ALTER TABLE "customer_segments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customer_segments" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "customer_segments" TO zoco_app;
CREATE POLICY customer_segments_propia ON "customer_segments" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- customer_segment_members · Qué clientes están en cada grupo
ALTER TABLE "customer_segment_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customer_segment_members" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "customer_segment_members" TO zoco_app;
CREATE POLICY customer_segment_members_propia ON "customer_segment_members" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- customer_consents · Cada permiso que da o retira un cliente (publicidad, condiciones), con su fecha y su origen
ALTER TABLE "customer_consents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customer_consents" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "customer_consents" TO zoco_app;
CREATE POLICY customer_consents_ver ON "customer_consents" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY customer_consents_anotar ON "customer_consents" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());

-- carts · Carritos, también los de quien no ha entrado con su cuenta
ALTER TABLE "carts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "carts" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "carts" TO zoco_app;
CREATE POLICY carts_propia ON "carts" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- cart_items · Lo que hay en cada carrito
ALTER TABLE "cart_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cart_items" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "cart_items" TO zoco_app;
CREATE POLICY cart_items_propia ON "cart_items" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_quantity_positivo" CHECK ("quantity" > 0);
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_unit_price_no_negativo" CHECK ("unit_price" >= 0);

-- orders · Los pedidos, con sus importes congelados en el momento de la compra
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "orders" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON "orders" TO zoco_app;
CREATE POLICY orders_propia ON "orders" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "orders" ADD CONSTRAINT "orders_subtotal_no_negativo" CHECK ("subtotal" >= 0);
ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_total_no_negativo" CHECK ("discount_total" >= 0);
ALTER TABLE "orders" ADD CONSTRAINT "orders_shipping_total_no_negativo" CHECK ("shipping_total" >= 0);
ALTER TABLE "orders" ADD CONSTRAINT "orders_tax_total_no_negativo" CHECK ("tax_total" >= 0);
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_no_negativo" CHECK ("total" >= 0);

-- order_items · Líneas de cada pedido, con el nombre, el precio y el coste de ese momento
ALTER TABLE "order_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "order_items" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "order_items" TO zoco_app;
CREATE POLICY order_items_propia ON "order_items" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_quantity_positivo" CHECK ("quantity" > 0);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_unit_price_no_negativo" CHECK ("unit_price" >= 0);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_unit_cost_no_negativo" CHECK ("unit_cost" >= 0);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_tax_amount_no_negativo" CHECK ("tax_amount" >= 0);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_discount_amount_no_negativo" CHECK ("discount_amount" >= 0);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_total_no_negativo" CHECK ("total" >= 0);

-- order_addresses · Dirección de envío y de facturación de cada pedido, tal como eran al comprar
ALTER TABLE "order_addresses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "order_addresses" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "order_addresses" TO zoco_app;
CREATE POLICY order_addresses_propia ON "order_addresses" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- order_status_history · Cada cambio de estado de un pedido: quién lo hizo y cuándo
ALTER TABLE "order_status_history" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "order_status_history" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "order_status_history" TO zoco_app;
CREATE POLICY order_status_history_ver ON "order_status_history" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY order_status_history_anotar ON "order_status_history" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());

-- stock_reservations · Existencias apartadas para un carrito o un pedido mientras se paga
ALTER TABLE "stock_reservations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_reservations" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "stock_reservations" TO zoco_app;
CREATE POLICY stock_reservations_propia ON "stock_reservations" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_quantity_positivo" CHECK ("quantity" > 0);

-- payments · Cobros. Solo la referencia del proveedor y los cuatro últimos números: nunca la tarjeta ni su código
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payments" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON "payments" TO zoco_app;
CREATE POLICY payments_propia ON "payments" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_positivo" CHECK ("amount" > 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_solo_cuatro_cifras" CHECK ("card_last4" IS NULL OR "card_last4" ~ '^[0-9]{4}$');

-- returns · Devoluciones pedidas por los clientes
ALTER TABLE "returns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "returns" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON "returns" TO zoco_app;
CREATE POLICY returns_propia ON "returns" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- return_items · Qué líneas del pedido se devuelven y si vuelven al almacén
ALTER TABLE "return_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "return_items" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "return_items" TO zoco_app;
CREATE POLICY return_items_propia ON "return_items" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "return_items" ADD CONSTRAINT "return_items_quantity_positivo" CHECK ("quantity" > 0);

-- refunds · Reembolsos de un cobro
ALTER TABLE "refunds" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "refunds" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON "refunds" TO zoco_app;
CREATE POLICY refunds_propia ON "refunds" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_amount_positivo" CHECK ("amount" > 0);

-- shipments · Envíos de cada pedido, desde un almacén propio o desde el proveedor de dropshipping
ALTER TABLE "shipments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipments" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "shipments" TO zoco_app;
CREATE POLICY shipments_propia ON "shipments" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- shipment_items · Qué líneas del pedido van en cada envío
ALTER TABLE "shipment_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipment_items" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "shipment_items" TO zoco_app;
CREATE POLICY shipment_items_propia ON "shipment_items" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_quantity_positivo" CHECK ("quantity" > 0);

-- invoices · Facturas y facturas rectificativas, con numeración correlativa. Una vez emitidas no se tocan
ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invoices" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "invoices" TO zoco_app;
CREATE POLICY invoices_ver ON "invoices" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY invoices_anotar ON "invoices" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());

-- download_grants · Permiso de descarga que recibe quien compra un producto digital
ALTER TABLE "download_grants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "download_grants" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "download_grants" TO zoco_app;
CREATE POLICY download_grants_propia ON "download_grants" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "download_grants" ADD CONSTRAINT "download_grants_downloads_count_no_negativo" CHECK ("downloads_count" >= 0);
ALTER TABLE "download_grants" ADD CONSTRAINT "download_grants_download_limit_no_negativo" CHECK ("download_limit" >= 0);

-- import_jobs · Cada importación de productos, clientes o pedidos desde un archivo o desde otra tienda, con su avance
ALTER TABLE "import_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "import_jobs" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "import_jobs" TO zoco_app;
CREATE POLICY import_jobs_propia ON "import_jobs" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_total_rows_no_negativo" CHECK ("total_rows" >= 0);
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_processed_rows_no_negativo" CHECK ("processed_rows" >= 0);
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_created_rows_no_negativo" CHECK ("created_rows" >= 0);
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_updated_rows_no_negativo" CHECK ("updated_rows" >= 0);
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_failed_rows_no_negativo" CHECK ("failed_rows" >= 0);

-- import_job_errors · Las filas de una importación que no se han podido traer, con el motivo
ALTER TABLE "import_job_errors" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "import_job_errors" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "import_job_errors" TO zoco_app;
CREATE POLICY import_job_errors_propia ON "import_job_errors" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- import_mappings · Qué ficha de ZOCO corresponde a cada ficha de la tienda de origen, para no duplicar al repetir una importación
ALTER TABLE "import_mappings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "import_mappings" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "import_mappings" TO zoco_app;
CREATE POLICY import_mappings_propia ON "import_mappings" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- export_jobs · Cada exportación de datos a un archivo, que caduca a los pocos días
ALTER TABLE "export_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "export_jobs" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "export_jobs" TO zoco_app;
CREATE POLICY export_jobs_propia ON "export_jobs" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_formato_valido" CHECK ("format" IN ('csv', 'json', 'zip'));

-- discounts · Descuentos: porcentaje, importe fijo, envío gratis o «lleva X y paga Y». Automáticos o con cupón
ALTER TABLE "discounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "discounts" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "discounts" TO zoco_app;
CREATE POLICY discounts_propia ON "discounts" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_amount_no_negativo" CHECK ("amount" >= 0);
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_min_order_amount_no_negativo" CHECK ("min_order_amount" >= 0);
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_times_used_no_negativo" CHECK ("times_used" >= 0);
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_usage_limit_no_negativo" CHECK ("usage_limit" >= 0);
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_usage_limit_per_customer_no_negativo" CHECK ("usage_limit_per_customer" >= 0);
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_percent_entre_0_y_1" CHECK ("percent" IS NULL OR ("percent" > 0 AND "percent" <= 1));
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_datos_segun_tipo" CHECK (("kind" = 'percentage' AND "percent" IS NOT NULL) OR ("kind" = 'fixed_amount' AND "amount" IS NOT NULL AND "currency" IS NOT NULL) OR ("kind" = 'free_shipping') OR ("kind" = 'buy_x_get_y' AND "buy_quantity" > 0 AND "get_quantity" > 0));

-- discount_targets · A qué productos o categorías se aplica un descuento. Sin filas, se aplica a todo el pedido
ALTER TABLE "discount_targets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "discount_targets" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "discount_targets" TO zoco_app;
CREATE POLICY discount_targets_propia ON "discount_targets" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "discount_targets" ADD CONSTRAINT "discount_targets_uno_u_otro" CHECK (("product_id" IS NULL) <> ("category_id" IS NULL));

-- coupons · Códigos de cupón de un descuento
ALTER TABLE "coupons" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "coupons" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "coupons" TO zoco_app;
CREATE POLICY coupons_propia ON "coupons" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_usage_limit_no_negativo" CHECK ("usage_limit" >= 0);
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_times_used_no_negativo" CHECK ("times_used" >= 0);

-- discount_redemptions · Cada vez que un pedido usa un descuento, con lo que ahorró
ALTER TABLE "discount_redemptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "discount_redemptions" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "discount_redemptions" TO zoco_app;
CREATE POLICY discount_redemptions_ver ON "discount_redemptions" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY discount_redemptions_anotar ON "discount_redemptions" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_amount_no_negativo" CHECK ("amount" >= 0);

-- gift_cards · Tarjetas regalo. Se guarda la huella del código y sus cuatro últimos caracteres, nunca el código
ALTER TABLE "gift_cards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_cards" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON "gift_cards" TO zoco_app;
CREATE POLICY gift_cards_propia ON "gift_cards" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_initial_amount_positivo" CHECK ("initial_amount" > 0);
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_saldo_valido" CHECK ("balance_amount" >= 0 AND "balance_amount" <= "initial_amount");

-- gift_card_transactions · Cada carga y cada gasto de una tarjeta regalo
ALTER TABLE "gift_card_transactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_transactions" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "gift_card_transactions" TO zoco_app;
CREATE POLICY gift_card_transactions_ver ON "gift_card_transactions" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY gift_card_transactions_anotar ON "gift_card_transactions" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_amount_no_cero" CHECK ("amount" <> 0);

-- translations · Traducciones de los textos de la tienda (productos, categorías, páginas), hechas por IA o a mano
ALTER TABLE "translations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "translations" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "translations" TO zoco_app;
CREATE POLICY translations_propia ON "translations" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- themes · Temas de cada tienda: colores, tipografías y medidas. Solo uno está activo
ALTER TABLE "themes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "themes" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "themes" TO zoco_app;
CREATE POLICY themes_propia ON "themes" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
CREATE UNIQUE INDEX "themes_un_tema_activo" ON "themes" ("store_id") WHERE "is_active";

-- components · Catálogo de piezas con las que se montan las páginas. Las de sistema las ven todas las organizaciones
ALTER TABLE "components" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "components" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "components" TO zoco_app;
CREATE POLICY components_ver ON "components" FOR SELECT TO zoco_app USING ("organization_id" IS NULL OR "organization_id" = app_organization_id());
CREATE POLICY components_crear ON "components" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());
CREATE POLICY components_cambiar ON "components" FOR UPDATE TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
CREATE POLICY components_borrar ON "components" FOR DELETE TO zoco_app USING ("organization_id" = app_organization_id());

-- sections · Secciones guardadas para reutilizar, como la cabecera y el pie
ALTER TABLE "sections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sections" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "sections" TO zoco_app;
CREATE POLICY sections_propia ON "sections" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- pages · Páginas de cada tienda: portada, producto, categoría, carrito, pago, legales y las propias
ALTER TABLE "pages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pages" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "pages" TO zoco_app;
CREATE POLICY pages_propia ON "pages" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- page_versions · Cada versión guardada de una página, en el formato propio de plantillas. No se cambian: se crea otra
ALTER TABLE "page_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "page_versions" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "page_versions" TO zoco_app;
CREATE POLICY page_versions_ver ON "page_versions" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY page_versions_anotar ON "page_versions" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_version_positivo" CHECK ("version" > 0);

-- navigation_menus · Menús de la tienda: el principal y el del pie
ALTER TABLE "navigation_menus" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "navigation_menus" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "navigation_menus" TO zoco_app;
CREATE POLICY navigation_menus_propia ON "navigation_menus" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- navigation_items · Enlaces de cada menú, que pueden ir unos dentro de otros
ALTER TABLE "navigation_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "navigation_items" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "navigation_items" TO zoco_app;
CREATE POLICY navigation_items_propia ON "navigation_items" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- store_publications · Cada publicación de la tienda. Permite volver a una anterior
ALTER TABLE "store_publications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "store_publications" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "store_publications" TO zoco_app;
CREATE POLICY store_publications_ver ON "store_publications" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY store_publications_anotar ON "store_publications" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "store_publications" ADD CONSTRAINT "store_publications_version_positivo" CHECK ("version" > 0);

-- publication_pages · Qué versión de cada página salió en cada publicación
ALTER TABLE "publication_pages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "publication_pages" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "publication_pages" TO zoco_app;
CREATE POLICY publication_pages_ver ON "publication_pages" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY publication_pages_anotar ON "publication_pages" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());

-- redirects · Redirecciones de direcciones antiguas a nuevas
ALTER TABLE "redirects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "redirects" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "redirects" TO zoco_app;
CREATE POLICY redirects_propia ON "redirects" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "redirects" ADD CONSTRAINT "redirects_codigo_valido" CHECK ("status_code" IN (301, 302, 307, 308));

-- customer_sessions · Sesiones de los clientes en la tienda pública
ALTER TABLE "customer_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customer_sessions" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "customer_sessions" TO zoco_app;
CREATE POLICY customer_sessions_propia ON "customer_sessions" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- daily_store_metrics · Resumen diario de cada tienda. Separa lo vendido, lo cobrado y el coste
ALTER TABLE "daily_store_metrics" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "daily_store_metrics" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "daily_store_metrics" TO zoco_app;
CREATE POLICY daily_store_metrics_propia ON "daily_store_metrics" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- daily_product_metrics · Resumen diario de cada variante: visitas, carritos, unidades, ingresos y coste
ALTER TABLE "daily_product_metrics" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "daily_product_metrics" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "daily_product_metrics" TO zoco_app;
CREATE POLICY daily_product_metrics_propia ON "daily_product_metrics" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- reports · Informes guardados, con su programación y a quién se envían
ALTER TABLE "reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reports" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "reports" TO zoco_app;
CREATE POLICY reports_propia ON "reports" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- report_runs · Cada vez que se genera un informe, con su archivo
ALTER TABLE "report_runs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "report_runs" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "report_runs" TO zoco_app;
CREATE POLICY report_runs_propia ON "report_runs" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- alert_rules · Reglas de alerta: qué cifra vigilar y cuándo avisar
ALTER TABLE "alert_rules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "alert_rules" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "alert_rules" TO zoco_app;
CREATE POLICY alert_rules_propia ON "alert_rules" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_window_minutes_positivo" CHECK ("window_minutes" > 0);
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_operador_valido" CHECK ("operator" IN ('<', '<=', '>', '>=', '='));

-- alerts · Alertas levantadas: pocas existencias, pagos que fallan, un servicio caído
ALTER TABLE "alerts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "alerts" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "alerts" TO zoco_app;
CREATE POLICY alerts_propia ON "alerts" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- notifications · Avisos para cada persona dentro del panel
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notifications" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "notifications" TO zoco_app;
CREATE POLICY notifications_ver ON "notifications" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id() AND "user_id" = app_user_id());
CREATE POLICY notifications_crear ON "notifications" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());
CREATE POLICY notifications_cambiar ON "notifications" FOR UPDATE TO zoco_app USING ("organization_id" = app_organization_id() AND "user_id" = app_user_id()) WITH CHECK ("organization_id" = app_organization_id() AND "user_id" = app_user_id());
CREATE POLICY notifications_borrar ON "notifications" FOR DELETE TO zoco_app USING ("organization_id" = app_organization_id() AND "user_id" = app_user_id());

-- ───────────────────────── Entrada al programa: personas, sesiones y enlaces de un solo uso ─────────────────────────
-- La aplicación (zoco_app) no puede leer contraseñas ni claves de sesión, ni crear personas por su cuenta.
-- Todo eso pasa por las funciones «acceso_…», que pertenecen a un usuario aparte (zoco_acceso) que
-- solo tiene permiso sobre estas tablas. Así, un fallo en una consulta de la aplicación no expone contraseñas.

DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'zoco_acceso') THEN
    CREATE ROLE zoco_acceso NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO zoco_acceso;
GRANT SELECT, INSERT, UPDATE ON "users" TO zoco_acceso;
GRANT SELECT, INSERT, UPDATE, DELETE ON "sessions", "user_tokens" TO zoco_acceso;

-- Personas: cada una se ve a sí misma y a quienes comparten su organización. Nunca la contraseña.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" FORCE ROW LEVEL SECURITY;
REVOKE ALL ON "users" FROM zoco_app;
GRANT SELECT ("id", "email", "name", "is_active", "email_verified_at", "last_login_at", "mfa_enabled_at", "created_at", "updated_at") ON "users" TO zoco_app;
GRANT UPDATE ("name", "updated_at") ON "users" TO zoco_app;
CREATE POLICY usuarios_ver ON "users" FOR SELECT TO zoco_app USING (
  "id" = app_user_id()
  OR EXISTS (SELECT 1 FROM "memberships" m WHERE m."user_id" = "users"."id" AND m."organization_id" = app_organization_id())
);
CREATE POLICY usuarios_cambiar ON "users" FOR UPDATE TO zoco_app
  USING ("id" = app_user_id()) WITH CHECK ("id" = app_user_id());
CREATE POLICY acceso_total ON "users" TO zoco_acceso USING (true) WITH CHECK (true);

-- Sesiones: cada persona ve y cierra las suyas, pero no puede leer la huella de la clave ni crear sesiones.
REVOKE ALL ON "sessions" FROM zoco_app;
GRANT SELECT ("id", "user_id", "active_organization_id", "ip", "user_agent", "mfa_verified_at", "last_seen_at", "expires_at", "revoked_at", "created_at") ON "sessions" TO zoco_app;
GRANT UPDATE ("active_organization_id", "revoked_at") ON "sessions" TO zoco_app;
CREATE POLICY acceso_total ON "sessions" TO zoco_acceso USING (true) WITH CHECK (true);
CREATE POLICY acceso_total ON "user_tokens" TO zoco_acceso USING (true) WITH CHECK (true);

-- Busca a una persona por su correo para comprobar su contraseña al entrar.
CREATE FUNCTION acceso_usuario_por_correo(p_correo citext)
  RETURNS TABLE (id uuid, password_hash text, is_active boolean, mfa_secret text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ SELECT u."id", u."password_hash", u."is_active", u."mfa_secret" FROM "users" u WHERE u."email" = p_correo $$;

-- Da de alta a una persona (al aceptar una invitación o al crear la primera organización).
CREATE FUNCTION acceso_registrar_usuario(p_correo citext, p_nombre text, p_hash text)
  RETURNS uuid
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ INSERT INTO "users" ("email", "name", "password_hash") VALUES (p_correo, p_nombre, p_hash) RETURNING "id" $$;

-- Abre una sesión. Recibe la huella de la clave, nunca la clave.
CREATE FUNCTION acceso_abrir_sesion(p_usuario uuid, p_huella text, p_caduca timestamptz, p_ip inet, p_navegador text)
  RETURNS uuid
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    WITH nueva AS (
      INSERT INTO "sessions" ("user_id", "token_hash", "expires_at", "ip", "user_agent")
      VALUES (p_usuario, p_huella, p_caduca, p_ip, p_navegador) RETURNING "id"
    ), marca AS (
      UPDATE "users" SET "last_login_at" = now() WHERE "id" = p_usuario
    )
    SELECT "id" FROM nueva
  $$;

-- Devuelve la sesión de una huella, solo si sigue viva: ni caducada, ni cerrada, ni de una persona desactivada.
CREATE FUNCTION acceso_sesion(p_huella text)
  RETURNS TABLE (id uuid, user_id uuid, active_organization_id uuid, mfa_verified_at timestamptz, expires_at timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
  $$
    SELECT s."id", s."user_id", s."active_organization_id", s."mfa_verified_at", s."expires_at"
    FROM "sessions" s JOIN "users" u ON u."id" = s."user_id"
    WHERE s."token_hash" = p_huella AND s."revoked_at" IS NULL AND s."expires_at" > now() AND u."is_active"
  $$;

ALTER FUNCTION acceso_usuario_por_correo(citext) OWNER TO zoco_acceso;
ALTER FUNCTION acceso_registrar_usuario(citext, text, text) OWNER TO zoco_acceso;
ALTER FUNCTION acceso_abrir_sesion(uuid, text, timestamptz, inet, text) OWNER TO zoco_acceso;
ALTER FUNCTION acceso_sesion(text) OWNER TO zoco_acceso;
REVOKE ALL ON FUNCTION acceso_usuario_por_correo(citext), acceso_registrar_usuario(citext, text, text),
  acceso_abrir_sesion(uuid, text, timestamptz, inet, text), acceso_sesion(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION acceso_usuario_por_correo(citext), acceso_registrar_usuario(citext, text, text),
  acceso_abrir_sesion(uuid, text, timestamptz, inet, text), acceso_sesion(text) TO zoco_app;

-- Permisos nuevos y su reparto entre los roles de partida.
INSERT INTO "permissions" ("key", "description") VALUES
  ('organizacion.administrar', 'Cambiar los datos y los usuarios de la organización'),
  ('tiendas.ver', 'Ver las tiendas'),
  ('tiendas.gestionar', 'Crear, editar, publicar y archivar tiendas'),
  ('auditoria.ver', 'Consultar el registro de actividad'),
  ('usuarios.gestionar', 'Invitar personas y cambiar sus permisos'),
  ('claves_api.gestionar', 'Crear y anular claves de la API'),
  ('seguridad.ver', 'Ver los sucesos de seguridad'),
  ('tiendas.publicar', 'Publicar una tienda y volver a una publicación anterior'),
  ('productos.ver', 'Ver productos, categorías y precios'),
  ('productos.gestionar', 'Crear y cambiar productos, variantes, precios y archivos'),
  ('existencias.ver', 'Ver almacenes y existencias'),
  ('existencias.gestionar', 'Ajustar existencias y gestionar almacenes'),
  ('compras.gestionar', 'Gestionar proveedores y pedidos de compra'),
  ('clientes.ver', 'Ver clientes'),
  ('clientes.gestionar', 'Crear, cambiar y anonimizar clientes'),
  ('clientes.exportar', 'Exportar datos de clientes'),
  ('pedidos.ver', 'Ver pedidos, envíos y devoluciones'),
  ('pedidos.gestionar', 'Crear y cambiar pedidos, envíos y devoluciones'),
  ('pagos.ver', 'Ver pagos y reembolsos'),
  ('pagos.reembolsar', 'Cobrar y reembolsar'),
  ('facturas.emitir', 'Emitir facturas y facturas rectificativas'),
  ('diseno.editar', 'Editar temas, páginas, secciones y menús'),
  ('analitica.ver', 'Ver la analítica y las comparativas'),
  ('informes.gestionar', 'Crear y programar informes'),
  ('alertas.gestionar', 'Configurar alertas y atenderlas'),
  ('datos.importar', 'Traer productos, clientes y pedidos de un archivo o de otra tienda'),
  ('descuentos.gestionar', 'Crear descuentos, cupones y tarjetas regalo')
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r CROSS JOIN "permissions" p
WHERE r."organization_id" IS NULL AND (
     r."key" = 'propietario'
  OR (r."key" = 'administrador' AND p."key" <> 'organizacion.administrar')
  OR (r."key" = 'lector'        AND p."key" IN ('tiendas.ver', 'productos.ver', 'existencias.ver', 'clientes.ver', 'pedidos.ver', 'pagos.ver', 'analitica.ver'))
)
ON CONFLICT DO NOTHING;
