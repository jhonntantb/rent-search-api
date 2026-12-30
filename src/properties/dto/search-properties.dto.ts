import { createZodDto } from 'nestjs-zod';
import { searchPropertiesSchema } from '../properties.schema.js';

export class SearchPropertiesDto extends createZodDto(searchPropertiesSchema) {}
