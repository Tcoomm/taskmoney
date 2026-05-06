import { FinancesView } from "@/components/finances/finances-view";
import { ProtectedShell } from "@/components/layout/protected-shell";

export default function FinancesPage() {
  return (
    <ProtectedShell>
      <FinancesView />
    </ProtectedShell>
  );
}
