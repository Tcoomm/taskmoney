import { GoalsView } from "@/components/goals-view";
import { ProtectedShell } from "@/components/layout/protected-shell";

export default function GoalsPage() {
  return (
    <ProtectedShell>
      <GoalsView />
    </ProtectedShell>
  );
}
