-- ZOCO · Migración 20: el correo de «pago recibido».

-- Cuándo se avisó a quien compró en la tienda de que su pago había llegado: así el aviso sale una sola vez.
ALTER TABLE "orders" ADD COLUMN "paid_notice_sent_at" TIMESTAMPTZ(6);

-- Los pedidos de la tienda cobrados desde p_desde a los que aún no se ha avisado. La usa el aviso periódico, que no es de ninguna
-- organización: por eso es una función con los permisos justos, que solo devuelve a quién avisar.
-- Para responder, zoco_escaparate puede leer de los pedidos solo esto (además de lo que ya leía para el barrido de pedidos sin pagar).
GRANT SELECT ("organization_id", "store_id", "source", "paid_at", "paid_notice_sent_at") ON "orders" TO zoco_escaparate;
CREATE FUNCTION cobros_por_avisar(p_desde timestamptz)
  RETURNS TABLE (organization_id uuid, store_id uuid, order_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
$$
  SELECT o."organization_id", o."store_id", o."id"
  FROM "orders" o
  WHERE o."source" = 'web' AND o."payment_status" = 'paid' AND o."status" <> 'cancelled'
    AND o."paid_at" >= p_desde AND o."paid_notice_sent_at" IS NULL
  ORDER BY o."paid_at"
  LIMIT 200
$$;
ALTER FUNCTION cobros_por_avisar(timestamptz) OWNER TO zoco_escaparate;
REVOKE ALL ON FUNCTION cobros_por_avisar(timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cobros_por_avisar(timestamptz) TO zoco_app;
