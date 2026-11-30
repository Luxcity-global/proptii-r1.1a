import { Controller, Get, Post, Body, Param, Query, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { SheetsService } from '../services/sheets.service';
import { FirebaseAuthGuard, OptionalFirebaseAuthGuard } from '../guards/firebase-auth.guard';
import { AdminGuard, assertAdminAccess } from '../guards/admin.guard';

@ApiTags('Sheets')
@Controller('sheets')
export class SheetsController {
  constructor(private readonly sheetsService: SheetsService) {}

  /** GET /api/sheets — admin only (waitlist/lead retrieval) */
  @Get()
  @UseGuards(FirebaseAuthGuard, AdminGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Get sheet row data (admin only)' })
  @ApiQuery({ name: 'sheetId', required: false, schema: { default: 'waitlist' } })
  @ApiResponse({ status: 200, description: 'Sheet rows' })
  @ApiResponse({ status: 403, description: 'Forbidden if not admin' })
  async getDefaultSheet(@Req() req: any, @Query('sheetId') sheetId = 'waitlist') {
    assertAdminAccess(req?.user, 'Access denied: Administrative privileges required to read lead data.');
    return this.sheetsService.getSheetData(sheetId);
  }

  private static readonly ALLOWED_PUBLIC_SHEETS = new Set(['waitlist', 'campaign_leads', 'contact_enquiries']);

  /** POST /api/sheets — append a row (waitlist / lead capture) */
  @Post()
  @UseGuards(OptionalFirebaseAuthGuard)
  @ApiOperation({ summary: 'Append row to waitlist or campaign lead spreadsheet' })
  @ApiQuery({ name: 'sheetId', required: false, schema: { default: 'waitlist' } })
  @ApiResponse({ status: 201, description: 'Row appended' })
  async appendRow(@Body() body: any, @Query('sheetId') sheetId = 'waitlist', @Req() req?: any) {
    const targetSheet = (body?.sheetId || sheetId || 'waitlist').trim().toLowerCase();
    if (!SheetsController.ALLOWED_PUBLIC_SHEETS.has(targetSheet)) {
      assertAdminAccess(req?.user, 'Access denied: Administrative privileges required to write to non-public sheets.');
    }
    return this.sheetsService.appendRow(targetSheet, body);
  }

  /** GET /api/sheets/:sheetId — admin only */
  @Get(':sheetId')
  @UseGuards(FirebaseAuthGuard, AdminGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Get specific spreadsheet data (admin only)' })
  @ApiParam({ name: 'sheetId', description: 'Sheet identifier' })
  @ApiResponse({ status: 200, description: 'Sheet data' })
  async getSheet(@Req() req: any, @Param('sheetId') sheetId: string) {
    assertAdminAccess(req?.user, 'Access denied: Administrative privileges required to read lead data.');
    return this.sheetsService.getSheetData(sheetId);
  }

  /** POST /api/sheets/:sheetId */
  @Post(':sheetId')
  @UseGuards(OptionalFirebaseAuthGuard)
  @ApiOperation({ summary: 'Append row to specific spreadsheet by ID' })
  @ApiParam({ name: 'sheetId', description: 'Sheet identifier' })
  @ApiResponse({ status: 201, description: 'Row appended' })
  async appendToSheet(@Param('sheetId') sheetId: string, @Body() body: any, @Req() req?: any) {
    const targetSheet = (sheetId || '').trim().toLowerCase();
    if (!SheetsController.ALLOWED_PUBLIC_SHEETS.has(targetSheet)) {
      assertAdminAccess(req?.user, 'Access denied: Administrative privileges required to write to non-public sheets.');
    }
    return this.sheetsService.appendRow(targetSheet, body);
  }
}
