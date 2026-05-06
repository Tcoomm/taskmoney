import { DebtsView } from "@/components/debts-view";
import { ProtectedShell } from "@/components/layout/protected-shell";

export default function DebtsPage() {
  return (
    <ProtectedShell>
      <DebtsView />
    </ProtectedShell>
  );
}
