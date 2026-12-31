import type { PrismaClient } from '../src/generated/prisma/client.js';
import { LISTING_MOCK, SOURCE_MOCK } from '../src/sources/mock.adapter.js';


export async function seedMock(prisma: PrismaClient): Promise<number> {
  for (const { idEnFuente, urlOriginal, ...property } of LISTING_MOCK) {
    const { titulo, precio, moneda, expensas } = property;
    const listing = { urlOriginal, titulo, precio, moneda, expensas };
    const clave = { fuente: SOURCE_MOCK, idEnFuente };

    const existente = await prisma.listing.findUnique({
      where: { fuente_idEnFuente: clave },
    });

    if (existente) {
      await prisma.property.update({
        where: { id: existente.propertyId },
        data: {
          ...property,
          listings: { update: { where: { id: existente.id }, data: listing } },
        },
      });
    } else {
      await prisma.property.create({
        data: { ...property, listings: { create: { ...clave, ...listing } } },
      });
    }
  }
  return LISTING_MOCK.length;
}
