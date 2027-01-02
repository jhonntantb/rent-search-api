import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { BarriosController } from './barrios.controller.js';
import { PropertiesController } from './properties.controller.js';
import { PropertiesService } from './properties.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [PropertiesController, BarriosController],
  providers: [PropertiesService],
})
export class PropertiesModule {}
