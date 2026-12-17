import { AuthGate } from "@/app/components/auth-shell";
import { QuoteWorkspace } from "@/app/components/quote-workspace";

export default function SalesPlaybookPage() {
  return <AuthGate><QuoteWorkspace library /></AuthGate>;
}
