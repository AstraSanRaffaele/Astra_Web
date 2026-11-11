import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCalendarUsageOwner } from "../_lib/feed-usage-owner";
import TeacherCalendarManager from "../_components/teacher-calendar-manager";

export const metadata: Metadata = { title: "Calendari docenti | ASTRA", robots: { index: false, follow: false } };

export default async function TeacherCalendarsPage() {
  if (!(await getCalendarUsageOwner())) redirect("/profile");
  return <TeacherCalendarManager />;
}
