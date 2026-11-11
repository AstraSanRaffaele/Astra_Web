import "server-only";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/admin-users-server";

export const FRESHERS_PUBLIC_TAG = "freshers-public-settings";

export const readPublicFreshersSettings = unstable_cache(async () => {
  const { data, error } = await createAdminClient().from("freshers_info_carousel")
    .select("is_page_active,home_banner_enabled").eq("type", "settings").maybeSingle();
  if (error) throw new Error("Impossibile leggere le impostazioni matricole.");
  return { isPageActive: Boolean(data?.is_page_active), homeBannerEnabled: Boolean(data?.home_banner_enabled) };
}, ["freshers-public-settings-v1"], { revalidate: 60, tags: [FRESHERS_PUBLIC_TAG] });

export const readPublicFreshersCourses = unstable_cache(async () => {
  const { data, error } = await createAdminClient().from("freshers_course_settings")
    .select("course_slug,first_lesson_at").order("course_slug", { ascending: true });
  if (error) throw new Error("Impossibile leggere i corsi matricole.");
  return (data ?? []).map(course => ({ courseSlug: course.course_slug, firstLessonAt: course.first_lesson_at }));
}, ["freshers-public-courses-v1"], { revalidate: 60, tags: [FRESHERS_PUBLIC_TAG] });
