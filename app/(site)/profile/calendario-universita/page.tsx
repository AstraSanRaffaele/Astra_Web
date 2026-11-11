import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCalendarUser } from "./_lib/server";
import { PUBLIC_CALENDAR_PATH } from "./_lib/config";
import CalendarBuilder from "./_components/calendar-builder";
import { isCalendarUsageOwner } from "./_lib/feed-usage-owner";

export const metadata: Metadata = {
  title: "Il tuo calendario universitario | ASTRA",
  robots: { index: false, follow: false },
};

export default async function PersonalUniversityCalendarPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(PUBLIC_CALENDAR_PATH)}`);
  const actor = await getCalendarUser();
  if (!actor) redirect("/profile");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return <CalendarBuilder today={today} isAdmin={actor.isAdmin} isOwner={isCalendarUsageOwner(user)} />;
}
