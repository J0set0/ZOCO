-- ZOCO · DISEÑO de las fases que faltan: permisos, separación entre organizaciones y comprobaciones.
-- Archivo generado a partir de diseno/definicion.py: no se edita a mano.
-- Se aplica después de crear las tablas. Al construir cada fase, su bloque pasa a una migración.

-- bundle_items · De qué variantes se compone un pack y cuántas unidades lleva de cada una
ALTER TABLE "bundle_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bundle_items" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "bundle_items" TO zoco_app;
CREATE POLICY bundle_items_propia ON "bundle_items" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_quantity_positivo" CHECK ("quantity" > 0);
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_no_consigo_mismo" CHECK ("bundle_variant_id" <> "component_variant_id");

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


-- Permisos y su reparto entre los roles de partida.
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
