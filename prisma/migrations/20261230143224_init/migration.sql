-- CreateEnum
CREATE TYPE "Moneda" AS ENUM ('ARS', 'USD');

-- CreateTable
CREATE TABLE "Property" (
    "id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "precio" INTEGER NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "expensas" INTEGER,
    "ambientes" INTEGER,
    "m2" INTEGER,
    "direccion" TEXT NOT NULL,
    "barrio" TEXT NOT NULL,
    "ciudad" TEXT NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "fotos" TEXT[],
    "fingerprint" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Property_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Listing" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "fuente" TEXT NOT NULL,
    "idEnFuente" TEXT NOT NULL,
    "urlOriginal" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "precio" INTEGER NOT NULL,
    "moneda" "Moneda" NOT NULL,
    "expensas" INTEGER,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "vistoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Listing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Property_barrio_moneda_precio_idx" ON "Property"("barrio", "moneda", "precio");

-- CreateIndex
CREATE INDEX "Property_fingerprint_idx" ON "Property"("fingerprint");

-- CreateIndex
CREATE INDEX "Listing_propertyId_idx" ON "Listing"("propertyId");

-- CreateIndex
CREATE UNIQUE INDEX "Listing_fuente_idEnFuente_key" ON "Listing"("fuente", "idEnFuente");

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;
