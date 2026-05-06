import { AssetsView } from "@/components/assets/assets-view";
import { ProtectedShell } from "@/components/layout/protected-shell";

export default function AssetsPage() {
  return (
    <ProtectedShell>
      <AssetsView />
    </ProtectedShell>
  );
}
