-- ZOCO · Migración 3: comercio básico (fase 1).
-- Primera parte: tablas, generadas a partir del esquema.
-- Segunda parte: permisos, separación entre organizaciones, comprobaciones y entrada al programa, escritas a mano en diseno/.

-- CreateEnum
CREATE TYPE "token_purpose" AS ENUM ('password_reset', 'email_verification');

-- CreateEnum
CREATE TYPE "severity" AS ENUM ('info', 'warning', 'critical');

-- CreateEnum
CREATE TYPE "asset_kind" AS ENUM ('image', 'video', 'document', 'font', 'download');

-- CreateEnum
CREATE TYPE "product_status" AS ENUM ('draft', 'active', 'archived');

-- CreateEnum
CREATE TYPE "product_delivery" AS ENUM ('shipped', 'download');

-- CreateEnum
CREATE TYPE "product_relation_kind" AS ENUM ('related', 'upsell', 'cross_sell');

-- CreateEnum
CREATE TYPE "stock_movement_reason" AS ENUM ('purchase', 'sale', 'return', 'adjustment', 'transfer_in', 'transfer_out');

-- CreateEnum
CREATE TYPE "reservation_status" AS ENUM ('active', 'consumed', 'released', 'expired');

-- CreateEnum
CREATE TYPE "purchase_order_status" AS ENUM ('draft', 'sent', 'partially_received', 'received', 'cancelled');

-- CreateEnum
CREATE TYPE "consent_purpose" AS ENUM ('terms', 'privacy', 'marketing_email', 'marketing_sms', 'analytics');

-- CreateEnum
CREATE TYPE "cart_status" AS ENUM ('open', 'converted', 'abandoned');

