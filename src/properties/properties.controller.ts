import { Controller, Get, Param, Query } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { PropertiesPageDto, PropertyDto } from './dto/property.dto.js';
import { SearchPropertiesDto } from './dto/search-properties.dto.js';
import type { PropertiesPage, Property } from './properties.schema.js';
import { PropertiesService } from './properties.service.js';

@Controller('properties')
export class PropertiesController {
  constructor(private readonly properties: PropertiesService) {}

  @Get()
  @ZodSerializerDto(PropertiesPageDto)
  buscar(@Query() filtros: SearchPropertiesDto): Promise<PropertiesPage> {
    return this.properties.buscar(filtros);
  }

  @Get(':id')
  @ZodSerializerDto(PropertyDto)
  obtener(@Param('id') id: string): Promise<Property> {
    return this.properties.obtener(id);
  }
}
