import Link from "next/link";
import { BarChart3, ClipboardCheck, FileSpreadsheet, Layers, MessageSquareQuote } from "lucide-react";
import { PageHeader } from "@/components/admin/ui";
import { Card } from "@/components/ui/card";

const LINKS = [
  { title: "WinPharma Submissions", description: "Grade the work students sent, batch by batch.", href: "/admin/manage/winpharma-submissions", icon: ClipboardCheck },
  { title: "Levels and tasks", description: "Set up the levels of each batch and the tasks in them.", href: "/admin/manage/games/winpharma/levels", icon: Layers },
  { title: "Common Reasons", description: "Ready-made feedback to pick when grading.", href: "/admin/manage/winpharma-common-reasons", icon: MessageSquareQuote },
  { title: "Grading Performance", description: "What each grader did for a batch, and what they earn.", href: "/admin/manage/games/winpharma/performance", icon: BarChart3 },
  { title: "Assessment Report", description: "Marks and completion of a batch, to export or print.", href: "/admin/manage/game-reports?game=winpharma", icon: FileSpreadsheet },
];

export default function WinPharmaSetupPage() {
  return (
    <div className="space-y-6 p-4 pb-20 md:p-8">
      <PageHeader title="WinPharma" description="Set up the game, grade the work, and see the results." />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {LINKS.map(({ title, description, href, icon: Icon }) => (
          <Link key={href} href={href} className="group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Card className="flex h-full items-start gap-4 p-4 transition-colors group-hover:border-primary">
              <Icon className="mt-0.5 h-6 w-6 shrink-0 text-primary" strokeWidth={1.5} aria-hidden />
              <span>
                <span className="block font-medium">{title}</span>
                <span className="block text-sm text-muted-foreground">{description}</span>
              </span>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
