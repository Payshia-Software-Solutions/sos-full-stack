import { permanentRedirect } from "next/navigation";

/** The old address of Find Student, for bookmarks. */
export default function QuickLinksPage() {
  permanentRedirect("/admin/find-student");
}
