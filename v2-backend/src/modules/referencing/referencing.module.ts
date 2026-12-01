import { Module } from '@nestjs/common';
import { ReferencingController } from '../../controllers/referencing.controller';
import { RefereeGuarantorController } from '../../controllers/referee-guarantor.controller';
import { TenantInvitationsController } from '../../controllers/tenant-invitations.controller';
import { ReferencingService } from '../../services/referencing.service';
import { ReferencingFilesService } from '../../services/referencing-files.service';
import { ReferencingShareService } from '../../services/referencing-share.service';
import { ReferencingExtractionService } from '../../services/referencing-extraction.service';
import { RefereeGuarantorService } from '../../services/referee-guarantor.service';
import { BillingModule } from '../billing/billing.module';

@Module({
  imports: [BillingModule],
  controllers: [
    ReferencingController,
    RefereeGuarantorController,
    TenantInvitationsController,
  ],
  providers: [
    ReferencingFilesService,
    ReferencingShareService,
    ReferencingExtractionService,
    ReferencingService,
    RefereeGuarantorService,
  ],
  exports: [
    ReferencingService,
    ReferencingFilesService,
    ReferencingShareService,
    ReferencingExtractionService,
    RefereeGuarantorService,
  ],
})
export class ReferencingModule {}
