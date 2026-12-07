-- ZOCO · Migración 25: las visitas de la tienda, para la analítica.

-- Una fila por visitante y día en cada tienda: cuántas páginas vio, si vio un producto, si añadió algo al carrito, si empezó a
-- pagar y si compró; de dónde vino y con qué aparato. No hay datos personales: ni dirección IP, ni cookies, ni correo.
-- «visitor» es una huella que se calcula con la dirección y el navegador de quien visita y un secreto de la instalación que
-- cambia cada día: sirve para no contar dos veces a la misma persona en un día, y al día siguiente ya no la reconoce.
CREATE TABLE "store_visits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "visitor" TEXT NOT NULL,
    "page_views" INTEGER NOT NULL DEFAULT 0,
    "saw_product" BOOLEAN NOT NULL DEFAULT false,
    "added_to_cart" BOOLEAN NOT NULL DEFAULT false,
    "began_checkout" BOOLEAN NOT NULL DEFAULT false,
    "purchased" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT,
    "device" TEXT NOT NULL,
    "landing" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_visits_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "product_views" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "add_to_carts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_views_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "store_visits_organization_id_idx" ON "store_visits"("organization_id");

CREATE UNIQUE INDEX "store_visits_store_id_date_visitor_key" ON "store_visits"("store_id", "date", "visitor");

CREATE INDEX "product_views_store_id_date_idx" ON "product_views"("store_id", "date");

CREATE INDEX "product_views_organization_id_idx" ON "product_views"("organization_id");

CREATE UNIQUE INDEX "product_views_product_id_date_key" ON "product_views"("product_id", "date");

ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "product_views" ADD CONSTRAINT "product_views_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "product_views" ADD CONSTRAINT "product_views_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "product_views" ADD CONSTRAINT "product_views_product_id_store_id_fkey" FOREIGN KEY ("product_id", "store_id") REFERENCES "products"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;


-- store_visits · Una fila por visitante y día en cada tienda: qué hizo (ver un producto, añadir al carrito, empezar a pagar, comprar), de dónde vino y con qué aparato. Sin datos personales
ALTER TABLE "store_visits" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "store_visits" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "store_visits" TO zoco_app;
CREATE POLICY store_visits_propia ON "store_visits" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_visitor_check" CHECK ("visitor" ~ '^[0-9a-f]{32}$');
ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_device_check" CHECK ("device" IN ('movil', 'tableta', 'ordenador'));
ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_source_check" CHECK ("source" IS NULL OR length("source") BETWEEN 1 AND 120);
ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_landing_check" CHECK ("landing" IS NULL OR "landing" IN ('inicio', 'producto', 'categoria', 'pagina', 'carrito', 'otra'));
ALTER TABLE "store_visits" ADD CONSTRAINT "store_visits_page_views_check" CHECK ("page_views" >= 0);

-- product_views · Cuántas veces se ha visto y se ha añadido al carrito cada producto, por día
ALTER TABLE "product_views" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_views" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "product_views" TO zoco_app;
CREATE POLICY product_views_propia ON "product_views" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "product_views" ADD CONSTRAINT "product_views_no_negativos" CHECK ("views" >= 0 AND "add_to_carts" >= 0);
