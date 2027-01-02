import { Injectable, NotFoundException } from '@nestjs/common';
import { toTextKey } from '../common/text.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  Barrio,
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
      barrioClave: barrio && toTextKey(barrio),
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

  // Los barrios que tienen deptos activos, en orden alfabético.
  async listarBarrios(): Promise<Barrio[]> {
    const grupos = await this.prisma.property.groupBy({
      by: ['barrioClave', 'barrio'],
      where: { activo: true },
      _count: true,
      orderBy: [{ _count: { id: 'desc' } }, { barrio: 'asc' }],
    });

    // "Núñez" y "NUÑEZ" son el mismo barrio: queda la escritura más usada.
    const barrios = new Map<string, Barrio>();
    for (const { barrioClave, barrio, _count } of grupos) {
      const existente = barrios.get(barrioClave);
      if (existente) existente.cantidad += _count;
      else barrios.set(barrioClave, { nombre: barrio, cantidad: _count });
    }
    return [...barrios.values()].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es'),
    );
  }
}
