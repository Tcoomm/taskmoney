import { ProtectedShell } from "@/components/layout/protected-shell";
import { SubscriptionsView } from "@/components/subscriptions-view";

export default function SubscriptionsPage() {
  return (
    <ProtectedShell>
      <SubscriptionsView />
    </ProtectedShell>
  );
}
