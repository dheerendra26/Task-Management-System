import { Suspense } from "react";
import TaskBoard from "@/app/components/TaskBoard/TaskBoard";

export default function TasksPage() {
  return (
    <Suspense fallback={<div>Loading tasks...</div>}>
      <TaskBoard />
    </Suspense>
  );
}