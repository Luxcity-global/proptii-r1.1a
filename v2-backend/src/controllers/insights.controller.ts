import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { InsightsService } from '../services/insights.service';
import { FirebaseAuthGuard } from '../guards/firebase-auth.guard';
import { hasVerifiedAdminAccess } from '../guards/admin.guard';
import { RequiredPlan, SubscriptionGuard } from '../guards/subscription.guard';

@ApiTags('Insights')
@Controller('insights')
export class InsightsController {
  constructor(private readonly insightsService: InsightsService) {}

  /** GET /api/insights — general market insights */
  @Get()
  @ApiOperation({ summary: 'Get general property market insights' })
  @ApiQuery({ name: 'q', required: false, description: 'Search query' })
  @ApiQuery({ name: 'location', required: false, description: 'Location name or postcode' })
  @ApiResponse({ status: 200, description: 'Market insights data' })
  async getInsights(@Query('q') q?: string, @Query('location') location?: string) {
    return this.insightsService.getMarketInsights(q, location);
  }

  /** GET /api/insights/market — alias */
  @Get('market')
  @ApiOperation({ summary: 'Get market insights (alias)' })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'location', required: false })
  @ApiResponse({ status: 200, description: 'Market insights data' })
  async getMarket(@Query('q') q?: string, @Query('location') location?: string) {
    return this.insightsService.getMarketInsights(q, location);
  }

  /** GET /api/insights/active — alias used by the frontend dashboard */
  @Get('active')
  @ApiOperation({ summary: 'Get active market insights (frontend alias)' })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'location', required: false })
  @ApiResponse({ status: 200, description: 'Active market insights' })
  async getActive(@Query('q') q?: string, @Query('location') location?: string) {
    return this.insightsService.getMarketInsights(q, location);
  }

  /** GET /api/insights/price-trends */
  @Get('price-trends')
  @ApiOperation({ summary: 'Get rental and sale price trends by postcode' })
  @ApiQuery({ name: 'postcode', required: false, description: 'UK postcode district' })
  @ApiResponse({ status: 200, description: 'Price trends data' })
  async getPriceTrends(@Query('postcode') postcode?: string) {
    return this.insightsService.getPriceTrends(postcode);
  }

  /** GET /api/insights/demand */
  @Get('demand')
  @ApiOperation({ summary: 'Get rental demand and tenant metrics by location' })
  @ApiQuery({ name: 'location', required: false, description: 'Location name' })
  @ApiResponse({ status: 200, description: 'Demand metrics data' })
  async getDemand(@Query('location') location?: string) {
    return this.insightsService.getDemandMetrics(location);
  }

  /** GET /api/insights/portfolio-summary */
  @Get('portfolio-summary')
  @UseGuards(FirebaseAuthGuard, SubscriptionGuard)
  @RequiredPlan('paid')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Get aggregated portfolio summary metrics' })
  @ApiQuery({ name: 'userId', required: false, description: 'Landlord user ID (admin only override)' })
  @ApiResponse({ status: 200, description: 'Aggregated portfolio metrics' })
  async getPortfolioSummary(@Req() req: any, @Query('userId') userId?: string) {
    const canOverride = hasVerifiedAdminAccess(req?.user) && typeof userId === 'string' && userId.trim().length > 0;
    const effectiveUserId = canOverride ? userId!.trim() : (req?.user?.uid || '');
    return this.insightsService.getPortfolioSummary(effectiveUserId);
  }
}
