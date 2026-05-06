import { ProtectedShell } from "@/components/layout/protected-shell";
import { TasksView } from "@/components/tasks/tasks-view";

export default function TasksPage() {
  return (
    <ProtectedShell>
      <TasksView />
    </ProtectedShell>
  );
}
