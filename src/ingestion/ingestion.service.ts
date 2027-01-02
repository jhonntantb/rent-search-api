import { Inject, Injectable, Logger } from '@nestjs/common';
import type {
  Listing,
  Prisma,
  PrismaClient,
  Property,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type Source, SOURCES } from '../sources/source.interface.js';
import { findDuplicate } from './deduplicator.js';
import {
  type NormalizedListing,
  InvalidListingError,
  normalizeListing,
} from './normalizer.js';

// Corridas exitosas seguidas sin ver un aviso antes de darlo de baja.
const MAX_ABSENCES = 3;

type Outcome = 'created' | 'merged' | 'updated';

export interface SourceSummary extends Record<Outcome, number> {
  fuente: string;
  received: number;
  deactivated: number; // avisos dados de baja por no aparecer más
  discarded: number; // avisos que no se pudieron interpretar
  errors: number; // avisos válidos que no se pudieron guardar
  failure: string | null; // la fuente entera no respondió
}

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaClient,
    @Inject(SOURCES) private readonly sources: Source[],
  ) {}

  // Una fuente a la vez: así la segunda ya encuentra los deptos de la primera.
  async run(): Promise<SourceSummary[]> {
    const summaries: SourceSummary[] = [];
    for (const source of this.sources) {
      const summary = await this.processSource(source);
      this.logger.log(JSON.stringify(summary));
      summaries.push(summary);
    }
    return summaries;
  }

  private async processSource(source: Source): Promise<SourceSummary> {
    const summary: SourceSummary = {
      fuente: source.name,
      received: 0,
      created: 0,
      merged: 0,
      updated: 0,
      deactivated: 0,
      discarded: 0,
      errors: 0,
      failure: null,
    };

    try {
      const rawListings = await source.search();
      summary.received = rawListings.length;

      for (const raw of rawListings) {
        const id = `${source.name}/${raw.idEnFuente}`;
        try {
          summary[await this.save(source.name, normalizeListing(raw))]++;
        } catch (error) {
          if (error instanceof InvalidListingError) {
            summary.discarded++;
            this.logger.warn(`${id} descartado: ${error.message}`);
          } else {
            summary.errors++;
            this.logger.error(`${id} no se pudo guardar`, error);
          }
        }
      }

      // Una respuesta vacía suele ser una falla de la fuente, no que se
      // hayan alquilado todos los deptos: no cuenta como ausencia.
      if (rawListings.length > 0) {
        const seen = new Set(rawListings.map((raw) => raw.idEnFuente));
        summary.deactivated = await this.markAbsences(source.name, seen);
      } else {
        this.logger.warn(`${source.name} no devolvió avisos`);
      }
    } catch (error) {
      summary.failure = error instanceof Error ? error.message : String(error);
      this.logger.error(`Falló la fuente ${source.name}`, error);
    }
    return summary;
  }

  private save(
    fuente: string,
    normalized: NormalizedListing,
  ): Promise<Outcome> {
    return this.prisma.$transaction(async (tx) => {
      const { idEnFuente, urlOriginal, ...propertyData } = normalized;
      const { titulo, precio, moneda, expensas } = propertyData;
      const sourceKey = { fuente, idEnFuente };
      const listing = {
        urlOriginal,
        titulo,
        precio,
        moneda,
        expensas,
        activo: true,
        ausencias: 0,
        vistoEn: new Date(),
      };

      const existing = await tx.listing.findUnique({
        where: { fuente_idEnFuente: sourceKey },
      });
      if (existing) {
        await tx.listing.update({ where: { id: existing.id }, data: listing });
        await this.refreshProperty(tx, existing.propertyId, normalized);
        return 'updated';
      }

      const duplicate = await this.lookupDuplicate(tx, fuente, normalized);
      if (duplicate) {
        await tx.listing.create({
          data: { ...sourceKey, ...listing, propertyId: duplicate.id },
        });
        await this.refreshProperty(tx, duplicate.id, normalized);
        return 'merged';
      }

      await tx.property.create({
        data: {
          ...propertyData,
          listings: { create: { ...sourceKey, ...listing } },
        },
      });
      return 'created';
    });
  }

  // Devuelve cuántos avisos se dieron de baja.
  private markAbsences(fuente: string, seen: Set<string>): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const active = await tx.listing.findMany({
        where: { fuente, activo: true },
        select: {
          id: true,
          idEnFuente: true,
          propertyId: true,
          ausencias: true,
        },
      });

      // Un aviso visto que no se pudo guardar tampoco está ausente.
      const returned = active.filter(
        (l) => seen.has(l.idEnFuente) && l.ausencias > 0,
      );
      const absent = active.filter((l) => !seen.has(l.idEnFuente));
      const expired = absent.filter((l) => l.ausencias + 1 >= MAX_ABSENCES);
      const ids = (listings: { id: string }[]) => ({
        id: { in: listings.map((l) => l.id) },
      });

      await tx.listing.updateMany({
        where: ids(returned),
        data: { ausencias: 0 },
      });
      await tx.listing.updateMany({
        where: ids(absent),
        data: { ausencias: { increment: 1 } },
      });
      await tx.listing.updateMany({
        where: ids(expired),
        data: { activo: false },
      });
      for (const propertyId of new Set(expired.map((l) => l.propertyId))) {
        await this.refreshAfterRemoval(tx, propertyId);
      }
      return expired.length;
    });
  }

  // El depto sigue visible mientras le quede algún aviso activo, con el
  // precio del más barato de los que quedan.
  private async refreshAfterRemoval(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<void> {
    const property = await tx.property.findUniqueOrThrow({
      where: { id },
      include: {
        listings: {
          where: { activo: true },
          orderBy: [{ precio: 'asc' }, { id: 'asc' }],
        },
      },
    });
    if (property.listings.length === 0) {
      await tx.property.update({ where: { id }, data: { activo: false } });
      return;
    }
    const { precio, moneda, expensas } = cheapest(
      property.listings,
      property.moneda,
    );
    await tx.property.update({
      where: { id },
      data: { precio, moneda, expensas },
    });
  }

  private async lookupDuplicate(
    tx: Prisma.TransactionClient,
    fuente: string,
    normalized: NormalizedListing,
  ): Promise<Property | null> {
    if (!normalized.fingerprint) return null;
    const candidates = await tx.property.findMany({
      where: {
        fingerprint: normalized.fingerprint,
        // Dos avisos vigentes de una misma fuente son dos deptos distintos,
        // por ejemplo unidades iguales del mismo edificio.
        listings: { none: { fuente, activo: true } },
      },
      orderBy: { id: 'asc' },
    });
    return findDuplicate(normalized, candidates);
  }

  private async refreshProperty(
    tx: Prisma.TransactionClient,
    id: string,
    normalized: NormalizedListing,
  ): Promise<void> {
    const { listings, ...current } = await tx.property.findUniqueOrThrow({
      where: { id },
      include: { listings: { orderBy: [{ precio: 'asc' }, { id: 'asc' }] } },
    });

    const { idEnFuente: _id, urlOriginal: _url, ...propertyData } = normalized;
    // Con una sola publicación, el depto la copia. Con varias conserva sus
    // datos y solo completa los que faltan, para no cambiar en cada corrida.
    const description =
      listings.length === 1
        ? propertyData
        : {
            fotos: current.fotos.length ? current.fotos : normalized.fotos,
            lat: current.lat ?? normalized.lat,
            lng: current.lng ?? normalized.lng,
          };

    const { precio, moneda, expensas } = cheapest(listings, current.moneda);
    const next = { ...description, precio, moneda, expensas, activo: true };

    // Si nada cambió no se escribe, para que actualizadoEn sea confiable.
    const hasChanges = Object.entries(next).some(
      ([field, value]) =>
        JSON.stringify(value) !==
        JSON.stringify(current[field as keyof typeof current]),
    );
    if (hasChanges) await tx.property.update({ where: { id }, data: next });
  }
}

// ARS y USD no se comparan: se respeta la moneda del depto mientras alguna
// publicación activa la use. Los listings vienen ordenados por precio.
function cheapest(listings: Listing[], moneda: string): Listing {
  const active = listings.filter((l) => l.activo);
  return active.find((l) => l.moneda === moneda) ?? active[0];
}
