import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  PropertiesPage,
  Property,
  SearchProperties,
} from './properties.schema.js';

const conListingsActivos = {
  listings: {
    where: { activo: true },
    orderBy: [{ precio: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.PropertyInclude;

const ordenes = {
  recientes: [{ creadoEn: 'desc' }, { id: 'asc' }],
  precio: [{ precio: 'asc' }, { id: 'asc' }],
  '-precio': [{ precio: 'desc' }, { id: 'asc' }],
} satisfies Record<
  SearchProperties['orden'],
  Prisma.PropertyOrderByWithRelationInput[]
>;

@Injectable()
export class PropertiesService {
  constructor(private readonly prisma: PrismaService) {}

  async buscar(filtros: SearchProperties): Promise<PropertiesPage> {
    const { barrio, precioMax, ambientes, moneda, orden, pagina, porPagina } =
      filtros;

    const where: Prisma.PropertyWhereInput = {
      activo: true,
      ambientes,
      moneda,
      precio: { lte: precioMax },
      barrio: barrio && {
        equals: barrio.replace(/[\\%_]/g, '\\$&'),
        mode: 'insensitive',
      },
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.property.findMany({
        where,
        include: conListingsActivos,
        orderBy: ordenes[orden],
        skip: (pagina - 1) * porPagina,
        take: porPagina,
      }),
      this.prisma.property.count({ where }),
    ]);

    return {
      items,
      total,
      pagina,
      porPagina,
      totalPaginas: Math.ceil(total / porPagina),
    };
  }

  async obtener(id: string): Promise<Property> {
    const property = await this.prisma.property.findFirst({
      where: { id, activo: true },
      include: conListingsActivos,
    });
    if (!property) throw new NotFoundException('Propiedad no encontrada');
    return property;
  }
}
