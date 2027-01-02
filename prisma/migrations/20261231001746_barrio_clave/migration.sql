-- La columna se completa para las filas existentes antes de hacerla obligatoria.
ALTER TABLE "Property" ADD COLUMN "barrioClave" TEXT;

UPDATE "Property"
SET "barrioClave" = trim(regexp_replace(
  translate(lower("barrio"), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', ' ', 'g'
));

ALTER TABLE "Property" ALTER COLUMN "barrioClave" SET NOT NULL;

-- DropIndex
DROP INDEX "Property_barrio_moneda_precio_idx";

-- CreateIndex
CREATE INDEX "Property_barrioClave_moneda_precio_idx" ON "Property"("barrioClave", "moneda", "precio");
