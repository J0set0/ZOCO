-- ZOCO · Migración 9: comprar en la tienda pública.

-- Quien compra sin cuenta ve su pedido con un enlace que lleva una clave al azar. Solo se guarda su huella:
-- con lo que hay en la base de datos no se puede rehacer el enlace.
ALTER TABLE "orders" ADD COLUMN "access_key_hash" TEXT;
CREATE UNIQUE INDEX "orders_access_key_hash_key" ON "orders"("access_key_hash");

-- Un carrito lleva como mucho 99 unidades de cada cosa.
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_quantity_check" CHECK ("quantity" BETWEEN 1 AND 99);
