import { redirect } from "next/navigation";

/** Until F3 gives it the list of jobs, the dashboard opens on the brand. */
export default function DashboardPage() {
  redirect("/dashboard/brand");
}
