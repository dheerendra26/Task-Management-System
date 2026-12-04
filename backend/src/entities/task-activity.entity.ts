import {
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Column,
} from 'typeorm';

import { Task } from './task.entity';
import { User } from './user.entity';

export enum TaskActivityAction {
  TASK_CREATED = 'TASK_CREATED',
  TASK_UPDATED = 'TASK_UPDATED',
  STATUS_CHANGED = 'STATUS_CHANGED',
  PRIORITY_CHANGED = 'PRIORITY_CHANGED',
  ASSIGNEE_CHANGED = 'ASSIGNEE_CHANGED',
  DUE_DATE_CHANGED = 'DUE_DATE_CHANGED',
  SUBTASK_CREATED = 'SUBTASK_CREATED',
  SUBTASK_UPDATED = 'SUBTASK_UPDATED',
  SUBTASK_DELETED = 'SUBTASK_DELETED',
  COMMENT_ADDED = 'COMMENT_ADDED',
  MEMBER_ADDED = 'MEMBER_ADDED',
  MEMBER_REMOVED = 'MEMBER_REMOVED',
  LABEL_CHANGED = 'LABEL_CHANGED',
}

@Entity('task_activities')
@Index('IDX_task_activities_task_created_at', ['task', 'createdAt'])
export class TaskActivity {
  @PrimaryGeneratedColumn('uuid')
  id: string | undefined;

  @ManyToOne(() => Task, (task) => task.activities, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'taskId' })
  task: Task | undefined;

  @ManyToOne(() => User, (user) => user.taskActivities, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'userId' })
  user: User | null | undefined;

  @Column({
    type: 'enum',
    enum: TaskActivityAction,
  })
  action: TaskActivityAction | undefined;

  @Column({
    type: 'jsonb',
    default: {},
  })
  details: Record<string, unknown> | undefined;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date | undefined;
}
