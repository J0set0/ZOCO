-- ZOCO · Migración 14: descuentos y cupones.

-- Un descuento rebaja un porcentaje o un importe (de todo el pedido o de unos productos o categorías) o regala el envío. Puede
-- aplicarse solo o con un código de cupón. Cada pedido que lo usa deja apuntado cuánto ahorró. El carrito guarda el cupón escrito.
-- CreateEnum
CREATE TYPE "discount_kind" AS ENUM ('percentage', 'fixed_amount', 'free_shipping', 'buy_x_get_y');

-- AlterTable
ALTER TABLE "carts" ADD COLUMN     "coupon_id" UUID;

-- CreateTable
CREATE TABLE "discounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "discount_kind" NOT NULL,
    "percent" DECIMAL(7,4),
    "amount" DECIMAL(14,2),
    "currency" CHAR(3),
    "buy_quantity" INTEGER,
    "get_quantity" INTEGER,
    "min_order_amount" DECIMAL(14,2),
    "is_automatic" BOOLEAN NOT NULL DEFAULT false,
    "is_combinable" BOOLEAN NOT NULL DEFAULT false,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "usage_limit" INTEGER,
    "usage_limit_per_customer" INTEGER,
    "times_used" INTEGER NOT NULL DEFAULT 0,
    "starts_at" TIMESTAMPTZ(6),
    "ends_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "discounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discount_targets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "discount_id" UUID NOT NULL,
    "product_id" UUID,
    "category_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discount_targets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupons" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "discount_id" UUID NOT NULL,
    "code" CITEXT NOT NULL,
    "usage_limit" INTEGER,
    "times_used" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6),
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discount_redemptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "discount_id" UUID NOT NULL,
    "coupon_id" UUID,
    "order_id" UUID NOT NULL,
    "customer_id" UUID,
    "amount" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discount_redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "discounts_organization_id_idx" ON "discounts"("organization_id");

-- CreateIndex
CREATE INDEX "discounts_store_id_idx" ON "discounts"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "discounts_id_store_id_key" ON "discounts"("id", "store_id");

-- CreateIndex
CREATE INDEX "discount_targets_organization_id_idx" ON "discount_targets"("organization_id");

-- CreateIndex
CREATE INDEX "discount_targets_store_id_idx" ON "discount_targets"("store_id");

-- CreateIndex
CREATE INDEX "discount_targets_discount_id_idx" ON "discount_targets"("discount_id");

-- CreateIndex
CREATE INDEX "discount_targets_product_id_idx" ON "discount_targets"("product_id");

-- CreateIndex
CREATE INDEX "discount_targets_category_id_idx" ON "discount_targets"("category_id");

-- CreateIndex
CREATE INDEX "coupons_organization_id_idx" ON "coupons"("organization_id");

-- CreateIndex
CREATE INDEX "coupons_discount_id_idx" ON "coupons"("discount_id");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_store_id_code_key" ON "coupons"("store_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_id_store_id_key" ON "coupons"("id", "store_id");

-- CreateIndex
CREATE INDEX "discount_redemptions_organization_id_idx" ON "discount_redemptions"("organization_id");

-- CreateIndex
CREATE INDEX "discount_redemptions_store_id_idx" ON "discount_redemptions"("store_id");

-- CreateIndex
CREATE INDEX "discount_redemptions_discount_id_idx" ON "discount_redemptions"("discount_id");

-- CreateIndex
CREATE INDEX "discount_redemptions_coupon_id_idx" ON "discount_redemptions"("coupon_id");

-- CreateIndex
CREATE INDEX "discount_redemptions_order_id_idx" ON "discount_redemptions"("order_id");

-- CreateIndex
CREATE INDEX "discount_redemptions_customer_id_idx" ON "discount_redemptions"("customer_id");

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_targets" ADD CONSTRAINT "discount_targets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_targets" ADD CONSTRAINT "discount_targets_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_targets" ADD CONSTRAINT "discount_targets_discount_id_store_id_fkey" FOREIGN KEY ("discount_id", "store_id") REFERENCES "discounts"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_targets" ADD CONSTRAINT "discount_targets_product_id_store_id_fkey" FOREIGN KEY ("product_id", "store_id") REFERENCES "products"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_targets" ADD CONSTRAINT "discount_targets_category_id_store_id_fkey" FOREIGN KEY ("category_id", "store_id") REFERENCES "product_categories"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_discount_id_store_id_fkey" FOREIGN KEY ("discount_id", "store_id") REFERENCES "discounts"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_discount_id_store_id_fkey" FOREIGN KEY ("discount_id", "store_id") REFERENCES "discounts"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_coupon_id_store_id_fkey" FOREIGN KEY ("coupon_id", "store_id") REFERENCES "coupons"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_customer_id_store_id_fkey" FOREIGN KEY ("customer_id", "store_id") REFERENCES "customers"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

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

-- Nombres y códigos razonables. El código no distingue mayúsculas (citext) y solo lleva letras, números, guiones y subrayados.
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_name_check" CHECK (length(btrim("name")) BETWEEN 1 AND 120);
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_fechas_check" CHECK ("starts_at" IS NULL OR "ends_at" IS NULL OR "ends_at" > "starts_at");
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_code_check" CHECK ("code" ~ '^[A-Za-z0-9_-]{3,40}$');
