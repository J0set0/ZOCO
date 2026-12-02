-- ZOCO · Migración 22: tarjetas regalo.

-- Una tarjeta regalo es saldo para gastar en la tienda. Del código solo se guarda la huella y sus cuatro últimos caracteres:
-- el código entero se enseña una vez, al crearla, y no se puede volver a ver. Cada carga y cada gasto queda apuntado, y el
-- saldo nunca baja de cero ni pasa de lo que se cargó.
CREATE TABLE "gift_cards" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "customer_id" UUID,
    "order_item_id" UUID,
    "code_hash" TEXT NOT NULL,
    "code_last4" TEXT NOT NULL,
    "code_encrypted" TEXT,
    "currency" CHAR(3) NOT NULL,
    "initial_amount" DECIMAL(14,2) NOT NULL,
    "balance_amount" DECIMAL(14,2) NOT NULL,
    "expires_at" TIMESTAMPTZ(6),
    "disabled_at" TIMESTAMPTZ(6),
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gift_cards_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "gift_card_transactions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "gift_card_id" UUID NOT NULL,
    "order_id" UUID,
    "return_id" UUID,
    "amount" DECIMAL(14,2) NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gift_card_transactions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "gift_cards_code_hash_key" ON "gift_cards"("code_hash");
CREATE UNIQUE INDEX "gift_cards_id_store_id_key" ON "gift_cards"("id", "store_id");
CREATE INDEX "gift_cards_organization_id_idx" ON "gift_cards"("organization_id");
CREATE INDEX "gift_cards_store_id_idx" ON "gift_cards"("store_id");
CREATE INDEX "gift_cards_customer_id_idx" ON "gift_cards"("customer_id");
CREATE INDEX "gift_cards_order_item_id_idx" ON "gift_cards"("order_item_id");
CREATE INDEX "gift_card_transactions_organization_id_idx" ON "gift_card_transactions"("organization_id");
CREATE INDEX "gift_card_transactions_store_id_idx" ON "gift_card_transactions"("store_id");
CREATE INDEX "gift_card_transactions_gift_card_id_idx" ON "gift_card_transactions"("gift_card_id");
CREATE INDEX "gift_card_transactions_order_id_idx" ON "gift_card_transactions"("order_id");
CREATE INDEX "gift_card_transactions_return_id_idx" ON "gift_card_transactions"("return_id");

ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_customer_id_store_id_fkey" FOREIGN KEY ("customer_id", "store_id") REFERENCES "customers"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_order_item_id_store_id_fkey" FOREIGN KEY ("order_item_id", "store_id") REFERENCES "order_items"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_gift_card_id_store_id_fkey" FOREIGN KEY ("gift_card_id", "store_id") REFERENCES "gift_cards"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_return_id_store_id_fkey" FOREIGN KEY ("return_id", "store_id") REFERENCES "returns"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- gift_cards · Tarjetas regalo. Se guarda la huella del código y sus cuatro últimos caracteres, nunca el código
ALTER TABLE "gift_cards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_cards" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON "gift_cards" TO zoco_app;
CREATE POLICY gift_cards_propia ON "gift_cards" TO zoco_app USING ("organization_id" = app_organization_id()) WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_initial_amount_positivo" CHECK ("initial_amount" > 0);
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_saldo_valido" CHECK ("balance_amount" >= 0 AND "balance_amount" <= "initial_amount");
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_code_last4_check" CHECK ("code_last4" ~ '^[A-Z0-9]{4}$');
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_note_check" CHECK ("note" IS NULL OR length("note") <= 200);

-- gift_card_transactions · Cada carga y cada gasto de una tarjeta regalo
ALTER TABLE "gift_card_transactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_transactions" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "gift_card_transactions" TO zoco_app;
CREATE POLICY gift_card_transactions_ver ON "gift_card_transactions" FOR SELECT TO zoco_app USING ("organization_id" = app_organization_id());
CREATE POLICY gift_card_transactions_anotar ON "gift_card_transactions" FOR INSERT TO zoco_app WITH CHECK ("organization_id" = app_organization_id());
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_amount_no_cero" CHECK ("amount" <> 0);

-- Canjear: la tarjeta que se ha puesto en el carrito, y en el pedido, cuánto ha cubierto. Lo que queda por cobrar de un pedido es
-- su total menos lo que cubre la tarjeta.
ALTER TABLE "carts" ADD COLUMN "gift_card_id" UUID;
CREATE INDEX "carts_gift_card_id_idx" ON "carts"("gift_card_id");
ALTER TABLE "carts" ADD CONSTRAINT "carts_gift_card_id_store_id_fkey" FOREIGN KEY ("gift_card_id", "store_id") REFERENCES "gift_cards"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD COLUMN "gift_card_id" UUID, ADD COLUMN "gift_card_amount" DECIMAL(14,2) NOT NULL DEFAULT 0;
CREATE INDEX "orders_gift_card_id_idx" ON "orders"("gift_card_id");
ALTER TABLE "orders" ADD CONSTRAINT "orders_gift_card_id_store_id_fkey" FOREIGN KEY ("gift_card_id", "store_id") REFERENCES "gift_cards"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_gift_card_amount_valido" CHECK ("gift_card_amount" >= 0 AND "gift_card_amount" <= "total" AND ("gift_card_amount" = 0 OR "gift_card_id" IS NOT NULL));

-- Vender: un producto puede ser una tarjeta regalo. Al cobrarse el pedido se crea una tarjeta por cada unidad; su código se guarda
-- cifrado (code_encrypted) para poder enseñárselo a quien la ha comprado en su pedido. Las que se dan desde el panel no lo guardan.
ALTER TABLE "products" ADD COLUMN "is_gift_card" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "products" ADD CONSTRAINT "products_tarjeta_regalo" CHECK (NOT "is_gift_card" OR ("delivery" = 'download' AND "tax_class_id" IS NULL AND NOT "is_bundle"));
ALTER TABLE "order_items" ADD COLUMN "is_gift_card" BOOLEAN NOT NULL DEFAULT false;