-- CreateEnum
CREATE TYPE "order_status" AS ENUM ('pending', 'confirmed', 'processing', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "order_payment_status" AS ENUM ('unpaid', 'authorized', 'paid', 'partially_refunded', 'refunded', 'failed');

-- CreateEnum
CREATE TYPE "fulfillment_status" AS ENUM ('unfulfilled', 'partially_fulfilled', 'fulfilled', 'returned');

-- CreateEnum
CREATE TYPE "payment_state" AS ENUM ('pending', 'authorized', 'captured', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "refund_status" AS ENUM ('pending', 'succeeded', 'failed');

-- CreateEnum
CREATE TYPE "shipment_status" AS ENUM ('pending', 'shipped', 'in_transit', 'delivered', 'failed', 'returned');

-- CreateEnum
CREATE TYPE "return_status" AS ENUM ('requested', 'approved', 'rejected', 'received', 'refunded');

-- CreateEnum
CREATE TYPE "invoice_kind" AS ENUM ('invoice', 'credit_note');

-- CreateEnum
CREATE TYPE "address_kind" AS ENUM ('billing', 'shipping');

-- CreateEnum
CREATE TYPE "job_status" AS ENUM ('queued', 'running', 'done', 'failed', 'cancelled');

-- DropForeignKey
ALTER TABLE "memberships" DROP CONSTRAINT "memberships_store_id_fkey";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "email_verified_at" TIMESTAMPTZ(6),
ADD COLUMN     "last_login_at" TIMESTAMPTZ(6),
ADD COLUMN     "mfa_enabled_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "stores" ADD COLUMN     "country" CHAR(2) NOT NULL DEFAULT 'ES',
ADD COLUMN     "duplicated_from_store_id" UUID,
ADD COLUMN     "prices_include_tax" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "published_at" TIMESTAMPTZ(6),
ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'Europe/Madrid';

-- AlterTable
ALTER TABLE "store_domains" ADD COLUMN     "ssl_expires_at" TIMESTAMPTZ(6),
ADD COLUMN     "ssl_issued_at" TIMESTAMPTZ(6),
ADD COLUMN     "verification_token" TEXT,
ADD COLUMN     "verified_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "active_organization_id" UUID,
    "token_hash" TEXT NOT NULL,
    "ip" INET,
    "user_agent" TEXT,
    "mfa_verified_at" TIMESTAMPTZ(6),
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "purpose" "token_purpose" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mfa_recovery_codes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mfa_recovery_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID,
    "role_id" UUID NOT NULL,
    "invited_by_id" UUID,
    "email" CITEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "accepted_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_keys" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID,
    "created_by_id" UUID,
    "name" TEXT NOT NULL,
    "key_prefix" TEXT NOT NULL,
    "key_hash" TEXT NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "last_used_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "security_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID,
    "user_id" UUID,
    "type" TEXT NOT NULL,
    "severity" "severity" NOT NULL DEFAULT 'info',
    "ip" INET,
    "user_agent" TEXT,
    "data" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "security_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "response_status" INTEGER,
    "response_body" JSONB,
    "completed_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "domain_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID,
    "type" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(6),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "domain_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID,
    "provider" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "signature_valid" BOOLEAN NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(6),
    "error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_counters" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "value" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_counters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_languages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "language" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_languages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_currencies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_currencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_classes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tax_classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_rates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "tax_class_id" UUID NOT NULL,
    "country" CHAR(2) NOT NULL,
    "region" TEXT,
    "name" TEXT NOT NULL,
    "rate" DECIMAL(7,4) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tax_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_methods" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "is_test_mode" BOOLEAN NOT NULL DEFAULT true,
    "credentials_ref" TEXT,
    "config" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipping_zones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "countries" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shipping_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipping_methods" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "zone_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "carrier" TEXT,
    "price" DECIMAL(14,2) NOT NULL,
    "free_over" DECIMAL(14,2),
    "min_order_amount" DECIMAL(14,2),
    "max_order_amount" DECIMAL(14,2),
    "min_weight_grams" INTEGER,
    "max_weight_grams" INTEGER,
    "min_days" INTEGER,
    "max_days" INTEGER,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shipping_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID,
    "created_by_id" UUID,
    "storage_key" TEXT NOT NULL,
    "kind" "asset_kind" NOT NULL,
    "mime_type" TEXT NOT NULL,
    "byte_size" BIGINT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "checksum_sha256" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "parent_id" UUID,
    "image_id" UUID,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "seo_title" TEXT,
    "seo_description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "tax_class_id" UUID,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "status" "product_status" NOT NULL DEFAULT 'draft',
    "delivery" "product_delivery" NOT NULL DEFAULT 'shipped',
    "is_bundle" BOOLEAN NOT NULL DEFAULT false,
    "vendor" TEXT,
    "seo_title" TEXT,
    "seo_description" TEXT,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_category_links" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_category_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_attributes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_attributes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_attribute_values" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "attribute_id" UUID NOT NULL,
    "value" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_attribute_values_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "sku" TEXT,
    "barcode" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "weight_grams" INTEGER,
    "track_inventory" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "variant_attribute_values" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "attribute_value_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "variant_attribute_values_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_images" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "variant_id" UUID,
    "asset_id" UUID NOT NULL,
    "alt" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_prices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "compare_at_amount" DECIMAL(14,2),
    "cost_amount" DECIMAL(14,2),
    "valid_from" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_relations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "related_product_id" UUID NOT NULL,
    "kind" "product_relation_kind" NOT NULL DEFAULT 'related',
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_relations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "digital_files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "version" TEXT NOT NULL DEFAULT '1',
    "download_limit" INTEGER,
    "expires_days" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "digital_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "line1" TEXT,
    "city" TEXT,
    "region" TEXT,
    "postal_code" TEXT,
    "country" CHAR(2) NOT NULL DEFAULT 'ES',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_warehouses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_warehouses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "on_hand" INTEGER NOT NULL DEFAULT 0,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "low_stock_threshold" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "created_by_id" UUID,
    "quantity" INTEGER NOT NULL,
    "reason" "stock_movement_reason" NOT NULL,
    "reference_type" TEXT,
    "reference_id" UUID,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" CITEXT,
    "phone" TEXT,
    "country" CHAR(2),
    "is_dropshipper" BOOLEAN NOT NULL DEFAULT false,
    "lead_time_days" INTEGER,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_products" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "supplier_sku" TEXT,
    "cost_amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supplier_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "created_by_id" UUID,
    "number" TEXT NOT NULL,
    "status" "purchase_order_status" NOT NULL DEFAULT 'draft',
    "currency" CHAR(3) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "ordered_at" TIMESTAMPTZ(6),
    "expected_at" TIMESTAMPTZ(6),
    "received_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "purchase_order_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "quantity_ordered" INTEGER NOT NULL,
    "quantity_received" INTEGER NOT NULL DEFAULT 0,
    "unit_cost" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "email" CITEXT NOT NULL,
    "first_name" TEXT,
    "last_name" TEXT,
    "phone" TEXT,
    "password_hash" TEXT,
    "locale" TEXT,
    "notes" TEXT,
    "anonymized_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_addresses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "company" TEXT,
    "tax_id" TEXT,
    "line1" TEXT NOT NULL,
    "line2" TEXT,
    "city" TEXT NOT NULL,
    "region" TEXT,
    "postal_code" TEXT NOT NULL,
    "country" CHAR(2) NOT NULL,
    "phone" TEXT,
    "is_default_shipping" BOOLEAN NOT NULL DEFAULT false,
    "is_default_billing" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_segments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "is_dynamic" BOOLEAN NOT NULL DEFAULT false,
    "rules" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_segments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_segment_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "segment_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_segment_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_consents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "purpose" "consent_purpose" NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "source" TEXT NOT NULL,
    "policy_version" TEXT,
    "ip" INET,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "carts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "customer_id" UUID,
    "token_hash" TEXT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "cart_status" NOT NULL DEFAULT 'open',
    "email" CITEXT,
    "last_activity_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "abandoned_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "carts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "cart_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "customer_id" UUID,
    "cart_id" UUID,
    "number" BIGINT NOT NULL,
    "email" CITEXT NOT NULL,
    "status" "order_status" NOT NULL DEFAULT 'pending',
    "payment_status" "order_payment_status" NOT NULL DEFAULT 'unpaid',
    "fulfillment_status" "fulfillment_status" NOT NULL DEFAULT 'unfulfilled',
    "currency" CHAR(3) NOT NULL,
    "prices_include_tax" BOOLEAN NOT NULL DEFAULT true,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "discount_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "shipping_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tax_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    "shipping_method_name" TEXT,
    "customer_note" TEXT,
    "source" TEXT NOT NULL DEFAULT 'web',
    "ip" INET,
    "placed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "cancel_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "variant_id" UUID,
    "product_title" TEXT NOT NULL,
    "variant_title" TEXT,
    "sku" TEXT,
    "delivery" "product_delivery" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(14,2) NOT NULL,
    "unit_cost" DECIMAL(14,2),
    "tax_rate" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_addresses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "kind" "address_kind" NOT NULL,
    "name" TEXT NOT NULL,
    "company" TEXT,
    "tax_id" TEXT,
    "line1" TEXT NOT NULL,
    "line2" TEXT,
    "city" TEXT NOT NULL,
    "region" TEXT,
    "postal_code" TEXT NOT NULL,
    "country" CHAR(2) NOT NULL,
    "phone" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_status_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "note" TEXT,
    "actor_type" "actor_type" NOT NULL DEFAULT 'user',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_reservations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "cart_id" UUID,
    "order_id" UUID,
    "quantity" INTEGER NOT NULL,
    "status" "reservation_status" NOT NULL DEFAULT 'active',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "released_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "payment_method_id" UUID,
    "provider" TEXT NOT NULL,
    "provider_payment_id" TEXT,
    "method_type" TEXT,
    "status" "payment_state" NOT NULL DEFAULT 'pending',
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "card_brand" TEXT,
    "card_last4" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "error_code" TEXT,
    "error_message" TEXT,
    "authorized_at" TIMESTAMPTZ(6),
    "captured_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "returns" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "status" "return_status" NOT NULL DEFAULT 'requested',
    "reason" TEXT,
    "customer_note" TEXT,
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "received_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "return_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "return_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "restock" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "return_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "return_id" UUID,
    "created_by_id" UUID,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "reason" TEXT,
    "status" "refund_status" NOT NULL DEFAULT 'pending',
    "provider_refund_id" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "warehouse_id" UUID,
    "supplier_id" UUID,
    "carrier" TEXT,
    "tracking_number" TEXT,
    "tracking_url" TEXT,
    "status" "shipment_status" NOT NULL DEFAULT 'pending',
    "shipped_at" TIMESTAMPTZ(6),
    "delivered_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipment_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shipment_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "rectifies_id" UUID,
    "kind" "invoice_kind" NOT NULL DEFAULT 'invoice',
    "series" TEXT NOT NULL,
    "number" BIGINT NOT NULL,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "currency" CHAR(3) NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "tax_total" DECIMAL(14,2) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "seller" JSONB NOT NULL,
    "buyer" JSONB NOT NULL,
    "lines" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "download_grants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "digital_file_id" UUID NOT NULL,
    "customer_id" UUID,
    "token_hash" TEXT NOT NULL,
    "downloads_count" INTEGER NOT NULL DEFAULT 0,
    "download_limit" INTEGER,
    "expires_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "download_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_jobs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "asset_id" UUID,
    "created_by_id" UUID,
    "source" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "status" "job_status" NOT NULL DEFAULT 'queued',
    "options" JSONB NOT NULL DEFAULT '{}',
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "processed_rows" INTEGER NOT NULL DEFAULT 0,
    "created_rows" INTEGER NOT NULL DEFAULT 0,
    "updated_rows" INTEGER NOT NULL DEFAULT 0,
    "failed_rows" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_job_errors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "import_job_id" UUID NOT NULL,
    "row_number" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_job_errors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_mappings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "export_jobs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "store_id" UUID,
    "asset_id" UUID,
    "created_by_id" UUID,
    "entity" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'csv',
    "status" "job_status" NOT NULL DEFAULT 'queued',
    "filters" JSONB NOT NULL DEFAULT '{}',
    "error" TEXT,
    "finished_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "export_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_active_organization_id_idx" ON "sessions"("active_organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "user_tokens_user_id_idx" ON "user_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_tokens_token_hash_key" ON "user_tokens"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "mfa_recovery_codes_user_id_code_hash_key" ON "mfa_recovery_codes"("user_id", "code_hash");

-- CreateIndex
CREATE INDEX "invitations_organization_id_email_idx" ON "invitations"("organization_id", "email");

-- CreateIndex
CREATE INDEX "invitations_store_id_idx" ON "invitations"("store_id");

-- CreateIndex
CREATE INDEX "invitations_role_id_idx" ON "invitations"("role_id");

-- CreateIndex
CREATE INDEX "invitations_invited_by_id_idx" ON "invitations"("invited_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_token_hash_key" ON "invitations"("token_hash");

-- CreateIndex
CREATE INDEX "api_keys_organization_id_idx" ON "api_keys"("organization_id");

-- CreateIndex
CREATE INDEX "api_keys_store_id_idx" ON "api_keys"("store_id");

-- CreateIndex
CREATE INDEX "api_keys_created_by_id_idx" ON "api_keys"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "api_keys_key_hash_key" ON "api_keys"("key_hash");

-- CreateIndex
CREATE INDEX "security_events_organization_id_created_at_idx" ON "security_events"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "security_events_type_created_at_idx" ON "security_events"("type", "created_at");

-- CreateIndex
CREATE INDEX "security_events_user_id_idx" ON "security_events"("user_id");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_organization_id_scope_key_key" ON "idempotency_keys"("organization_id", "scope", "key");

-- CreateIndex
CREATE INDEX "domain_events_published_at_occurred_at_idx" ON "domain_events"("published_at", "occurred_at");

-- CreateIndex
CREATE INDEX "domain_events_organization_id_type_occurred_at_idx" ON "domain_events"("organization_id", "type", "occurred_at");

-- CreateIndex
CREATE INDEX "domain_events_store_id_idx" ON "domain_events"("store_id");

-- CreateIndex
CREATE INDEX "webhook_events_organization_id_idx" ON "webhook_events"("organization_id");

-- CreateIndex
CREATE INDEX "webhook_events_store_id_idx" ON "webhook_events"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_provider_external_id_key" ON "webhook_events"("provider", "external_id");

-- CreateIndex
CREATE INDEX "store_counters_organization_id_idx" ON "store_counters"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "store_counters_store_id_key_key" ON "store_counters"("store_id", "key");

-- CreateIndex
CREATE INDEX "store_languages_organization_id_idx" ON "store_languages"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "store_languages_store_id_language_key" ON "store_languages"("store_id", "language");

-- CreateIndex
CREATE INDEX "store_currencies_organization_id_idx" ON "store_currencies"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "store_currencies_store_id_currency_key" ON "store_currencies"("store_id", "currency");

-- CreateIndex
CREATE INDEX "tax_classes_organization_id_idx" ON "tax_classes"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "tax_classes_store_id_key_key" ON "tax_classes"("store_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "tax_classes_id_store_id_key" ON "tax_classes"("id", "store_id");

-- CreateIndex
CREATE INDEX "tax_rates_tax_class_id_country_region_idx" ON "tax_rates"("tax_class_id", "country", "region");

-- CreateIndex
CREATE INDEX "tax_rates_organization_id_idx" ON "tax_rates"("organization_id");

-- CreateIndex
CREATE INDEX "tax_rates_store_id_idx" ON "tax_rates"("store_id");

-- CreateIndex
CREATE INDEX "payment_methods_organization_id_idx" ON "payment_methods"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_methods_store_id_provider_key" ON "payment_methods"("store_id", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "payment_methods_id_store_id_key" ON "payment_methods"("id", "store_id");

-- CreateIndex
CREATE INDEX "shipping_zones_organization_id_idx" ON "shipping_zones"("organization_id");

-- CreateIndex
CREATE INDEX "shipping_zones_store_id_idx" ON "shipping_zones"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "shipping_zones_id_store_id_key" ON "shipping_zones"("id", "store_id");

-- CreateIndex
CREATE INDEX "shipping_methods_organization_id_idx" ON "shipping_methods"("organization_id");

-- CreateIndex
CREATE INDEX "shipping_methods_store_id_idx" ON "shipping_methods"("store_id");

-- CreateIndex
CREATE INDEX "shipping_methods_zone_id_idx" ON "shipping_methods"("zone_id");

-- CreateIndex
CREATE INDEX "assets_organization_id_idx" ON "assets"("organization_id");

-- CreateIndex
CREATE INDEX "assets_store_id_idx" ON "assets"("store_id");

-- CreateIndex
CREATE INDEX "assets_created_by_id_idx" ON "assets"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "assets_storage_key_key" ON "assets"("storage_key");

-- CreateIndex
CREATE UNIQUE INDEX "assets_id_organization_id_key" ON "assets"("id", "organization_id");

-- CreateIndex
CREATE INDEX "product_categories_organization_id_idx" ON "product_categories"("organization_id");

-- CreateIndex
CREATE INDEX "product_categories_parent_id_idx" ON "product_categories"("parent_id");

-- CreateIndex
CREATE INDEX "product_categories_image_id_idx" ON "product_categories"("image_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_categories_store_id_slug_key" ON "product_categories"("store_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "product_categories_id_store_id_key" ON "product_categories"("id", "store_id");

-- CreateIndex
CREATE INDEX "products_store_id_status_idx" ON "products"("store_id", "status");

-- CreateIndex
CREATE INDEX "products_organization_id_idx" ON "products"("organization_id");

-- CreateIndex
CREATE INDEX "products_tax_class_id_idx" ON "products"("tax_class_id");

-- CreateIndex
CREATE UNIQUE INDEX "products_store_id_slug_key" ON "products"("store_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "products_id_store_id_key" ON "products"("id", "store_id");

-- CreateIndex
CREATE INDEX "product_category_links_organization_id_idx" ON "product_category_links"("organization_id");

-- CreateIndex
CREATE INDEX "product_category_links_store_id_idx" ON "product_category_links"("store_id");

-- CreateIndex
CREATE INDEX "product_category_links_category_id_idx" ON "product_category_links"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_category_links_product_id_category_id_key" ON "product_category_links"("product_id", "category_id");

-- CreateIndex
CREATE INDEX "product_attributes_organization_id_idx" ON "product_attributes"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_attributes_store_id_key_key" ON "product_attributes"("store_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "product_attributes_id_store_id_key" ON "product_attributes"("id", "store_id");

-- CreateIndex
CREATE INDEX "product_attribute_values_organization_id_idx" ON "product_attribute_values"("organization_id");

-- CreateIndex
CREATE INDEX "product_attribute_values_store_id_idx" ON "product_attribute_values"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_attribute_values_attribute_id_value_key" ON "product_attribute_values"("attribute_id", "value");

-- CreateIndex
CREATE UNIQUE INDEX "product_attribute_values_id_store_id_key" ON "product_attribute_values"("id", "store_id");

-- CreateIndex
CREATE INDEX "product_variants_organization_id_idx" ON "product_variants"("organization_id");

-- CreateIndex
CREATE INDEX "product_variants_product_id_idx" ON "product_variants"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_store_id_sku_key" ON "product_variants"("store_id", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_id_organization_id_key" ON "product_variants"("id", "organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_id_store_id_key" ON "product_variants"("id", "store_id");

-- CreateIndex
CREATE INDEX "variant_attribute_values_organization_id_idx" ON "variant_attribute_values"("organization_id");

-- CreateIndex
CREATE INDEX "variant_attribute_values_store_id_idx" ON "variant_attribute_values"("store_id");

-- CreateIndex
CREATE INDEX "variant_attribute_values_attribute_value_id_idx" ON "variant_attribute_values"("attribute_value_id");

-- CreateIndex
CREATE UNIQUE INDEX "variant_attribute_values_variant_id_attribute_value_id_key" ON "variant_attribute_values"("variant_id", "attribute_value_id");

-- CreateIndex
CREATE INDEX "product_images_organization_id_idx" ON "product_images"("organization_id");

-- CreateIndex
CREATE INDEX "product_images_store_id_idx" ON "product_images"("store_id");

-- CreateIndex
CREATE INDEX "product_images_product_id_idx" ON "product_images"("product_id");

-- CreateIndex
CREATE INDEX "product_images_variant_id_idx" ON "product_images"("variant_id");

-- CreateIndex
CREATE INDEX "product_images_asset_id_idx" ON "product_images"("asset_id");

-- CreateIndex
CREATE INDEX "product_prices_organization_id_idx" ON "product_prices"("organization_id");

-- CreateIndex
CREATE INDEX "product_prices_store_id_idx" ON "product_prices"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_prices_variant_id_currency_valid_from_key" ON "product_prices"("variant_id", "currency", "valid_from");

-- CreateIndex
CREATE INDEX "product_relations_organization_id_idx" ON "product_relations"("organization_id");

-- CreateIndex
CREATE INDEX "product_relations_store_id_idx" ON "product_relations"("store_id");

-- CreateIndex
CREATE INDEX "product_relations_related_product_id_idx" ON "product_relations"("related_product_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_relations_product_id_related_product_id_kind_key" ON "product_relations"("product_id", "related_product_id", "kind");

-- CreateIndex
CREATE INDEX "digital_files_organization_id_idx" ON "digital_files"("organization_id");

-- CreateIndex
CREATE INDEX "digital_files_store_id_idx" ON "digital_files"("store_id");

-- CreateIndex
CREATE INDEX "digital_files_variant_id_idx" ON "digital_files"("variant_id");

-- CreateIndex
CREATE INDEX "digital_files_asset_id_idx" ON "digital_files"("asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "digital_files_id_store_id_key" ON "digital_files"("id", "store_id");

-- CreateIndex
CREATE UNIQUE INDEX "warehouses_organization_id_code_key" ON "warehouses"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "warehouses_id_organization_id_key" ON "warehouses"("id", "organization_id");

-- CreateIndex
CREATE INDEX "store_warehouses_organization_id_idx" ON "store_warehouses"("organization_id");

-- CreateIndex
CREATE INDEX "store_warehouses_warehouse_id_idx" ON "store_warehouses"("warehouse_id");

-- CreateIndex
CREATE UNIQUE INDEX "store_warehouses_store_id_warehouse_id_key" ON "store_warehouses"("store_id", "warehouse_id");

-- CreateIndex
CREATE INDEX "stock_items_organization_id_idx" ON "stock_items"("organization_id");

-- CreateIndex
CREATE INDEX "stock_items_store_id_idx" ON "stock_items"("store_id");

-- CreateIndex
CREATE INDEX "stock_items_variant_id_idx" ON "stock_items"("variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_items_warehouse_id_variant_id_key" ON "stock_items"("warehouse_id", "variant_id");

-- CreateIndex
CREATE INDEX "stock_movements_variant_id_created_at_idx" ON "stock_movements"("variant_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movements_organization_id_idx" ON "stock_movements"("organization_id");

-- CreateIndex
CREATE INDEX "stock_movements_store_id_idx" ON "stock_movements"("store_id");

-- CreateIndex
CREATE INDEX "stock_movements_warehouse_id_idx" ON "stock_movements"("warehouse_id");

-- CreateIndex
CREATE INDEX "stock_movements_created_by_id_idx" ON "stock_movements"("created_by_id");

-- CreateIndex
CREATE INDEX "suppliers_organization_id_idx" ON "suppliers"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_id_organization_id_key" ON "suppliers"("id", "organization_id");

-- CreateIndex
CREATE INDEX "supplier_products_organization_id_idx" ON "supplier_products"("organization_id");

-- CreateIndex
CREATE INDEX "supplier_products_store_id_idx" ON "supplier_products"("store_id");

-- CreateIndex
CREATE INDEX "supplier_products_variant_id_idx" ON "supplier_products"("variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_products_supplier_id_variant_id_key" ON "supplier_products"("supplier_id", "variant_id");

-- CreateIndex
CREATE INDEX "purchase_orders_supplier_id_idx" ON "purchase_orders"("supplier_id");

-- CreateIndex
CREATE INDEX "purchase_orders_warehouse_id_idx" ON "purchase_orders"("warehouse_id");

-- CreateIndex
CREATE INDEX "purchase_orders_created_by_id_idx" ON "purchase_orders"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_organization_id_number_key" ON "purchase_orders"("organization_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_id_organization_id_key" ON "purchase_orders"("id", "organization_id");

-- CreateIndex
CREATE INDEX "purchase_order_items_organization_id_idx" ON "purchase_order_items"("organization_id");

-- CreateIndex
CREATE INDEX "purchase_order_items_purchase_order_id_idx" ON "purchase_order_items"("purchase_order_id");

-- CreateIndex
CREATE INDEX "purchase_order_items_variant_id_idx" ON "purchase_order_items"("variant_id");

-- CreateIndex
CREATE INDEX "customers_organization_id_idx" ON "customers"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "customers_store_id_email_key" ON "customers"("store_id", "email");

-- CreateIndex
CREATE UNIQUE INDEX "customers_id_store_id_key" ON "customers"("id", "store_id");

-- CreateIndex
CREATE INDEX "customer_addresses_organization_id_idx" ON "customer_addresses"("organization_id");

-- CreateIndex
CREATE INDEX "customer_addresses_store_id_idx" ON "customer_addresses"("store_id");

-- CreateIndex
CREATE INDEX "customer_addresses_customer_id_idx" ON "customer_addresses"("customer_id");

-- CreateIndex
CREATE INDEX "customer_segments_organization_id_idx" ON "customer_segments"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_segments_store_id_name_key" ON "customer_segments"("store_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "customer_segments_id_store_id_key" ON "customer_segments"("id", "store_id");

-- CreateIndex
CREATE INDEX "customer_segment_members_organization_id_idx" ON "customer_segment_members"("organization_id");

-- CreateIndex
CREATE INDEX "customer_segment_members_store_id_idx" ON "customer_segment_members"("store_id");

-- CreateIndex
CREATE INDEX "customer_segment_members_customer_id_idx" ON "customer_segment_members"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_segment_members_segment_id_customer_id_key" ON "customer_segment_members"("segment_id", "customer_id");

-- CreateIndex
CREATE INDEX "customer_consents_customer_id_purpose_created_at_idx" ON "customer_consents"("customer_id", "purpose", "created_at");

-- CreateIndex
CREATE INDEX "customer_consents_organization_id_idx" ON "customer_consents"("organization_id");

-- CreateIndex
CREATE INDEX "customer_consents_store_id_idx" ON "customer_consents"("store_id");

-- CreateIndex
CREATE INDEX "carts_store_id_status_last_activity_at_idx" ON "carts"("store_id", "status", "last_activity_at");

-- CreateIndex
CREATE INDEX "carts_organization_id_idx" ON "carts"("organization_id");

-- CreateIndex
CREATE INDEX "carts_customer_id_idx" ON "carts"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "carts_token_hash_key" ON "carts"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "carts_id_store_id_key" ON "carts"("id", "store_id");

-- CreateIndex
CREATE INDEX "cart_items_organization_id_idx" ON "cart_items"("organization_id");

-- CreateIndex
CREATE INDEX "cart_items_store_id_idx" ON "cart_items"("store_id");

-- CreateIndex
CREATE INDEX "cart_items_variant_id_idx" ON "cart_items"("variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_cart_id_variant_id_key" ON "cart_items"("cart_id", "variant_id");

-- CreateIndex
CREATE INDEX "orders_store_id_placed_at_idx" ON "orders"("store_id", "placed_at");

-- CreateIndex
CREATE INDEX "orders_store_id_status_idx" ON "orders"("store_id", "status");

-- CreateIndex
CREATE INDEX "orders_organization_id_idx" ON "orders"("organization_id");

-- CreateIndex
CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");

-- CreateIndex
CREATE INDEX "orders_cart_id_idx" ON "orders"("cart_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_store_id_number_key" ON "orders"("store_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "orders_id_store_id_key" ON "orders"("id", "store_id");

-- CreateIndex
CREATE INDEX "order_items_organization_id_idx" ON "order_items"("organization_id");

-- CreateIndex
CREATE INDEX "order_items_store_id_idx" ON "order_items"("store_id");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- CreateIndex
CREATE INDEX "order_items_variant_id_idx" ON "order_items"("variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_items_id_store_id_key" ON "order_items"("id", "store_id");

-- CreateIndex
CREATE INDEX "order_addresses_organization_id_idx" ON "order_addresses"("organization_id");

-- CreateIndex
CREATE INDEX "order_addresses_store_id_idx" ON "order_addresses"("store_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_addresses_order_id_kind_key" ON "order_addresses"("order_id", "kind");

-- CreateIndex
CREATE INDEX "order_status_history_organization_id_idx" ON "order_status_history"("organization_id");

-- CreateIndex
CREATE INDEX "order_status_history_store_id_idx" ON "order_status_history"("store_id");

-- CreateIndex
CREATE INDEX "order_status_history_order_id_idx" ON "order_status_history"("order_id");

-- CreateIndex
CREATE INDEX "order_status_history_actor_user_id_idx" ON "order_status_history"("actor_user_id");

-- CreateIndex
CREATE INDEX "stock_reservations_status_expires_at_idx" ON "stock_reservations"("status", "expires_at");

-- CreateIndex
CREATE INDEX "stock_reservations_organization_id_idx" ON "stock_reservations"("organization_id");

-- CreateIndex
CREATE INDEX "stock_reservations_store_id_idx" ON "stock_reservations"("store_id");

-- CreateIndex
CREATE INDEX "stock_reservations_warehouse_id_idx" ON "stock_reservations"("warehouse_id");

-- CreateIndex
CREATE INDEX "stock_reservations_variant_id_idx" ON "stock_reservations"("variant_id");

-- CreateIndex
CREATE INDEX "stock_reservations_cart_id_idx" ON "stock_reservations"("cart_id");

-- CreateIndex
CREATE INDEX "stock_reservations_order_id_idx" ON "stock_reservations"("order_id");

-- CreateIndex
CREATE INDEX "payments_organization_id_idx" ON "payments"("organization_id");

-- CreateIndex
CREATE INDEX "payments_order_id_idx" ON "payments"("order_id");

-- CreateIndex
CREATE INDEX "payments_payment_method_id_idx" ON "payments"("payment_method_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_store_id_idempotency_key_key" ON "payments"("store_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_provider_payment_id_key" ON "payments"("provider", "provider_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_id_store_id_key" ON "payments"("id", "store_id");

-- CreateIndex
CREATE INDEX "returns_organization_id_idx" ON "returns"("organization_id");

-- CreateIndex
CREATE INDEX "returns_store_id_idx" ON "returns"("store_id");

-- CreateIndex
CREATE INDEX "returns_order_id_idx" ON "returns"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "returns_id_store_id_key" ON "returns"("id", "store_id");

-- CreateIndex
CREATE INDEX "return_items_organization_id_idx" ON "return_items"("organization_id");

-- CreateIndex
CREATE INDEX "return_items_store_id_idx" ON "return_items"("store_id");

-- CreateIndex
CREATE INDEX "return_items_return_id_idx" ON "return_items"("return_id");

-- CreateIndex
CREATE INDEX "return_items_order_item_id_idx" ON "return_items"("order_item_id");

-- CreateIndex
CREATE INDEX "refunds_organization_id_idx" ON "refunds"("organization_id");

-- CreateIndex
CREATE INDEX "refunds_payment_id_idx" ON "refunds"("payment_id");

-- CreateIndex
CREATE INDEX "refunds_order_id_idx" ON "refunds"("order_id");

-- CreateIndex
CREATE INDEX "refunds_return_id_idx" ON "refunds"("return_id");

-- CreateIndex
CREATE INDEX "refunds_created_by_id_idx" ON "refunds"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_store_id_idempotency_key_key" ON "refunds"("store_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "shipments_organization_id_idx" ON "shipments"("organization_id");

-- CreateIndex
CREATE INDEX "shipments_store_id_idx" ON "shipments"("store_id");

-- CreateIndex
CREATE INDEX "shipments_order_id_idx" ON "shipments"("order_id");

-- CreateIndex
CREATE INDEX "shipments_warehouse_id_idx" ON "shipments"("warehouse_id");

-- CreateIndex
CREATE INDEX "shipments_supplier_id_idx" ON "shipments"("supplier_id");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_id_store_id_key" ON "shipments"("id", "store_id");

-- CreateIndex
CREATE INDEX "shipment_items_organization_id_idx" ON "shipment_items"("organization_id");

-- CreateIndex
CREATE INDEX "shipment_items_store_id_idx" ON "shipment_items"("store_id");

-- CreateIndex
CREATE INDEX "shipment_items_shipment_id_idx" ON "shipment_items"("shipment_id");

-- CreateIndex
CREATE INDEX "shipment_items_order_item_id_idx" ON "shipment_items"("order_item_id");

-- CreateIndex
CREATE INDEX "invoices_organization_id_idx" ON "invoices"("organization_id");

-- CreateIndex
CREATE INDEX "invoices_order_id_idx" ON "invoices"("order_id");

-- CreateIndex
CREATE INDEX "invoices_rectifies_id_idx" ON "invoices"("rectifies_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_store_id_series_number_key" ON "invoices"("store_id", "series", "number");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_id_store_id_key" ON "invoices"("id", "store_id");

-- CreateIndex
CREATE INDEX "download_grants_organization_id_idx" ON "download_grants"("organization_id");

-- CreateIndex
CREATE INDEX "download_grants_store_id_idx" ON "download_grants"("store_id");

-- CreateIndex
CREATE INDEX "download_grants_order_item_id_idx" ON "download_grants"("order_item_id");

-- CreateIndex
CREATE INDEX "download_grants_digital_file_id_idx" ON "download_grants"("digital_file_id");

-- CreateIndex
CREATE INDEX "download_grants_customer_id_idx" ON "download_grants"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "download_grants_token_hash_key" ON "download_grants"("token_hash");

-- CreateIndex
CREATE INDEX "import_jobs_store_id_created_at_idx" ON "import_jobs"("store_id", "created_at");

-- CreateIndex
CREATE INDEX "import_jobs_organization_id_idx" ON "import_jobs"("organization_id");

-- CreateIndex
CREATE INDEX "import_jobs_asset_id_idx" ON "import_jobs"("asset_id");

-- CreateIndex
CREATE INDEX "import_jobs_created_by_id_idx" ON "import_jobs"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "import_jobs_id_store_id_key" ON "import_jobs"("id", "store_id");

-- CreateIndex
CREATE INDEX "import_job_errors_organization_id_idx" ON "import_job_errors"("organization_id");

-- CreateIndex
CREATE INDEX "import_job_errors_store_id_idx" ON "import_job_errors"("store_id");

-- CreateIndex
CREATE INDEX "import_job_errors_import_job_id_idx" ON "import_job_errors"("import_job_id");

-- CreateIndex
CREATE INDEX "import_mappings_entity_id_idx" ON "import_mappings"("entity_id");

-- CreateIndex
CREATE INDEX "import_mappings_organization_id_idx" ON "import_mappings"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "import_mappings_store_id_source_entity_type_external_id_key" ON "import_mappings"("store_id", "source", "entity_type", "external_id");

-- CreateIndex
CREATE INDEX "export_jobs_organization_id_idx" ON "export_jobs"("organization_id");

-- CreateIndex
CREATE INDEX "export_jobs_store_id_idx" ON "export_jobs"("store_id");

-- CreateIndex
CREATE INDEX "export_jobs_asset_id_idx" ON "export_jobs"("asset_id");

-- CreateIndex
CREATE INDEX "export_jobs_created_by_id_idx" ON "export_jobs"("created_by_id");

-- CreateIndex
CREATE INDEX "role_permissions_permission_id_idx" ON "role_permissions"("permission_id");

-- CreateIndex
CREATE INDEX "memberships_role_id_idx" ON "memberships"("role_id");

-- CreateIndex
CREATE INDEX "memberships_store_id_idx" ON "memberships"("store_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_user_id_idx" ON "audit_logs"("actor_user_id");

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stores" ADD CONSTRAINT "stores_duplicated_from_store_id_organization_id_fkey" FOREIGN KEY ("duplicated_from_store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_active_organization_id_fkey" FOREIGN KEY ("active_organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_tokens" ADD CONSTRAINT "user_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mfa_recovery_codes" ADD CONSTRAINT "mfa_recovery_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_events" ADD CONSTRAINT "security_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_events" ADD CONSTRAINT "security_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "domain_events" ADD CONSTRAINT "domain_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "domain_events" ADD CONSTRAINT "domain_events_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_events" ADD CONSTRAINT "webhook_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_events" ADD CONSTRAINT "webhook_events_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_counters" ADD CONSTRAINT "store_counters_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_counters" ADD CONSTRAINT "store_counters_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_languages" ADD CONSTRAINT "store_languages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_languages" ADD CONSTRAINT "store_languages_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_currencies" ADD CONSTRAINT "store_currencies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_currencies" ADD CONSTRAINT "store_currencies_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_classes" ADD CONSTRAINT "tax_classes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_classes" ADD CONSTRAINT "tax_classes_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_tax_class_id_store_id_fkey" FOREIGN KEY ("tax_class_id", "store_id") REFERENCES "tax_classes"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipping_zones" ADD CONSTRAINT "shipping_zones_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipping_zones" ADD CONSTRAINT "shipping_zones_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipping_methods" ADD CONSTRAINT "shipping_methods_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipping_methods" ADD CONSTRAINT "shipping_methods_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipping_methods" ADD CONSTRAINT "shipping_methods_zone_id_store_id_fkey" FOREIGN KEY ("zone_id", "store_id") REFERENCES "shipping_zones"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_parent_id_store_id_fkey" FOREIGN KEY ("parent_id", "store_id") REFERENCES "product_categories"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_image_id_organization_id_fkey" FOREIGN KEY ("image_id", "organization_id") REFERENCES "assets"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_tax_class_id_store_id_fkey" FOREIGN KEY ("tax_class_id", "store_id") REFERENCES "tax_classes"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_category_links" ADD CONSTRAINT "product_category_links_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_category_links" ADD CONSTRAINT "product_category_links_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_category_links" ADD CONSTRAINT "product_category_links_product_id_store_id_fkey" FOREIGN KEY ("product_id", "store_id") REFERENCES "products"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_category_links" ADD CONSTRAINT "product_category_links_category_id_store_id_fkey" FOREIGN KEY ("category_id", "store_id") REFERENCES "product_categories"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_attributes" ADD CONSTRAINT "product_attributes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_attributes" ADD CONSTRAINT "product_attributes_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_attribute_values" ADD CONSTRAINT "product_attribute_values_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_attribute_values" ADD CONSTRAINT "product_attribute_values_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_attribute_values" ADD CONSTRAINT "product_attribute_values_attribute_id_store_id_fkey" FOREIGN KEY ("attribute_id", "store_id") REFERENCES "product_attributes"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_store_id_fkey" FOREIGN KEY ("product_id", "store_id") REFERENCES "products"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "variant_attribute_values" ADD CONSTRAINT "variant_attribute_values_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "variant_attribute_values" ADD CONSTRAINT "variant_attribute_values_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "variant_attribute_values" ADD CONSTRAINT "variant_attribute_values_variant_id_store_id_fkey" FOREIGN KEY ("variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "variant_attribute_values" ADD CONSTRAINT "variant_attribute_values_attribute_value_id_store_id_fkey" FOREIGN KEY ("attribute_value_id", "store_id") REFERENCES "product_attribute_values"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_store_id_fkey" FOREIGN KEY ("product_id", "store_id") REFERENCES "products"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_variant_id_store_id_fkey" FOREIGN KEY ("variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_asset_id_organization_id_fkey" FOREIGN KEY ("asset_id", "organization_id") REFERENCES "assets"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_prices" ADD CONSTRAINT "product_prices_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_prices" ADD CONSTRAINT "product_prices_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_prices" ADD CONSTRAINT "product_prices_variant_id_store_id_fkey" FOREIGN KEY ("variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_relations" ADD CONSTRAINT "product_relations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_relations" ADD CONSTRAINT "product_relations_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_relations" ADD CONSTRAINT "product_relations_product_id_store_id_fkey" FOREIGN KEY ("product_id", "store_id") REFERENCES "products"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_relations" ADD CONSTRAINT "product_relations_related_product_id_store_id_fkey" FOREIGN KEY ("related_product_id", "store_id") REFERENCES "products"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "digital_files" ADD CONSTRAINT "digital_files_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "digital_files" ADD CONSTRAINT "digital_files_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "digital_files" ADD CONSTRAINT "digital_files_variant_id_store_id_fkey" FOREIGN KEY ("variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "digital_files" ADD CONSTRAINT "digital_files_asset_id_organization_id_fkey" FOREIGN KEY ("asset_id", "organization_id") REFERENCES "assets"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_warehouses" ADD CONSTRAINT "store_warehouses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_warehouses" ADD CONSTRAINT "store_warehouses_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_warehouses" ADD CONSTRAINT "store_warehouses_warehouse_id_organization_id_fkey" FOREIGN KEY ("warehouse_id", "organization_id") REFERENCES "warehouses"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_warehouse_id_organization_id_fkey" FOREIGN KEY ("warehouse_id", "organization_id") REFERENCES "warehouses"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_items" ADD CONSTRAINT "stock_items_variant_id_store_id_fkey" FOREIGN KEY ("variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_warehouse_id_organization_id_fkey" FOREIGN KEY ("warehouse_id", "organization_id") REFERENCES "warehouses"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_variant_id_store_id_fkey" FOREIGN KEY ("variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_supplier_id_organization_id_fkey" FOREIGN KEY ("supplier_id", "organization_id") REFERENCES "suppliers"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_variant_id_store_id_fkey" FOREIGN KEY ("variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_supplier_id_organization_id_fkey" FOREIGN KEY ("supplier_id", "organization_id") REFERENCES "suppliers"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_warehouse_id_organization_id_fkey" FOREIGN KEY ("warehouse_id", "organization_id") REFERENCES "warehouses"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_purchase_order_id_organization_id_fkey" FOREIGN KEY ("purchase_order_id", "organization_id") REFERENCES "purchase_orders"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_variant_id_organization_id_fkey" FOREIGN KEY ("variant_id", "organization_id") REFERENCES "product_variants"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_addresses" ADD CONSTRAINT "customer_addresses_customer_id_store_id_fkey" FOREIGN KEY ("customer_id", "store_id") REFERENCES "customers"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_segments" ADD CONSTRAINT "customer_segments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_segments" ADD CONSTRAINT "customer_segments_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_segment_members" ADD CONSTRAINT "customer_segment_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_segment_members" ADD CONSTRAINT "customer_segment_members_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_segment_members" ADD CONSTRAINT "customer_segment_members_segment_id_store_id_fkey" FOREIGN KEY ("segment_id", "store_id") REFERENCES "customer_segments"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_segment_members" ADD CONSTRAINT "customer_segment_members_customer_id_store_id_fkey" FOREIGN KEY ("customer_id", "store_id") REFERENCES "customers"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_consents" ADD CONSTRAINT "customer_consents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_consents" ADD CONSTRAINT "customer_consents_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_consents" ADD CONSTRAINT "customer_consents_customer_id_store_id_fkey" FOREIGN KEY ("customer_id", "store_id") REFERENCES "customers"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_customer_id_store_id_fkey" FOREIGN KEY ("customer_id", "store_id") REFERENCES "customers"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_store_id_fkey" FOREIGN KEY ("cart_id", "store_id") REFERENCES "carts"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_variant_id_store_id_fkey" FOREIGN KEY ("variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_store_id_fkey" FOREIGN KEY ("customer_id", "store_id") REFERENCES "customers"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_cart_id_store_id_fkey" FOREIGN KEY ("cart_id", "store_id") REFERENCES "carts"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_store_id_fkey" FOREIGN KEY ("variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_addresses" ADD CONSTRAINT "order_addresses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_addresses" ADD CONSTRAINT "order_addresses_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_addresses" ADD CONSTRAINT "order_addresses_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_warehouse_id_organization_id_fkey" FOREIGN KEY ("warehouse_id", "organization_id") REFERENCES "warehouses"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_variant_id_store_id_fkey" FOREIGN KEY ("variant_id", "store_id") REFERENCES "product_variants"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_cart_id_store_id_fkey" FOREIGN KEY ("cart_id", "store_id") REFERENCES "carts"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_payment_method_id_store_id_fkey" FOREIGN KEY ("payment_method_id", "store_id") REFERENCES "payment_methods"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_items" ADD CONSTRAINT "return_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_items" ADD CONSTRAINT "return_items_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_items" ADD CONSTRAINT "return_items_return_id_store_id_fkey" FOREIGN KEY ("return_id", "store_id") REFERENCES "returns"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_items" ADD CONSTRAINT "return_items_order_item_id_store_id_fkey" FOREIGN KEY ("order_item_id", "store_id") REFERENCES "order_items"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_store_id_fkey" FOREIGN KEY ("payment_id", "store_id") REFERENCES "payments"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_return_id_store_id_fkey" FOREIGN KEY ("return_id", "store_id") REFERENCES "returns"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_warehouse_id_organization_id_fkey" FOREIGN KEY ("warehouse_id", "organization_id") REFERENCES "warehouses"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_supplier_id_organization_id_fkey" FOREIGN KEY ("supplier_id", "organization_id") REFERENCES "suppliers"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_shipment_id_store_id_fkey" FOREIGN KEY ("shipment_id", "store_id") REFERENCES "shipments"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_items" ADD CONSTRAINT "shipment_items_order_item_id_store_id_fkey" FOREIGN KEY ("order_item_id", "store_id") REFERENCES "order_items"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_order_id_store_id_fkey" FOREIGN KEY ("order_id", "store_id") REFERENCES "orders"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_rectifies_id_store_id_fkey" FOREIGN KEY ("rectifies_id", "store_id") REFERENCES "invoices"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "download_grants" ADD CONSTRAINT "download_grants_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "download_grants" ADD CONSTRAINT "download_grants_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "download_grants" ADD CONSTRAINT "download_grants_order_item_id_store_id_fkey" FOREIGN KEY ("order_item_id", "store_id") REFERENCES "order_items"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "download_grants" ADD CONSTRAINT "download_grants_digital_file_id_store_id_fkey" FOREIGN KEY ("digital_file_id", "store_id") REFERENCES "digital_files"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "download_grants" ADD CONSTRAINT "download_grants_customer_id_store_id_fkey" FOREIGN KEY ("customer_id", "store_id") REFERENCES "customers"("id", "store_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_asset_id_organization_id_fkey" FOREIGN KEY ("asset_id", "organization_id") REFERENCES "assets"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_job_errors" ADD CONSTRAINT "import_job_errors_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_job_errors" ADD CONSTRAINT "import_job_errors_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_job_errors" ADD CONSTRAINT "import_job_errors_import_job_id_store_id_fkey" FOREIGN KEY ("import_job_id", "store_id") REFERENCES "import_jobs"("id", "store_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_mappings" ADD CONSTRAINT "import_mappings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_mappings" ADD CONSTRAINT "import_mappings_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_store_id_organization_id_fkey" FOREIGN KEY ("store_id", "organization_id") REFERENCES "stores"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_asset_id_organization_id_fkey" FOREIGN KEY ("asset_id", "organization_id") REFERENCES "assets"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ═════════════════════════ Segunda parte: reglas ═════════════════════════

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
