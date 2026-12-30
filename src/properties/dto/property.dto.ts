import { createZodDto } from 'nestjs-zod';
import { propertiesPageSchema, propertySchema } from '../properties.schema.js';

// codec: true hace que la respuesta se codifique (Date -> texto ISO).
export class PropertyDto extends createZodDto(propertySchema, {
  codec: true,
}) {}

export class PropertiesPageDto extends createZodDto(propertiesPageSchema, {
  codec: true,
}) {}
