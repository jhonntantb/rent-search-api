import { createZodDto } from 'nestjs-zod';
import { barrioSchema } from '../properties.schema.js';

export class BarrioDto extends createZodDto(barrioSchema) {}
