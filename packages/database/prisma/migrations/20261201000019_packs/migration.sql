-- ZOCO · Migración 19: packs de productos.

-- Un pack es un producto de una sola variante que lleva otras variantes de la tienda (un bolso y una cartera, tres velas…).
-- No tiene existencias propias: se vende mientras quede de lo que lleva, y al venderlo se aparta y sale lo que lleva.
CREATE TABLE "bundle_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "bundle_variant_id" UUID NOT NULL,
    "component_variant_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bundle_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "bundle_items_organization_id_idx" ON "bundle_items"("organization_id");
CREATE INDEX "bundle_items_store_id_idx" ON "bundle_items"("store_id");
CREATE INDEX "bundle_items_component_variant_id_idx" ON "bundle_items"("component_variant_id");
CREATE UNIQUE INDEX "bundle_items_bundle_variant_id_component_variant_id_key" ON "bundle_items"("bundle_variant_id", "component_variant_id");

ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_bundle_variant_id_store_id_fkey" FOREIGN KEY ("bundle_variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_component_variant_id_store_id_fkey" FOREIGN KEY ("component_variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Un pack no se lleva a sí mismo, y cada cosa va de 1 a 99 veces.
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_no_a_si_mismo" CHECK ("bundle_variant_id" <> "component_variant_id");
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_cantidad" CHECK ("quantity" BETWEEN 1 AND 99);

-- bundle_items · Lo que lleva cada pack
ALTER TABLE "bundle_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bundle_items" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON "bundle_items" TO zoco_app;
CREATE POLICY bundle_items_propia ON "bundle_items" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());

-- Lo que llevaba un pack cuando se vendió, tal cual: así su salida y su devolución no cambian si después se cambia el pack.
ALTER TABLE "order_items" ADD COLUMN "bundle_items" JSONB;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_bundle_items_lista" CHECK ("bundle_items" IS NULL OR jsonb_typeof("bundle_items") = 'array');

-- El cupón que tiene puesto un carrito: tiene que ser de la misma tienda (la referencia lleva la tienda) y tiene su índice.
-- Un cupón usado en un carrito no se borra (ni el código lo hace): se queda como historia, como el descuento.
ALTER TABLE "carts" DROP CONSTRAINT "carts_coupon_id_fkey";
ALTER TABLE "carts" ADD CONSTRAINT "carts_coupon_id_store_id_fkey" FOREIGN KEY ("coupon_id", "store_id") REFERENCES "coupons"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "carts_coupon_id_idx" ON "carts"("coupon_id");
