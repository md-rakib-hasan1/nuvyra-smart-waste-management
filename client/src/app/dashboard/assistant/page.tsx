import type { Metadata } from "next";
import { CustomerAiAssistant } from "@/components/dashboard/customer-ai-assistant";

export const metadata: Metadata = {
  title: "AI Assistant",
  description: "Get NUVYRA waste sorting, recycling, and collection guidance.",
};

export default function CustomerAiAssistantPage() {
  return <CustomerAiAssistant />;
}
