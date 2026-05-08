import { ProtectedShell } from "@/components/layout/protected-shell";
import { SettingsView } from "@/components/settings/settings-view";

export default function SettingsPage() {
  return (
    <ProtectedShell>
      <SettingsView />
    </ProtectedShell>
  );
}
