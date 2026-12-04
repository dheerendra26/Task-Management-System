import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/types/authenticated-request.type';

import { ActivitiesService } from './activities.service';

@Controller('tasks/:taskId/activities')
@UseGuards(JwtAuthGuard)
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get()
  findAll(
    @Param('taskId') taskId: string,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
    @Req() req: AuthenticatedRequest,
  ) {
    return this.activitiesService.findAllByTask(
      taskId,
      req.user.sub,
      Number(page),
      Number(limit),
    );
  }
}
