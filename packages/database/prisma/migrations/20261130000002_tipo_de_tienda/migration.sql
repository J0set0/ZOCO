-- ZOCO · Migración 2: tipo de producto de cada tienda (físicos, dropshipping, digitales o los dos).

-- CreateEnum
CREATE TYPE "store_kind" AS ENUM ('physical', 'dropshipping', 'digital', 'mixed');

-- AlterTable
ALTER TABLE "stores" ADD COLUMN     "kind" "store_kind" NOT NULL DEFAULT 'physical';

