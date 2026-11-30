-- ZOCO · DISEÑO de la tabla de sucesos para la analítica (fase 3). Va en ClickHouse, no en PostgreSQL.
-- AVISO: este archivo es un diseño. No se ha podido ejecutar: en el entorno de trabajo no hay ClickHouse.
--
-- Aquí llega cada cosa que pasa en una tienda pública (visita, producto visto, añadido al carrito, pago
-- empezado, compra). De esta tabla salen los resúmenes diarios que se guardan en PostgreSQL
-- (daily_store_metrics y daily_product_metrics) y los cortes por canal, país y dispositivo.
--
-- No se guardan datos personales: ni correo, ni nombre, ni dirección IP. El visitante es un identificador
-- al azar que cambia cada día, y el cliente, su identificador interno.

CREATE TABLE IF NOT EXISTS events
(
    organization_id  UUID,
    store_id         UUID,
    event_id         UUID,
    type             LowCardinality(String),   -- page.viewed, product.viewed, cart.item_added, checkout.started, order.placed…
    occurred_at      DateTime64(3, 'UTC'),
    visitor_id       String,                   -- al azar, distinto cada día
    session_id       String,
    customer_id      Nullable(UUID),
    product_id       Nullable(UUID),
    variant_id       Nullable(UUID),
    order_id         Nullable(UUID),
    channel          LowCardinality(String),   -- directo, buscador, red social, correo, anuncio
    country          LowCardinality(FixedString(2)),
    device           LowCardinality(String),   -- móvil, tableta, ordenador
    path             String,
    referrer_host    String,
    quantity         Int32 DEFAULT 0,
    value            Decimal(14, 2) DEFAULT 0,
    currency         LowCardinality(FixedString(3)),
    properties       String DEFAULT '{}'       -- datos sueltos del suceso, en JSON
)
ENGINE = ReplacingMergeTree
PARTITION BY toYYYYMM(occurred_at)
ORDER BY (organization_id, store_id, type, occurred_at, event_id)
TTL toDateTime(occurred_at) + INTERVAL 25 MONTH;
-- ReplacingMergeTree con event_id en la clave: si un suceso llega dos veces, se queda una sola copia.
-- Toda consulta lleva siempre organization_id y store_id: los pone la API, nunca quien pregunta.
