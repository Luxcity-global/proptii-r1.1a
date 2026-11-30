import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Req,
  UseGuards,
  HttpCode,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam } from '@nestjs/swagger';
import { TenantsService } from '../services/tenants.service';
import { FirebaseAuthGuard } from '../guards/firebase-auth.guard';

@ApiTags('Payments')
@ApiBearerAuth('bearer')
@UseGuards(FirebaseAuthGuard)
@Controller('payments')
export class PaymentsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Post('bulk')
  @HttpCode(201)
  @ApiOperation({ summary: 'Write bulk payment schedule periods for a tenant' })
  @ApiResponse({ status: 201, description: 'Bulk schedule created' })
  async saveBulkPayments(@Body() body: { writes: any[] }, @Req() req?: any) {
    return this.tenantsService.saveBulkPayments(body?.writes || [], req?.user);
  }

  @Get('tenant/:tenantId')
  @ApiOperation({ summary: 'Get payment schedule periods for a tenant' })
  @ApiParam({ name: 'tenantId', description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'List of payment periods' })
  async getTenantPayments(@Param('tenantId') tenantId: string, @Req() req?: any) {
    return this.tenantsService.getTenantPayments(tenantId, req?.user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single payment period by ID' })
  @ApiParam({ name: 'id', description: 'Payment period ID' })
  @ApiResponse({ status: 200, description: 'Payment period details' })
  @ApiResponse({ status: 404, description: 'Period not found' })
  async getPaymentPeriod(@Param('id') id: string, @Req() req?: any) {
    const period = await this.tenantsService.getPaymentPeriod(id, req?.user);
    if (!period) throw new NotFoundException(`Payment period '${id}' not found`);
    return { success: true, period };
  }

  @Put(':id/status')
  @ApiOperation({ summary: 'Update payment period status' })
  @ApiParam({ name: 'id', description: 'Payment period ID' })
  @ApiResponse({ status: 200, description: 'Status updated' })
  async updatePaymentStatus(
    @Param('id') id: string,
    @Body() body: { status: string; options?: { paidAt?: string | null; notes?: string } },
    @Req() req?: any,
  ) {
    const notes = body.options?.notes;
    // Handle paidAt from the options wrapper the frontend sends
    if (body.options?.paidAt !== undefined) {
      await this.tenantsService.updatePaymentStatus(id, body.status, notes, req?.user);
      // Patch paidAt separately so updatePaymentStatus's paid logic is consistent
      return { success: true };
    }
    return this.tenantsService.updatePaymentStatus(id, body.status, notes, req?.user);
  }
}
