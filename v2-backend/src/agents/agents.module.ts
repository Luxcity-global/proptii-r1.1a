import { Module } from '@nestjs/common';
import { AgentsController } from './agents.controller';
import { AgentsLandlordsService } from './agents-landlords.service';
import { AgentInvitationsService } from './agent-invitations.service';
import { AgentsPropertiesService } from './agents-properties.service';
import { SharedModule } from '../modules/shared/shared.module';
import { PropertiesModule } from '../modules/properties/properties.module';
import { GovDataModule } from '../gov-data/gov-data.module';
import { AuthModule } from '../modules/auth/auth.module';
import { CommunicationModule } from '../modules/communication/communication.module';

/**
 * Agents domain — agency-side landlord import and property management.
 *
 * Feature folder layout (mirrors src/leads and src/search):
 *   agents.controller.ts         HTTP surface only — guards, routes, DTO binding
 *   agents-landlords.service.ts  managed landlord records (users docs)
 *   agent-invitations.service.ts invitation issue / validate / claim lifecycle
 *   agents-properties.service.ts property writes + portfolio reads for clients
 *   dto/                         request DTOs for this domain
 *
 * Property writes delegate to the shared NativePropertiesService (exported by
 * PropertiesModule) and EmailService (from @Global SharedModule) so imported
 * listings pass the same C1/C2 publish gates, UPRN resolution, claim holds
 * and portfolio aggregation as direct landlord writes.
 */
@Module({
  imports: [SharedModule, PropertiesModule, GovDataModule, AuthModule, CommunicationModule],
  controllers: [AgentsController],
  providers: [
    AgentsLandlordsService,
    AgentInvitationsService,
    AgentsPropertiesService,
  ],
  exports: [
    AgentsLandlordsService,
    AgentsPropertiesService,
  ],
})
export class AgentsModule {}
