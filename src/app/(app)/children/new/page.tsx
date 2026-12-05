import { PageHeader } from "@/components/ui/server";
import { ChildForm } from "@/components/children/ChildForm";

export const metadata = { title: "Add a child" };

export default function NewChildPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Add a child" emoji="🌱" subtitle="Only the name and birthday are required. You can add everything else later." />
      <div className="card"><ChildForm /></div>
    </div>
  );
}
