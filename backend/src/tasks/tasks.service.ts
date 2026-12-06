import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';

import { Task, TaskPriority, TaskStatus } from '../entities/task.entity';
import {
  TaskActivity,
  TaskActivityAction,
} from '../entities/task-activity.entity';
import { Label } from '../entities/label.entity';
import { User } from '../entities/user.entity';
import { Project } from '../entities/project.entity';

import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';
import { UpdateTaskPriorityDto } from './dto/update-task-priority.dto';
import { UpdateTaskAssigneeDto } from './dto/update-task-assignee.dto';
import { TaskQueryDto } from './dto/task-query.dto';
import { CreateSubtaskDto } from './dto/create-subtask.dto';
import { CollaborationGateway } from '../collaboration/collaboration.gateway';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>,

    @InjectRepository(Label)
    private readonly labelRepository: Repository<Label>,

    @InjectRepository(TaskActivity)
    private readonly activityRepository: Repository<TaskActivity>,

    private readonly collaborationGateway: CollaborationGateway,
  ) {}

  private async logActivity(
    taskId: string,
    userId: string,
    action: TaskActivityAction,
    details: Record<string, unknown> = {},
  ) {
    const activity = this.activityRepository.create({
      task: { id: taskId } as Task,
      user: { id: userId } as User,
      action,
      details,
    });

    return this.activityRepository.save(activity);
  }

  async create(dto: CreateTaskDto, userId: string) {
    const project = await this.projectRepository.findOne({
      where: {
        id: dto.projectId,
      },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const user = await this.userRepository.findOne({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    let members: User[] = [];

    if (dto.memberIds?.length) {
      const uniqueMemberIds = [...new Set(dto.memberIds)];

      members = await this.userRepository.find({
        where: {
          id: In(uniqueMemberIds),
        },
      });

      if (members.length !== uniqueMemberIds.length) {
        throw new NotFoundException('One or more members were not found');
      }
    }

    const isCreatorAlreadyMember = members.some(
      (member) => member.id === user.id,
    );

    if (!isCreatorAlreadyMember) {
      members.push(user);
    }

    let assignee: User | null = null;

    if (dto.assigneeId) {
      assignee = await this.userRepository.findOne({
        where: {
          id: dto.assigneeId,
        },
      });

      if (!assignee) {
        throw new NotFoundException('Assignee not found');
      }
    } else {
      assignee = user;
    }

    let parentTask: Task | null = null;

    if (dto.parentTaskId) {
      parentTask = await this.taskRepository.findOne({
        where: {
          id: dto.parentTaskId,
        },
        relations: {
          project: true,
        },
      });

      if (!parentTask) {
        throw new NotFoundException('Parent task not found');
      }

      if (parentTask.project?.id !== project.id) {
        throw new NotFoundException(
          'Parent task belongs to a different project',
        );
      }
    }

    const labels: Label[] = [];

    if (dto.labels?.length) {
      for (const labelName of dto.labels) {
        const trimmedName = labelName.trim();

        if (!trimmedName) {
          continue;
        }

        let label = await this.labelRepository.findOne({
          where: {
            name: trimmedName,
          },
        });

        if (!label) {
          label = this.labelRepository.create({
            name: trimmedName,
          });

          label = await this.labelRepository.save(label);
        }

        labels.push(label);
      }
    }

    const task = this.taskRepository.create({
      title: dto.title,
      description: dto.description ?? null,
      status: dto.status ?? TaskStatus.TODO,
      priority: dto.priority ?? TaskPriority.NO_PRIORITY,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      project,
      assignee,
      parentTask,
      labels,
      members,
    });

    const savedTask = await this.taskRepository.save(task);

    await this.logActivity(
      savedTask.id!,
      userId,
      TaskActivityAction.TASK_CREATED,
      {
        title: savedTask.title,
      },
    );

    return this.findOne(savedTask.id);
  }

  async findAll(query: TaskQueryDto, userId: string) {
    const {
      status,
      priority,
      assignee,
      project,
      search,
      page = 1,
      limit = 100,
    } = query;

    const queryBuilder = this.taskRepository
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.project', 'project')
      .leftJoinAndSelect('task.assignee', 'assignee')
      .leftJoinAndSelect('task.members', 'members')
      .leftJoin('task.members', 'taskMemberFilter')
      .leftJoinAndSelect('task.parentTask', 'parentTask')
      .leftJoinAndSelect('task.labels', 'labels')
      .where('task.parentTask IS NULL')
      .andWhere('(assignee.id = :userId OR taskMemberFilter.id = :userId)', {
        userId,
      });

    if (status) {
      queryBuilder.andWhere('task.status = :status', {
        status,
      });
    }

    if (priority) {
      queryBuilder.andWhere('task.priority = :priority', {
        priority,
      });
    }

    if (assignee) {
      queryBuilder.andWhere('assignee.id = :assignee', {
        assignee,
      });
    }

    if (project) {
      queryBuilder.andWhere('project.id = :project', {
        project,
      });
    }

    if (search) {
      queryBuilder.andWhere(
        `
        (
          LOWER(task.title) LIKE LOWER(:search)
          OR LOWER(task.description) LIKE LOWER(:search)
        )
      `,
        {
          search: `%${search}%`,
        },
      );
    }

    queryBuilder
      .distinct(true)
      .orderBy('task.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [tasks, total] = await queryBuilder.getManyAndCount();

    return {
      data: tasks,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string | undefined) {
    const task = await this.taskRepository.findOne({
      where: {
        id,
      },
      relations: {
        project: true,
        assignee: true,
        members: true,
        parentTask: true,
        labels: true,
        subtasks: {
          assignee: true,
        },
      },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    return task;
  }

  async findSubtasks(taskId: string) {
    await this.findOne(taskId);

    return this.taskRepository.find({
      where: {
        parentTask: {
          id: taskId,
        },
      },
      relations: {
        assignee: true,
        project: true,
        labels: true,
      },
      order: {
        createdAt: 'ASC',
      },
    });
  }

  async createSubtask(taskId: string, dto: CreateSubtaskDto, userId: string) {
    const parentTask = await this.findOne(taskId);

    const creator = await this.userRepository.findOne({
      where: {
        id: userId,
      },
    });

    if (!creator) {
      throw new NotFoundException('User not found');
    }

    let assignee = creator;

    if (dto.assigneeId) {
      const selectedAssignee = await this.userRepository.findOne({
        where: {
          id: dto.assigneeId,
        },
      });

      if (!selectedAssignee) {
        throw new NotFoundException('Assignee not found');
      }

      assignee = selectedAssignee;
    }

    const subtask = this.taskRepository.create({
      title: dto.title,
      description: dto.description ?? null,
      status: dto.status ?? TaskStatus.TODO,
      priority: dto.priority ?? TaskPriority.NO_PRIORITY,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      project: parentTask.project,
      assignee,
      parentTask,
      members: [creator],
    });

    const savedSubtask = await this.taskRepository.save(subtask);

    await this.logActivity(taskId, userId, TaskActivityAction.SUBTASK_CREATED, {
      subtaskId: savedSubtask.id,
      title: savedSubtask.title,
    });

    const createdSubtask = await this.findOne(savedSubtask.id);

    this.collaborationGateway.emitToTask(taskId, 'subtask.created', {
      subtaskId: createdSubtask.id,
    });

    return createdSubtask;
  }

  async update(id: string, dto: UpdateTaskDto, userId: string) {
    const task = await this.findOne(id);
    const parentTaskId = task.parentTask?.id ?? null;

    const pendingActivities: {
      action: TaskActivityAction;
      details: Record<string, unknown>;
    }[] = [];

    const changes: Record<string, unknown> = {};

    if (dto.title !== undefined && dto.title !== task.title) {
      changes.title = {
        oldValue: task.title,
        newValue: dto.title,
      };
      task.title = dto.title;
    }

    if (dto.description !== undefined && dto.description !== task.description) {
      changes.description = {
        oldValue: task.description,
        newValue: dto.description ?? null,
      };
      task.description = dto.description ?? null;
    }

    if (dto.status !== undefined && dto.status !== task.status) {
      pendingActivities.push({
        action: TaskActivityAction.STATUS_CHANGED,
        details: {
          oldValue: task.status,
          newValue: dto.status,
        },
      });
      task.status = dto.status;
    }

    if (dto.priority !== undefined && dto.priority !== task.priority) {
      pendingActivities.push({
        action: TaskActivityAction.PRIORITY_CHANGED,
        details: {
          oldValue: task.priority,
          newValue: dto.priority,
        },
      });
      task.priority = dto.priority;
    }

    if (dto.dueDate !== undefined) {
      const oldDueDate = task.dueDate
        ? new Date(task.dueDate).toISOString().slice(0, 10)
        : null;

      const newDueDate = dto.dueDate
        ? new Date(dto.dueDate).toISOString().slice(0, 10)
        : null;

      if (oldDueDate !== newDueDate) {
        pendingActivities.push({
          action: TaskActivityAction.DUE_DATE_CHANGED,
          details: {
            oldValue: oldDueDate,
            newValue: newDueDate,
          },
        });
      }

      task.dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    }

    if (dto.projectId !== undefined) {
      const project = await this.projectRepository.findOne({
        where: {
          id: dto.projectId,
        },
      });

      if (!project) {
        throw new NotFoundException('Project not found');
      }

      task.project = project;
    }

    if (dto.assigneeId !== undefined) {
      const oldAssigneeId = task.assignee?.id ?? null;

      if (dto.assigneeId === null) {
        task.assignee = null;
      } else {
        const assignee = await this.userRepository.findOne({
          where: {
            id: dto.assigneeId,
          },
        });

        if (!assignee) {
          throw new NotFoundException('Assignee not found');
        }

        task.assignee = assignee;
      }

      const newAssigneeId = task.assignee?.id ?? null;

      if (oldAssigneeId !== newAssigneeId) {
        pendingActivities.push({
          action: TaskActivityAction.ASSIGNEE_CHANGED,
          details: {
            oldValue: oldAssigneeId,
            newValue: newAssigneeId,
          },
        });
      }
    }

    if (dto.memberIds !== undefined) {
      const oldMembers = task.members ?? [];
      const uniqueMemberIds = [...new Set(dto.memberIds)];

      const newMembers = uniqueMemberIds.length
        ? await this.userRepository.find({
            where: {
              id: In(uniqueMemberIds),
            },
          })
        : [];

      if (newMembers.length !== uniqueMemberIds.length) {
        throw new NotFoundException('One or more members were not found');
      }

      const oldMemberIds = new Set(oldMembers.map((member) => member.id));
      const newMemberIds = new Set(newMembers.map((member) => member.id));

      for (const member of newMembers) {
        if (!oldMemberIds.has(member.id)) {
          pendingActivities.push({
            action: TaskActivityAction.MEMBER_ADDED,
            details: {
              memberId: member.id,
              memberName: member.name,
            },
          });
        }
      }

      for (const member of oldMembers) {
        if (!newMemberIds.has(member.id)) {
          pendingActivities.push({
            action: TaskActivityAction.MEMBER_REMOVED,
            details: {
              memberId: member.id,
              memberName: member.name,
            },
          });
        }
      }

      task.members = newMembers;
    }

    if (dto.labelIds !== undefined) {
      const oldLabels = task.labels ?? [];
      const uniqueLabelIds = [...new Set(dto.labelIds)];

      const newLabels = uniqueLabelIds.length
        ? await this.labelRepository.find({
            where: {
              id: In(uniqueLabelIds),
            },
          })
        : [];

      if (newLabels.length !== uniqueLabelIds.length) {
        throw new NotFoundException('One or more labels were not found');
      }

      const oldLabelIds = oldLabels.map((label) => label.id).sort();
      const newLabelIds = newLabels.map((label) => label.id).sort();

      if (JSON.stringify(oldLabelIds) !== JSON.stringify(newLabelIds)) {
        pendingActivities.push({
          action: TaskActivityAction.LABEL_CHANGED,
          details: {
            oldLabels: oldLabels.map((label) => ({
              id: label.id,
              name: label.name,
            })),
            newLabels: newLabels.map((label) => ({
              id: label.id,
              name: label.name,
            })),
          },
        });
      }

      task.labels = newLabels;
    }

    const updatedTask = await this.taskRepository.save(task);

    if (Object.keys(changes).length > 0) {
      pendingActivities.push({
        action: TaskActivityAction.TASK_UPDATED,
        details: { changes },
      });
    }

    if (parentTaskId && pendingActivities.length > 0) {
      await this.logActivity(
        parentTaskId,
        userId,
        TaskActivityAction.SUBTASK_UPDATED,
        {
          subtaskId: updatedTask.id,
          title: updatedTask.title,
          updates: pendingActivities.map((activity) => ({
            action: activity.action,
            details: activity.details,
          })),
        },
      );
    } else {
      for (const activity of pendingActivities) {
        await this.logActivity(id, userId, activity.action, activity.details);
      }
    }

    return this.findOne(updatedTask.id);
  }

  async updateStatus(id: string, dto: UpdateTaskStatusDto, userId: string) {
    const task = await this.findOne(id);
    const oldStatus = task.status;

    if (oldStatus !== dto.status) {
      task.status = dto.status;

      const updatedTask = await this.taskRepository.save(task);

      await this.logActivity(id, userId, TaskActivityAction.STATUS_CHANGED, {
        oldValue: oldStatus,
        newValue: dto.status,
      });

      return this.findOne(updatedTask.id);
    }

    return task;
  }

  async updatePriority(id: string, dto: UpdateTaskPriorityDto, userId: string) {
    const task = await this.findOne(id);
    const oldPriority = task.priority;

    if (oldPriority !== dto.priority) {
      task.priority = dto.priority;

      const updatedTask = await this.taskRepository.save(task);

      await this.logActivity(id, userId, TaskActivityAction.PRIORITY_CHANGED, {
        oldValue: oldPriority,
        newValue: dto.priority,
      });

      return this.findOne(updatedTask.id);
    }

    return task;
  }

  async updateAssignee(id: string, dto: UpdateTaskAssigneeDto, userId: string) {
    const task = await this.findOne(id);
    const oldAssigneeId = task.assignee?.id ?? null;

    if (!dto.assigneeId) {
      task.assignee = null;
    } else {
      const user = await this.userRepository.findOne({
        where: {
          id: dto.assigneeId,
        },
      });

      if (!user) {
        throw new NotFoundException('Assignee not found');
      }

      task.assignee = user;
    }

    const newAssigneeId = task.assignee?.id ?? null;

    if (oldAssigneeId !== newAssigneeId) {
      const updatedTask = await this.taskRepository.save(task);

      await this.logActivity(id, userId, TaskActivityAction.ASSIGNEE_CHANGED, {
        oldValue: oldAssigneeId,
        newValue: newAssigneeId,
      });

      return this.findOne(updatedTask.id);
    }

    return task;
  }

  async remove(id: string, userId: string) {
    const task = await this.findOne(id);
    const parentTaskId = task.parentTask?.id;

    if (parentTaskId) {
      await this.logActivity(
        parentTaskId,
        userId,
        TaskActivityAction.SUBTASK_DELETED,
        {
          subtaskId: task.id,
          title: task.title,
        },
      );
    }

    await this.taskRepository.remove(task);

    return {
      message: 'Task deleted successfully',
    };
  }
}
