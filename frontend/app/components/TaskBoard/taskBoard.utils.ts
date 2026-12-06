import type { Priority, TaskStatus } from "@/app/constants";
import type { FieldOption } from "../FieldsPopover/FieldsPopOver";
import type { FilterState } from "../TaskFilter/TaskFilter";

export type TaskUser = {
  id: string;
  name: string;
  avatar?: string | null;
};

export type TaskLabel = {
  id?: string;
  name: string;
  color?: string | null;
};

export type Task = {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  assignee: TaskUser | null;
  members: TaskUser[];
  labels: TaskLabel[];
  dueDate: string;
  dueDateValue: string | null;
  status: TaskStatus;
};

export type TaskSection = {
  id: TaskStatus;
  title: string;
  tasks: Task[];
};

export type BackendTask = {
  id: string;
  title: string;
  description: string | null;
  priority:
  | "no_priority"
  | "urgent"
  | "high"
  | "medium"
  | "low";
  dueDate: string | null;
  status: TaskStatus;
  project: {
    id: string;
    name: string;
  };
  assignee: TaskUser | null;
  members: TaskUser[];
  labels: TaskLabel[];
};

export type BackendProject = {
  id: string;
  name: string;
};

export type PendingChanges = Record<
  string,
  {
    priority: Priority;
    status: TaskStatus;
    dueDate: string | null;
  }
>;

export const GUEST_TASKS_KEY =
  "task-management-guest-tasks";

export const GUEST_PROJECT_ID =
  "guest-local-project";

export const initialSections: TaskSection[] = [
  {
    id: "todo",
    title: "To Do",
    tasks: [],
  },
  {
    id: "doing",
    title: "Doing",
    tasks: [],
  },
  {
    id: "completed",
    title: "Completed",
    tasks: [],
  },
  {
    id: "on_hold",
    title: "On Hold",
    tasks: [],
  },
];

export const initialFilters: FilterState = {
  status: [],
  priority: [],
  members: [],
  dueDate: null,
  teams: [],
  labels: [],
  reporter: [],
};

export const priorityLabels: Record<
  BackendTask["priority"],
  Priority
> = {
  no_priority: "No Priority",
  urgent: "Urgent",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const priorityToBackend: Record<
  Priority,
  BackendTask["priority"]
> = {
  "No Priority": "no_priority",
  Urgent: "urgent",
  High: "high",
  Medium: "medium",
  Low: "low",
};

export const statusLabels: Record<
  TaskStatus,
  FilterState["status"][number]
> = {
  todo: "To Do",
  doing: "Doing",
  completed: "Completed",
  on_hold: "On Hold",
};

export const statusOptions: {
  value: TaskStatus;
  label: string;
}[] = [
    {
      value: "todo",
      label: "To Do",
    },
    {
      value: "doing",
      label: "Doing",
    },
    {
      value: "completed",
      label: "Completed",
    },
    {
      value: "on_hold",
      label: "On Hold",
    },
  ];

export const priorityOptions: Priority[] = [
  "No Priority",
  "Urgent",
  "High",
  "Medium",
  "Low",
];

export function formatDueDate(
  dueDate: string | null,
) {
  if (!dueDate) {
    return "";
  }

  return new Date(
    dueDate,
  ).toLocaleDateString(
    "en-GB",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
    },
  );
}


export function getListGridColumns(
  fields: FieldOption[],
) {
  const columns = [
    "minmax(240px,1fr)",

    ...(fields.includes("Reporter")
      ? ["150px"]
      : []),

    "120px",

    ...(fields.includes("Members")
      ? ["130px"]
      : []),

    ...(fields.includes("Labels")
      ? ["minmax(180px,220px)"]
      : []),

    ...(fields.includes("Due Date")
      ? ["140px"]
      : []),

    ...(fields.includes("Status")
      ? ["130px"]
      : []),

    "80px",
  ];

  return columns.join(" ");
}

export function formatTask(
  task: BackendTask,
): Task {
  return {
    id: task.id,
    title: task.title,
    description:
      task.description ?? "",
    priority:
      priorityLabels[
      task.priority
      ],
    assignee:
      task.assignee ?? null,
    members:
      task.members ?? [],
    labels:
      task.labels ?? [],
    dueDate:
      formatDueDate(
        task.dueDate,
      ),
    dueDateValue:
      task.dueDate,
    status:
      task.status,
  };
}

export function createSectionsFromTasks(
  tasks: Task[],
): TaskSection[] {
  return initialSections.map(
    (section) => ({
      ...section,
      tasks: tasks.filter(
        (task) =>
          task.status ===
          section.id,
      ),
    }),
  );
}

export function getAllTasks(
  taskSections: TaskSection[],
): Task[] {
  return taskSections.flatMap(
    (section) =>
      section.tasks,
  );
}

export const priorityStyles: Partial<Record<Priority, string>> = {
  High: "text-[#EF4444]",
  Medium: "text-[#F97316]",
  Low: "text-[#9CA3AF]",
  Urgent: "text-[#DC2626]",
};
