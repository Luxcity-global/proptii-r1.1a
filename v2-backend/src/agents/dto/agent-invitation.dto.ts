import { IsString, IsNotEmpty, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Body for POST /api/agents/landlords/:id/invite — issue or reissue an invitation. */
export class AgentInviteActionDto {
  @ApiPropertyOptional({ example: true, description: 'Send the invitation email (default true)' })
  @IsBoolean()
  @IsOptional()
  sendEmail?: boolean;
}

/** Body for POST /api/agents/invitations/claim — landlord claims an agent-issued invitation. */
export class AgentInvitationClaimDto {
  @ApiProperty({ description: 'Raw invitation token issued to the agent' })
  @IsString()
  @IsNotEmpty()
  token: string;
}
