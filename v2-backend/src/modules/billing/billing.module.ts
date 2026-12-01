import { Module, forwardRef } from '@nestjs/common';
import { BillingController } from '../../controllers/billing.controller';
import { PaymentsController } from '../../controllers/payments.controller';
import { BillingService } from '../../services/billing.service';
import { BillingCatalogService } from '../../services/billing-catalog.service';
import { BillingEntitlementService } from '../../services/billing-entitlement.service';
import { BillingWebhookService } from '../../services/billing-webhook.service';
import { SubscriptionGuard } from '../../guards/subscription.guard';
import { AdminModule } from '../admin/admin.module';

@Module({
  imports: [forwardRef(() => AdminModule)],
  controllers: [
    BillingController,
    PaymentsController,
  ],
  providers: [
    BillingCatalogService,
    BillingEntitlementService,
    BillingWebhookService,
    BillingService,
    SubscriptionGuard,
  ],
  exports: [
    BillingService,
    BillingCatalogService,
    SubscriptionGuard,
  ],
})
export class BillingModule {}
