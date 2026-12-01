-- ZOCO · Migración 17: el pago en línea (tarjeta con Stripe o Redsys, pago desde el banco con GoCardless).

-- Los pedidos que se pagan en línea y se quedan sin pagar se cancelan solos al cabo de un tiempo, para soltar el género apartado.
-- El barrido no está dentro de ninguna organización, así que pregunta a esta operación del usuario aparte de lo público
-- (zoco_escaparate), que solo responde qué pedidos cumplen eso: de qué organización y tienda son y su número interno. Nada más.
-- Después, cada pedido se cancela dentro de su organización, con su separación de siempre.
GRANT SELECT ("id", "organization_id", "store_id", "order_id", "provider", "status", "created_at") ON "payments" TO zoco_escaparate;
CREATE POLICY escaparate_leer_cobros ON "payments" FOR SELECT TO zoco_escaparate USING (true);
GRANT SELECT ("id", "status", "payment_status") ON "orders" TO zoco_escaparate;
CREATE POLICY escaparate_leer_pedidos ON "orders" FOR SELECT TO zoco_escaparate USING (true);

CREATE FUNCTION pedidos_sin_pagar(p_antes timestamptz, p_proveedores text[])
  RETURNS TABLE (organization_id uuid, store_id uuid, order_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
$$
  -- El último intento de pago de cada pedido de la última semana; si es en línea, no está cobrado y es anterior a p_antes, el pedido se ha quedado sin pagar.
  SELECT u."organization_id", u."store_id", u."order_id"
  FROM (
    SELECT DISTINCT ON (p."order_id") p."organization_id", p."store_id", p."order_id", p."provider", p."status", p."created_at"
    FROM "payments" p
    WHERE p."created_at" > p_antes - interval '7 days'
    ORDER BY p."order_id", p."created_at" DESC, p."id" DESC
  ) u
  JOIN "orders" o ON o."id" = u."order_id"
  WHERE u."provider" = ANY (p_proveedores) AND u."status" IN ('pending', 'failed', 'cancelled') AND u."created_at" < p_antes
    AND o."status" = 'pending' AND o."payment_status" IN ('unpaid', 'failed')
  LIMIT 200
$$;
ALTER FUNCTION pedidos_sin_pagar(timestamptz, text[]) OWNER TO zoco_escaparate;
REVOKE ALL ON FUNCTION pedidos_sin_pagar(timestamptz, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION pedidos_sin_pagar(timestamptz, text[]) TO zoco_app;

-- Las claves de los proveedores solo se guardan cifradas (AES-256-GCM con el secreto del servidor): nunca en claro.
ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_credentials_ref_check" CHECK ("credentials_ref" IS NULL OR "credentials_ref" ~ '^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$');
-- Una forma de pago en línea sin claves no puede estar activa: no sabría cobrar.
ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_en_linea_conectada_check" CHECK ("provider" NOT IN ('stripe', 'redsys', 'gocardless') OR NOT "is_enabled" OR "credentials_ref" IS NOT NULL);
