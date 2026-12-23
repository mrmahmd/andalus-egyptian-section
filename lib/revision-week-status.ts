import { revisionWeekStartsOn } from "./revision-week";
import { getSupabasePublicClient } from "./supabase/client";

/** Whether parents may see the revision timetable: only after the school opens that week to them. */
export async function loadRevisionWeekStatus(): Promise<"hidden" | "upcoming" | "current"> {
  try {
    const { data } = await getSupabasePublicClient().from("academic_weeks")
      .select("ends_on, parent_portal_visible").eq("starts_on", revisionWeekStartsOn).maybeSingle();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
    if (!data?.parent_portal_visible || today > data.ends_on) return "hidden";
    return today >= revisionWeekStartsOn ? "current" : "upcoming";
  } catch {
    return "hidden"; // The regular timetable never depends on this request.
  }
}
