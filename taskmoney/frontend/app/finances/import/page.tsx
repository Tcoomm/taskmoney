import { BankImportView } from "@/components/finances/bank-import-view";
import { ProtectedShell } from "@/components/layout/protected-shell";

export default function BankImportPage() {
  return (
    <ProtectedShell>
      <BankImportView />
    </ProtectedShell>
  );
}
