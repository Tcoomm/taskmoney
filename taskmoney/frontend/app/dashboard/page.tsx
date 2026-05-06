import { DashboardView } from "@/components/dashboard/dashboard-view";
import { ProtectedShell } from "@/components/layout/protected-shell";

export default function DashboardPage() {
  return (
    <ProtectedShell>
      <DashboardView />
    </ProtectedShell>
  );
}
