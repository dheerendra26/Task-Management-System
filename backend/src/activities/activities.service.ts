import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Task } from '../entities/task.entity';
import { TaskActivity } from '../entities/task-activity.entity';

@Injectable()
export class ActivitiesService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,

    @InjectRepository(TaskActivity)
    private readonly activityRepository: Repository<TaskActivity>,
  ) {}

  async findAllByTask(taskId: string, userId: string, page = 1, limit = 10) {
    const task = await this.taskRepository
      .createQueryBuilder('task')
      .leftJoin('task.members', 'member')
      .leftJoin('task.assignee', 'assignee')
      .leftJoin('task.project', 'project')
      .leftJoin('project.owner', 'owner')
      .select(['task.id'])
      .where('task.id = :taskId', { taskId })
      .andWhere(
        '(member.id = :userId OR assignee.id = :userId OR owner.id = :userId)',
        { userId },
      )
      .getOne();

    if (!task) {
      const taskExists = await this.taskRepository.exists({
        where: { id: taskId },
      });

      if (!taskExists) {
        throw new NotFoundException('Task not found');
      }

      throw new ForbiddenException('You do not have access to this task');
    }

    const currentPage = Number.isFinite(page)
      ? Math.max(1, Math.floor(page))
      : 1;

    const pageSize = Number.isFinite(limit)
      ? Math.min(10, Math.max(1, Math.floor(limit)))
      : 10;

    const [activities, total] = await this.activityRepository.findAndCount({
      where: {
        task: {
          id: taskId,
        },
      },
      relations: {
        user: true,
      },
      select: {
        id: true,
        action: true,
        details: true,
        createdAt: true,
        user: {
          id: true,
          name: true,
          avatar: true,
        },
      },
      order: {
        createdAt: 'DESC',
        id: 'DESC',
      },
      skip: (currentPage - 1) * pageSize,
      take: pageSize,
    });

    const totalPages = Math.ceil(total / pageSize);

    return {
      data: activities,
      meta: {
        page: currentPage,
        limit: pageSize,
        total,
        totalPages,
        hasNextPage: currentPage < totalPages,
      },
    };
  }
}
