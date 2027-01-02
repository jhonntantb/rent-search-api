import { Controller, Get } from '@nestjs/common';
import { ZodSerializerDto } from 'nestjs-zod';
import { BarrioDto } from './dto/barrio.dto.js';
import type { Barrio } from './properties.schema.js';
import { PropertiesService } from './properties.service.js';

@Controller('barrios')
export class BarriosController {
  constructor(private readonly properties: PropertiesService) {}

  @Get()
  @ZodSerializerDto([BarrioDto])
  listar(): Promise<Barrio[]> {
    return this.properties.listarBarrios();
  }
}
