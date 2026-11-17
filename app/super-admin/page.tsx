"use client";
import { gradeEightHistoricalCounterpart } from "../../lib/grade-eight-timetable";
import { isOctoberExam } from "../../lib/october-exam";

import Link from "next/link";
import { readDashboardPages } from "../../lib/dashboard-loading";
import { readSchoolDashboardDirectory, type SchoolDashboardDirectory } from "../../lib/school-dashboard-directory";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StaffLanguagePreference } from "../language-switcher";
import { getSupabaseBrowserClient } from "../../lib/supabase/client";
import { formatAcademicWeekRange, isAutumnBreakWeek, formatStaffWeekOption, autumnBreakWeekLabel } from "../../lib/format-academic-week";
import "./autumn-week-status.css";
import { supervisorReportProgress } from "../../lib/supervisor-report-progress";
import { classApprovalState, classApprovalLabel, schoolPublicationSummary, schoolPublicationCandidates, publishSchoolTargets, type ClassApprovalState, type SchoolPublicationTarget } from "../../lib/school-publication";
import SchoolPublicationDialog, { type PublicationNotice } from "./school-publication-dialog";
import AnnouncementsPanel from "./announcements-panel";
import TeacherPublicationDialog, { type ExceptionalTeacherTarget } from "./teacher-publication-dialog";
import "../exceptional-publication.css";
import WeeklyGapPanel from "./weekly-gap-panel";
import { missingTeacherLessons, teacherGapGroups, supervisorGapGroups, type TeacherGapClass, type ApprovalGap } from "../../lib/weekly-gap-report";

function AutumnWeekStatus({ arabic }: { arabic: boolean }) {
  return <article className="autumn-week-status" dir={arabic ? "rtl" : "ltr"} role="status">
    <div className="autumn-week-date">
      <span>{arabic ? "الأسبوع" : "Week"}</span>
      <strong>{arabic ? "١٢" : "12"}</strong>
    </div>
    <div className="autumn-week-copy">
      <h2>{arabic ? "إجازة الخريف" : "Autumn Break"}</h2>
      <p>{arabic ? "كتابة الخطط مغلقة لهذا الأسبوع." : "Plan writing is closed this week."}</p>
    </div>
    <span className="autumn-week-badge">{arabic ? "غير مطلوب" : "Not required"}</span>
  </article>;
}

type AccountRole = "Teacher" | "Admin";
type AccountStatus = "Not Registered" | "Pending" | "Active" | "Suspended" | "Rejected";
type DashboardSection = "overview" | "approvals" | "accounts" | "roles" | "plans" | "weeks" | "announcements" | "holidays" | "classes" | "activity" | "settings";

type AssignmentItem = {
  id?: string;
  subjectId: string;
  classId: string;
  label: string;
};

type ManagedAccount = {
  id: string;
  staffId: string;
  userId: string | null;
  requestId: string | null;
  name: string;
  username: string;
  role: AccountRole;
  status: AccountStatus;
  requested: string;
  department: string;
  administrativeRole: string | null;
  assignments: AssignmentItem[];
  assignmentSummary: string;
  lastAction: string;
};

type SubjectOption = {
  id: string;
  name_en: string;
  minimum_grade: number;
  maximum_grade: number;
};

type ClassOption = {
  id: string;
  grade: number;
  section: string;
};

type ManagedPlan = {
  id: string;
  weekId: string;
  classId: string;
  week: string;
  className: string;
  classTeacher: string;
  status: "draft" | "published" | "archived";
  manualPublicationOverride: boolean;
  entries: number;
  updated: string;
};

type TimetableRequirement = {
  classId: string;
  teacherId: string;
  department: string;
  subjectId: string;
  subjectName: string;
  dayOfWeek: number;
  periodNumber: number;
};

type PlanSubmissionSummary = {
  id: string;
  weeklyPlanId: string;
  teacherId: string;
  subjectId: string;
  subjectName: string;
  status: "draft" | "submitted" | "changes_requested" | "approved";
  reviewNote: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  updatedAt: string;
};

type PlanEntrySummary = {
  weeklyPlanId: string;
  teacherId: string;
  subjectId: string;
  dayOfWeek: number;
  periodNumber: number;
  hasContent: boolean;
  hasClasswork: boolean;
};

type SupervisorLink = { supervisorStaffId: string; teacherStaffId: string };
type PlanTrackingStatus = "not_started" | "draft" | "submitted" | "changes_requested" | "approved_waiting" | "published";

type PlanTrackingRow = {
  key: string;
  isPublished: boolean;
  classId: string;
  grade: number;
  section: string;
  teacher: ManagedAccount;
  supervisorName: string;
  department: string;
  subjects: string[];
  status: PlanTrackingStatus;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string;
  weekComplete: boolean;
  weeklyPlanId: string;
  hasContent: boolean;
  canPublishExceptionally: boolean;
  overrideAt: string | null;
  overrideBy: string | null;
};

type ClassCoverage = {
  classId: string;
  grade: number;
  section: string;
  plan: ManagedPlan | null;
  requiredTeachers: ManagedAccount[];
  completedTeachers: ManagedAccount[];
  missingTeachers: ManagedAccount[];
  publishedTeachers: ManagedAccount[];
  publicationState: "not_published" | "partially_published" | "fully_published";
  approvalState: ClassApprovalState;
  completionPercent: number;
  completedLessons: number;
  requiredLessons: number;
  departments: string[];
};

type AchievementReport = {
  weekNumber: number;
  weekRange: string;
  generatedAt: string;
  teachers: { id: string; name: string; completedClasses: string[]; sentWithGapsClasses: string[]; incompleteClasses: string[]; completed: number; total: number; percent: number; status: string }[];
  supervisors: { id: string; name: string; approved: number; total: number; percent: number | null; lastApproval: string }[];
};

type AcademicWeekOption = { id: string; week_number: number; label: string; starts_on: string; ends_on: string; is_current: boolean; teacher_entry_enabled: boolean; parent_portal_visible: boolean };
type SchoolHoliday = { id: string; week_id: string; day_of_week: number; title: string; note: string | null };
type EditableEntry = { id: string; day_of_week: number; period_number: number; course: string; classwork: string; homework: string; classeraNotes: string };
type EditablePlan = { id: string; className: string; week: string; entries: EditableEntry[] };

const holidayDays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const arabicDayNames = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"];

function localWeekVisibilityPreview(): AcademicWeekOption[] {
  return Array.from({ length: 17 }, (_, index) => {
    const start = new Date(Date.UTC(2026, 8, 6 + index * 7));
    const end = new Date(Date.UTC(2026, 8, 12 + index * 7));
    const dateValue = (value: Date) => value.toISOString().slice(0, 10);
    return {
      id: `local-preview-week-${index + 1}`,
      week_number: index + 1,
      label: `Week ${index + 1}`,
      starts_on: dateValue(start),
      ends_on: dateValue(end),
      is_current: index === 3,
      teacher_entry_enabled: index === 3,
      parent_portal_visible: index < 3,
    };
  });
}

function singleRelation<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function waitingDuration(value: string | null) {
  if (!value) return "—";
  const hours = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 3_600_000));
  if (hours < 1) return "Less than one hour";
  if (hours < 24) return `${hours} hours waiting`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} waiting`;
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("");
}

function hasCompletedTeachingWeek(planId: string | undefined, teacherId: string, requirements: TimetableRequirement[], entries: PlanEntrySummary[]) {
  if (!planId || requirements.length === 0) return false;
  const writtenSlots = new Set(entries
    .filter((entry) => entry.weeklyPlanId === planId && entry.teacherId === teacherId && entry.hasClasswork)
    .map((entry) => `${entry.dayOfWeek}:${entry.periodNumber}`));
  return requirements.every((requirement) => writtenSlots.has(`${requirement.dayOfWeek}:${requirement.periodNumber}`));
}

function completedLessonCount(planId: string | undefined, teacherId: string, requirements: TimetableRequirement[], entries: PlanEntrySummary[]) {
  if (!planId) return 0;
  const writtenSlots = new Set(entries
    .filter((entry) => entry.weeklyPlanId === planId && entry.teacherId === teacherId && entry.hasClasswork)
    .map((entry) => `${entry.dayOfWeek}:${entry.periodNumber}`));
  return requirements.filter((requirement) => writtenSlots.has(`${requirement.dayOfWeek}:${requirement.periodNumber}`)).length;
}

function lessonCompletionPercent(completed: number, total: number) {
  if (total <= 0 || completed <= 0) return 0;
  if (completed >= total) return 100;
  return Math.max(1, Math.min(99, Math.floor((completed / total) * 100)));
}

function WeekAccessSwitch({ checked, disabled, label, onChange, arabic }: {
  checked: boolean;
  disabled: boolean;
  label: string;
  onChange: (next: boolean) => void;
  arabic: boolean;
}) {
  const dragStartX = useRef<number | null>(null);
  const dragged = useRef(false);
  return <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    className={`super-week-toggle ${checked ? "is-on" : "is-off"}`}
    onPointerDown={(event) => { dragStartX.current = event.clientX; dragged.current = false; }}
    onPointerUp={(event) => {
      const startX = dragStartX.current;
      dragStartX.current = null;
      if (startX === null || Math.abs(event.clientX - startX) < 14) return;
      dragged.current = true;
      const next = event.clientX < startX;
      if (next !== checked) onChange(next);
    }}
    onPointerCancel={() => { dragStartX.current = null; }}
    onClick={() => {
      if (dragged.current) { dragged.current = false; return; }
      onChange(!checked);
    }}
  ><span className="super-week-toggle-track" aria-hidden="true"><i /></span><strong>{arabic ? checked ? "مفتوح" : "مغلق" : checked ? "On" : "Off"}</strong></button>;
}

export default function SuperAdminPage() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const [accounts, setAccounts] = useState<ManagedAccount[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [weeklyPlans, setWeeklyPlans] = useState<ManagedPlan[]>([]);
  const [timetableRequirements, setTimetableRequirements] = useState<TimetableRequirement[]>([]);
  const [planSubmissions, setPlanSubmissions] = useState<PlanSubmissionSummary[]>([]);
  const [planEntrySummaries, setPlanEntrySummaries] = useState<PlanEntrySummary[]>([]);
  const [supervisorLinks, setSupervisorLinks] = useState<SupervisorLink[]>([]);
  const [academicWeeks, setAcademicWeeks] = useState<AcademicWeekOption[]>([]);
  const [schoolHolidays, setSchoolHolidays] = useState<SchoolHoliday[]>([]);
  const [selectedPlanWeekId, setSelectedPlanWeekId] = useState("");
  const reportWeek = useRef("");
  const dashboardRequest = useRef(0);
  const dashboardDirectory = useRef<SchoolDashboardDirectory | null>(null);
  const [loadedReportWeek, setLoadedReportWeek] = useState("");
  const [planGradeFilter, setPlanGradeFilter] = useState("all");
  const [planSectionFilter, setPlanSectionFilter] = useState("all");
  const [planDepartmentFilter, setPlanDepartmentFilter] = useState("all");
  const [planPublicationFilter, setPlanPublicationFilter] = useState("all");
  const [planTrackingStatusFilter, setPlanTrackingStatusFilter] = useState("all");
  const [bulkPublishConfirmationOpen, setBulkPublishConfirmationOpen] = useState(false);
  const [bulkPublishCheckPending, setBulkPublishCheckPending] = useState(false);
  const [bulkPublishScope, setBulkPublishScope] = useState<{ weekId: string; label: string; targets: SchoolPublicationTarget[]; hidden: boolean } | null>(null);
  const [publicationNotice, setPublicationNotice] = useState<PublicationNotice | null>(null);
  const publicationInFlight = useRef(false);
  const [teacherPublicationOverrides, setTeacherPublicationOverrides] = useState<{ planId: string; teacherId: string; publishedAt: string; publishedBy: string }[]>([]);
  const [exceptionalTargets, setExceptionalTargets] = useState<ExceptionalTeacherTarget[] | null>(null);
  const [selectedHolidayWeekId, setSelectedHolidayWeekId] = useState("");
  const [holidayDraft, setHolidayDraft] = useState({ dayOfWeek: "0", title: "Official Holiday", note: "" });
  const [editingPlan, setEditingPlan] = useState<EditablePlan | null>(null);
  const [editorLoading, setEditorLoading] = useState(false);
  const [currentAdminId, setCurrentAdminId] = useState("");
  const [currentAdminName, setCurrentAdminName] = useState("Mohamed Farid");
  const [isFaridSuperAdmin, setIsFaridSuperAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All Roles");
  const [statusFilter, setStatusFilter] = useState("All Statuses");
  const [activeSection, setActiveSection] = useState<DashboardSection>("overview");
  const [reportPending, setReportPending] = useState(false);
  const [achievementReport, setAchievementReport] = useState<AchievementReport | null>(null);
  const [overviewGapView, setOverviewGapView] = useState<"teachers" | "supervisors" | null>(null);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [dashboardArabic, setDashboardArabic] = useState(false);
  const [reviewAccount, setReviewAccount] = useState<ManagedAccount | null>(null);
  const [assignmentDraft, setAssignmentDraft] = useState({ subjectId: "", classId: "" });
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [passwordResetMessage, setPasswordResetMessage] = useState("");
  const [passwordResetTone, setPasswordResetTone] = useState<"success" | "error" | "info">("info");
  const [ownPassword, setOwnPassword] = useState({ current: "", next: "", confirm: "" });
  const [ownPasswordMessage, setOwnPasswordMessage] = useState("");
  const [ownPasswordTone, setOwnPasswordTone] = useState<"success" | "error" | "info">("info");
  const [weeklyPlanCreationOpen, setWeeklyPlanCreationOpen] = useState(true);
  const [teacherPlanAccess, setTeacherPlanAccess] = useState<Record<string, boolean>>({});
  const [localPreview, setLocalPreview] = useState(false);

  const loadDashboard = useCallback(async (scope: "full" | "week" = "full") => {
    const request = ++dashboardRequest.current;
    const requestedWeekId = reportWeek.current;
    setLoading(true);
    setLoadedReportWeek("");
    setErrorMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        window.location.assign(`${basePath}/teachers/login/`);
        return;
      }

      const { data: ownerProfile, error: ownerError } = await supabase
        .from("profiles")
        .select("user_id, username, display_name, role, status")
        .eq("user_id", userData.user.id)
        .maybeSingle();

      if (ownerError || !ownerProfile || ownerProfile.role !== "super_admin" || ownerProfile.status !== "active") {
        await supabase.auth.signOut();
        window.location.assign(`${basePath}/teachers/login/`);
        return;
      }

      setCurrentAdminId(userData.user.id);
      setCurrentAdminName(ownerProfile.display_name || "Mohamed Farid");
      setIsFaridSuperAdmin(ownerProfile.username === "mohamed.farid");
      if (ownerProfile.username !== "mohamed.farid") setActiveSection((current) => current === "announcements" ? "overview" : current);

      // Only week navigation reuses account/configuration data. Reports and all
      // write actions keep the default full refresh. Auth/role checks always run.
      const directoryPromise = scope === "week" && dashboardDirectory.current?.userId === userData.user.id && Date.now() - dashboardDirectory.current.loadedAt < 60_000
        ? Promise.resolve(dashboardDirectory.current.results)
        : readSchoolDashboardDirectory(supabase);
      const weeksPromise = Promise.resolve(supabase.from("academic_weeks").select("id, week_number, label, starts_on, ends_on, is_current, teacher_entry_enabled, parent_portal_visible").order("week_number"));
      const scopedWeekPromise = weeksPromise.then(result => {
        if (result.error) throw result.error;
        const weeks = (result.data ?? []) as AcademicWeekOption[];
        return weeks.find(week => week.id === requestedWeekId)?.id || weeks.find(week => week.is_current)?.id || weeks[0]?.id || "";
      });
      const loadSubmissionRows = async () => {
        const weekId = await scopedWeekPromise;
        return readDashboardPages((from, to) => supabase.from("plan_submissions")
          .select("id, weekly_plan_id, teacher_id, subject_id, status, review_note, submitted_at, reviewed_at, updated_at, subjects(name_en), weekly_plans!inner(week_id)")
          .eq("weekly_plans.week_id", weekId).order("id").range(from, to));
      };
      const loadEntryRows = async () => {
        const weekId = await scopedWeekPromise;
        return readDashboardPages((from, to) => supabase.from("plan_entries")
          .select("id, weekly_plan_id, teacher_id, subject_id, day_of_week, period_number, classwork, homework, classera_notes, weekly_plans!inner(week_id)")
          .eq("weekly_plans.week_id", weekId).order("id").range(from, to));
      };
      const plansPromise = scopedWeekPromise.then(weekId => readDashboardPages((from, to) => supabase.from("weekly_plans")
        .select("id, class_id, week_id, class_teacher_name, status, manual_publication_override, updated_at, school_classes(grade, section), academic_weeks(week_number, label)")
        .eq("week_id", weekId).order("id").range(from, to)));
      const overridesPromise = scopedWeekPromise.then(weekId => readDashboardPages((from, to) => supabase.from("teacher_plan_publication_overrides")
        .select("weekly_plan_id,teacher_id,published_by,published_at,weekly_plans!inner(week_id)")
        .eq("weekly_plans.week_id", weekId).order("weekly_plan_id").order("teacher_id").range(from, to)));

      const [directoryResults, weeksResult, holidaysResult, planRows, submissionRows, entryRows, teacherOverrideRows] = await Promise.all([
        directoryPromise,
        weeksPromise,
        supabase.from("weekly_plan_holidays").select("id, week_id, day_of_week, title, note").order("day_of_week"),
        plansPromise,
        loadSubmissionRows(),
        loadEntryRows(),
        overridesPromise,
      ]);

      const scopedWeekId = await scopedWeekPromise;
      if (request !== dashboardRequest.current) return false;
      const [directoryResult, requestsResult, profilesResult, assignmentsResult, subjectsResult, classesResult, accessResult, teacherAccessResult, timetableResult, supervisorLinksResult] = directoryResults;
      const firstError = [...directoryResults.map(result => result.error), weeksResult.error, holidaysResult.error].find(Boolean);
      if (firstError) throw firstError;
      if (scope !== "week" || dashboardDirectory.current?.results !== directoryResults) {
        dashboardDirectory.current = { userId: userData.user.id, loadedAt: Date.now(), results: directoryResults };
      }

      const requestsByStaff = new Map<string, Record<string, unknown>>();
      for (const request of requestsResult.data ?? []) {
        const staffId = String(request.staff_id);
        if (!requestsByStaff.has(staffId)) requestsByStaff.set(staffId, request as Record<string, unknown>);
      }
      const profilesByStaff = new Map((profilesResult.data ?? []).filter((profile) => profile.staff_id).map((profile) => [String(profile.staff_id), profile]));
      const assignmentsByTeacher = new Map<string, AssignmentItem[]>();

      for (const assignment of assignmentsResult.data ?? []) {
        const schoolClass = singleRelation(assignment.school_classes as { grade: number; section: string } | { grade: number; section: string }[] | null);
        const subject = singleRelation(assignment.subjects as { name_en: string } | { name_en: string }[] | null);
        const teacherId = String(assignment.teacher_id);
        const teacherAssignments = assignmentsByTeacher.get(teacherId) ?? [];
        teacherAssignments.push({
          id: String(assignment.id),
          subjectId: String(assignment.subject_id),
          classId: String(assignment.class_id),
          label: `${subject?.name_en ?? "Subject"} · Grade ${schoolClass?.grade ?? "—"} ${schoolClass?.section ?? ""}`,
        });
        assignmentsByTeacher.set(teacherId, teacherAssignments);
      }

      const realAccounts: ManagedAccount[] = (directoryResult.data ?? []).map((staff) => {
        const staffId = String(staff.id);
        const profile = profilesByStaff.get(staffId);
        const request = requestsByStaff.get(staffId);
        const departmentRelation = singleRelation(staff.departments as { name_en: string } | { name_en: string }[] | null);
        const role: AccountRole = staff.account_kind === "admin" ? "Admin" : "Teacher";
        const userId = profile?.user_id ? String(profile.user_id) : request?.user_id ? String(request.user_id) : null;
        const assignmentItems = profile?.user_id ? assignmentsByTeacher.get(String(profile.user_id)) ?? [] : [];
        let status: AccountStatus = "Not Registered";
        if (profile) status = profile.status === "suspended" ? "Suspended" : "Active";
        else if (request?.status === "pending") status = "Pending";
        else if (request?.status === "rejected") status = "Rejected";

        const administrativeRole = staff.administrative_role ? String(staff.administrative_role) : null;
        const department = departmentRelation?.name_en ?? "School Administration";
        const assignmentSummary = role === "Admin"
          ? administrativeRole ?? department
          : assignmentItems.length > 0
            ? assignmentItems.map((item) => item.label).join(" | ")
            : status === "Active" || status === "Suspended" ? "No classes assigned yet" : "Assigned after account activation";

        const lastAction = status === "Pending" ? "Waiting for General Supervisor review"
          : status === "Rejected" ? `Rejected ${formatDate(request?.reviewed_at as string | null)}`
            : status === "Active" ? `Approved ${formatDate(profile?.approved_at)}`
              : status === "Suspended" ? `Suspended · updated ${formatDate(profile?.updated_at)}`
                : "No account request submitted";

        return {
          id: staffId,
          staffId,
          userId,
          requestId: request?.id ? String(request.id) : null,
          name: String(staff.full_name),
          username: profile?.username ? String(profile.username) : request?.username ? String(request.username) : "Not registered",
          role,
          status,
          requested: formatDate(request?.requested_at as string | null),
          department,
          administrativeRole,
          assignments: assignmentItems,
          assignmentSummary,
          lastAction,
        };
      });

      setTeacherPublicationOverrides(teacherOverrideRows.map((row) => ({ planId: String(row.weekly_plan_id), teacherId: String(row.teacher_id), publishedAt: String(row.published_at), publishedBy: String(row.published_by) })));
      setAccounts(realAccounts);
      const activeAccountsByUser = new Map(realAccounts.filter((account) => account.userId && account.status === "Active").map((account) => [account.userId as string, account]));
      setTimetableRequirements((timetableResult.data ?? []).flatMap((slot) => {
        const teacherId = slot.teacher_id ? String(slot.teacher_id) : "";
        const account = activeAccountsByUser.get(teacherId);
        const subject = singleRelation(slot.subjects as { name_en: string } | { name_en: string }[] | null);
        return teacherId && account ? [{ classId: String(slot.class_id), teacherId, department: account.department, subjectId: String(slot.subject_id), subjectName: subject?.name_en ?? "Subject", dayOfWeek: Number(slot.day_of_week), periodNumber: Number(slot.period_number) }] : [];
      }));
      setPlanSubmissions(submissionRows.map((submission) => ({
        id: String(submission.id),
        weeklyPlanId: String(submission.weekly_plan_id),
        teacherId: String(submission.teacher_id),
        subjectId: String(submission.subject_id),
        subjectName: singleRelation(submission.subjects as { name_en: string } | { name_en: string }[] | null)?.name_en ?? "Subject",
        status: submission.status as PlanSubmissionSummary["status"],
        reviewNote: String(submission.review_note ?? ""),
        submittedAt: submission.submitted_at ? String(submission.submitted_at) : null,
        reviewedAt: submission.reviewed_at ? String(submission.reviewed_at) : null,
        updatedAt: String(submission.updated_at),
      })));
      setPlanEntrySummaries(entryRows.map((entry) => ({
        weeklyPlanId: String(entry.weekly_plan_id), teacherId: String(entry.teacher_id), subjectId: String(entry.subject_id),
        dayOfWeek: Number(entry.day_of_week), periodNumber: Number(entry.period_number),
        hasContent: [entry.classwork, entry.homework, entry.classera_notes].some((value) => String(value ?? "").trim().length > 0),
        hasClasswork: String(entry.classwork ?? "").trim().length > 0,
      })));
      setSupervisorLinks((supervisorLinksResult.data ?? []).map((link) => ({ supervisorStaffId: String(link.supervisor_staff_id), teacherStaffId: String(link.teacher_staff_id) })));
      setWeeklyPlanCreationOpen(accessResult.data?.is_open ?? true);
      setTeacherPlanAccess(Object.fromEntries((teacherAccessResult.data ?? []).map((row) => [String(row.teacher_id), Boolean(row.is_open)])));
      setSubjects((subjectsResult.data ?? []) as SubjectOption[]);
      const timetabledClassIds = new Set((timetableResult.data ?? []).map((slot) => String(slot.class_id)));
      setClasses(((classesResult.data ?? []) as ClassOption[]).filter((schoolClass) => timetabledClassIds.has(String(schoolClass.id))));
      const loadedWeeks = (weeksResult.data ?? []) as AcademicWeekOption[];
      setAcademicWeeks(loadedWeeks);
      setSchoolHolidays((holidaysResult.data ?? []) as SchoolHoliday[]);
      reportWeek.current = scopedWeekId;
      setSelectedPlanWeekId(reportWeek.current);
      setSelectedHolidayWeekId((value) => value || loadedWeeks.find((week) => week.is_current)?.id || loadedWeeks[0]?.id || "");
      // These complete lesson rows are already needed for achievement. Reuse
      // them instead of running a nested count for every historical plan.
      const entryCounts = new Map<string, number>();
      for (const entry of entryRows) entryCounts.set(String(entry.weekly_plan_id), (entryCounts.get(String(entry.weekly_plan_id)) ?? 0) + 1);
      setWeeklyPlans(planRows.map((plan) => {
        const schoolClass = singleRelation(plan.school_classes as { grade: number; section: string } | { grade: number; section: string }[] | null);
        const week = singleRelation(plan.academic_weeks as { week_number: number; label: string } | { week_number: number; label: string }[] | null);
        return {
          id: String(plan.id),
          weekId: String(plan.week_id),
          classId: String(plan.class_id),
          week: week?.label ?? `Week ${week?.week_number ?? "—"}`,
          className: `Grade ${schoolClass?.grade ?? "—"} ${schoolClass?.section ?? ""}`,
          classTeacher: String(plan.class_teacher_name),
          status: plan.status as ManagedPlan["status"],
          manualPublicationOverride: Boolean(plan.manual_publication_override),
          entries: entryCounts.get(String(plan.id)) ?? 0,
          updated: formatDate(plan.updated_at),
        };
      }));
      setLoadedReportWeek(scopedWeekId);
      return true;
    } catch (error) {
      if (request !== dashboardRequest.current) return false;
      setErrorMessage(error instanceof Error ? error.message : error && typeof error === "object" && "message" in error ? String(error.message) : "The real school account directory could not be loaded.");
      return false;
    } finally {
      if (request === dashboardRequest.current) setLoading(false);
    }
  }, [basePath]);

  const selectPlanWeek = (weekId: string) => {
    if (reportWeek.current === weekId) return;
    reportWeek.current = weekId;
    setSelectedPlanWeekId(weekId);
    setPlanSubmissions([]);
    setPlanEntrySummaries([]);
    setLoadedReportWeek("");
    setOverviewGapView(null);
    if (!localPreview) void loadDashboard("week");
  };

  useEffect(() => {
    queueMicrotask(() => setDashboardArabic(window.localStorage.getItem("andalus-language") === "ar"));
    const previewMode = ["localhost", "127.0.0.1"].includes(window.location.hostname)
      ? new URLSearchParams(window.location.search).get("preview") : null;
    if (previewMode === "overview" || previewMode === "report") {
      queueMicrotask(() => {
        const weeks = localWeekVisibilityPreview();
        setLocalPreview(true);
        setActiveSection("overview");
        setAcademicWeeks(weeks);
        setSelectedPlanWeekId(weeks[3].id);
        setLoadedReportWeek(weeks[3].id);
        setLoading(false);
        if (previewMode === "report") setAchievementReport({
          weekNumber: 4, weekRange: "٢٧ سبتمبر - ٣ أكتوبر ٢٠٢٦", generatedAt: "٢٨ سبتمبر ٢٠٢٦، ٨:٣٠ م",
          teachers: [
            { id: "preview-1", name: "محمد فريد", completedClasses: ["4A", "4B"], sentWithGapsClasses: ["5A"], incompleteClasses: [], completed: 2, total: 3, percent: 67, status: "مكتمل جزئيًا" },
            { id: "preview-2", name: "مؤمن الحداد", completedClasses: ["3A", "3B"], sentWithGapsClasses: [], incompleteClasses: [], completed: 2, total: 2, percent: 100, status: "مكتمل" },
            { id: "preview-3", name: "معلم تجريبي", completedClasses: [], sentWithGapsClasses: [], incompleteClasses: ["6A"], completed: 0, total: 1, percent: 0, status: "لم يكتمل" },
          ],
          supervisors: [{ id: "preview-4", name: "محمود حلمي", approved: 4, total: 5, percent: 80, lastApproval: "٢٨/٩/٢٠٢٦، ٧:٤٥ م" }],
        });
      });
      return;
    }
    const previewRequested = ["localhost", "127.0.0.1"].includes(window.location.hostname)
      && new URLSearchParams(window.location.search).get("preview") === "week-visibility";
    if (previewRequested) {
      queueMicrotask(() => {
        setLocalPreview(true);
        setActiveSection("weeks");
        setAcademicWeeks(localWeekVisibilityPreview());
        setLoading(false);
      });
      return;
    }
    const requestedSection = new URLSearchParams(window.location.search).get("section") as DashboardSection | null;
    const allowedSections: DashboardSection[] = ["overview", "approvals", "accounts", "roles", "plans", "weeks", "announcements", "holidays", "classes", "activity", "settings"];
    if (requestedSection && allowedSections.includes(requestedSection)) queueMicrotask(() => setActiveSection(requestedSection));
    const timer = window.setTimeout(() => { void loadDashboard(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDashboard]);

  const openAccount = (account: ManagedAccount) => {
    setErrorMessage("");
    setSuccessMessage("");
    setReviewAccount({ ...account, assignments: account.assignments.map((assignment) => ({ ...assignment })) });
    setTemporaryPassword("");
    setPasswordResetMessage("");
    const firstClass = classes[0];
    const firstSubject = subjects.find((subject) => firstClass && firstClass.grade >= subject.minimum_grade && firstClass.grade <= subject.maximum_grade) ?? subjects[0];
    setAssignmentDraft({ classId: firstClass?.id ?? "", subjectId: firstSubject?.id ?? "" });
  };

  const resetAccountPassword = async () => {
    if (!reviewAccount?.userId) return;
    if (temporaryPassword.length < 8) {
      setPasswordResetTone("error");
      setPasswordResetMessage("Use a temporary password with at least 8 characters.");
      return;
    }
    setBusy(true);
    setErrorMessage("");
    setSuccessMessage("");
    setPasswordResetTone("info");
    setPasswordResetMessage("Updating the staff password securely…");
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.functions.invoke("reset-staff-password", {
        body: { targetUserId: reviewAccount.userId, password: temporaryPassword },
      });
      if (error) throw error;
      setTemporaryPassword("");
      setPasswordResetTone("success");
      setPasswordResetMessage("Temporary password updated successfully. Share it privately with the staff member.");
      setSuccessMessage(`A temporary password was set for ${reviewAccount.name}. Share it privately with the staff member.`);
    } catch (error) {
      const response = (error as { context?: Response }).context;
      const detail = response ? await response.json().catch(() => null) : null;
      const text = detail && typeof detail.error === "string" ? detail.error : error instanceof Error ? error.message : "The password could not be reset.";
      setPasswordResetTone("error");
      setPasswordResetMessage(text);
      setErrorMessage(text);
    } finally {
      setBusy(false);
    }
  };

  const addAssignment = async () => {
    if (!reviewAccount?.userId || !currentAdminId || !assignmentDraft.classId || !assignmentDraft.subjectId) return;
    const schoolClass = classes.find((item) => item.id === assignmentDraft.classId);
    const subject = subjects.find((item) => item.id === assignmentDraft.subjectId);
    if (!schoolClass || !subject) return;
    if (schoolClass.grade < subject.minimum_grade || schoolClass.grade > subject.maximum_grade) {
      setErrorMessage(`${subject.name_en} is not available for Grade ${schoolClass.grade}.`);
      return;
    }
    if (reviewAccount.assignments.some((item) => item.classId === schoolClass.id && item.subjectId === subject.id)) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase.from("teacher_assignments").insert({
        teacher_id: reviewAccount.userId,
        class_id: schoolClass.id,
        subject_id: subject.id,
        assigned_by: currentAdminId,
      }).select("id").single();
      if (error) throw error;
      const savedAssignment = { id: String(data.id), classId: schoolClass.id, subjectId: subject.id, label: `${subject.name_en} · Grade ${schoolClass.grade} ${schoolClass.section}` };
      setReviewAccount({ ...reviewAccount, assignments: [...reviewAccount.assignments, savedAssignment] });
      setSuccessMessage(`${savedAssignment.label} saved immediately.`);
      await loadDashboard();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The teacher assignment could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const removeAssignment = async (index: number) => {
    if (!reviewAccount) return;
    const assignment = reviewAccount.assignments[index];
    if (!assignment) return;
    setBusy(true);
    setErrorMessage("");
    try {
      if (assignment.id) {
        const supabase = getSupabaseBrowserClient();
        const { error } = await supabase.from("teacher_assignments").delete().eq("id", assignment.id);
        if (error) throw error;
      }
      setReviewAccount({ ...reviewAccount, assignments: reviewAccount.assignments.filter((_, itemIndex) => itemIndex !== index) });
      setSuccessMessage(`${assignment.label} removed immediately.`);
      await loadDashboard();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The teacher assignment could not be removed.");
    } finally {
      setBusy(false);
    }
  };

  const filteredAccounts = useMemo(() => accounts.filter((account) => {
    const haystack = `${account.name} ${account.username} ${account.department} ${account.assignmentSummary}`.toLowerCase();
    return haystack.includes(search.toLowerCase())
      && (roleFilter === "All Roles" || account.role === roleFilter)
      && (statusFilter === "All Statuses" || account.status === statusFilter);
  }), [accounts, search, roleFilter, statusFilter]);

  const pendingCount = accounts.filter((account) => account.status === "Pending").length;
  const activeCount = accounts.filter((account) => account.status === "Active").length;
  const notRegisteredCount = accounts.filter((account) => account.status === "Not Registered").length;
  const adminCount = accounts.filter((account) => account.role === "Admin" && account.status === "Active").length;
  const tableAccounts = activeSection === "approvals"
    ? filteredAccounts.filter((account) => account.status === "Pending" || account.status === "Rejected")
    : filteredAccounts;
  const sectionCopy: Record<DashboardSection, { kicker: string; title: string; description: string }> = {
    overview: { kicker: "General Supervision", title: "School dashboard", description: "A clear snapshot of the selected week and the actions that need your attention." },
    approvals: { kicker: "General Supervision", title: "Account Approvals", description: "Review new teacher and administrator account requests." },
    accounts: { kicker: "Live school directory", title: "All Accounts", description: "Real teachers and administrators loaded securely from the school database." },
    roles: { kicker: "Access control", title: "Roles & Permissions", description: "See exactly what each school role is allowed to manage." },
    plans: { kicker: "Weekly-plan control", title: "Manage Public Plans", description: "Review and control the real weekly plans stored in the school database." },
    weeks: { kicker: "Academic-week access", title: "Week Visibility Control", description: "Choose which weeks teachers can edit and which published weeks families can see." },
    announcements: { kicker: "Class communication", title: "Weekly plan announcements", description: "Write a class-specific announcement above the family weekly plan." },
    holidays: { kicker: "School calendar", title: "School-wide Holidays", description: "Mark a day as an official holiday for every class in one school week." },
    classes: { kicker: "School structure", title: "Classes & Subjects", description: "Live classes and weekly-plan subjects available for teacher assignments." },
    activity: { kicker: "Account history", title: "Activity Log", description: "Recent account registration, approval and access activity." },
    settings: { kicker: "Platform status", title: "System Settings", description: "Review the active platform configuration and connected services." },
  };
  const currentSection = dashboardArabic && activeSection === "overview"
    ? { kicker: "لوحة الإدارة العليا", title: "الرئيسية", description: "نظرة واضحة على إنجاز الأسبوع المحدد والإجراءات التي تحتاج متابعتك." }
    : dashboardArabic && activeSection === "weeks"
      ? { kicker: "إدارة الأسابيع الدراسية", title: "التحكم في فتح وإظهار الأسابيع", description: "حدد الأسابيع المتاحة للمعلمين، والأسابيع التي يمكن لأولياء الأمور مشاهدتها." }
      : sectionCopy[activeSection];

  const openSection = (section: DashboardSection) => {
    setActiveSection(section);
    setMobileNavigationOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.set("section", section);
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    setSearch("");
    setRoleFilter("All Roles");
    setStatusFilter("All Statuses");
    setErrorMessage("");
    setSuccessMessage("");
  };

  const selectedPlanWeek = academicWeeks.find((week) => week.id === selectedPlanWeekId) ?? null;
  const selectedAutumnBreak = isAutumnBreakWeek(selectedPlanWeek);
  const reportReady = !loading && loadedReportWeek === selectedPlanWeekId;
  const reportLoadingMessage = dashboardArabic
    ? loading ? "جارٍ تحميل الأسبوع…" : "تعذر التحقق من بيانات الأسبوع."
    : loading ? "Loading this week…" : "This week's data could not be verified.";
  const effectiveTimetableRequirements = useMemo(() => {
    const weekRequirements = timetableRequirements.filter((requirement) => !isOctoberExam(selectedPlanWeek?.week_number, requirement.periodNumber, requirement.dayOfWeek, classes.find((item) => item.id === requirement.classId)?.grade)).map((requirement) => {
      const schoolClass = classes.find((candidate) => candidate.id === requirement.classId);
      const previousPosition = gradeEightHistoricalCounterpart(schoolClass?.grade ?? 0, schoolClass?.section ?? "", selectedPlanWeek?.week_number ?? 7, requirement.dayOfWeek, requirement.periodNumber);
      const previous = previousPosition && timetableRequirements.find((candidate) => candidate.classId === requirement.classId && candidate.dayOfWeek === previousPosition[0] && candidate.periodNumber === previousPosition[1]);
      return previous ? { ...requirement, subjectId: previous.subjectId, subjectName: previous.subjectName, department: previous.department } : requirement;
    });
    if (!selectedPlanWeek || selectedPlanWeek.week_number >= 5) return weekRequirements;
    const gradeFiveB = classes.find((schoolClass) => schoolClass.grade === 5 && schoolClass.section === "B");
    if (!gradeFiveB) return weekRequirements;
    const sundaySix = timetableRequirements.find((requirement) => requirement.classId === gradeFiveB.id && requirement.dayOfWeek === 0 && requirement.periodNumber === 6);
    const tuesdayOne = timetableRequirements.find((requirement) => requirement.classId === gradeFiveB.id && requirement.dayOfWeek === 2 && requirement.periodNumber === 1);
    if (!sundaySix || !tuesdayOne) return weekRequirements;
    return weekRequirements.map((requirement) => {
      const historicalSubject = requirement === sundaySix ? tuesdayOne : requirement === tuesdayOne ? sundaySix : null;
      return historicalSubject ? { ...requirement, teacherId: historicalSubject.teacherId, subjectId: historicalSubject.subjectId, subjectName: historicalSubject.subjectName, department: historicalSubject.department } : requirement;
    });
  }, [classes, selectedPlanWeek, timetableRequirements]);
  const planDepartments = useMemo(() => Array.from(new Set(effectiveTimetableRequirements.map((requirement) => requirement.department))).sort(), [effectiveTimetableRequirements]);
  const weeklyClassCoverage = useMemo<ClassCoverage[]>(() => {
    const plansByClass = new Map(weeklyPlans.filter((plan) => plan.weekId === selectedPlanWeekId).map((plan) => [plan.classId, plan]));
    const accountsByUser = new Map(accounts.filter((account) => account.userId).map((account) => [account.userId as string, account]));
    return classes.map((schoolClass) => {
      const holidayDays = new Set(schoolHolidays.filter((holiday) => holiday.week_id === selectedPlanWeekId).map((holiday) => holiday.day_of_week));
      const requirements = effectiveTimetableRequirements.filter((requirement) => requirement.classId === schoolClass.id && !holidayDays.has(requirement.dayOfWeek));
      const requiredTeacherIds = Array.from(new Set(requirements.map((requirement) => requirement.teacherId)));
      const plan = plansByClass.get(schoolClass.id) ?? null;
      const meaningfulEntryKeys = new Set(planEntrySummaries
        .filter((entry) => entry.weeklyPlanId === plan?.id && entry.hasContent)
        .map((entry) => `${entry.teacherId}:${entry.subjectId}`));
      const submittedTeacherIds = new Set(planSubmissions
        .filter((submission) => submission.weeklyPlanId === plan?.id && (submission.status === "submitted" || submission.status === "approved"))
        .map((submission) => submission.teacherId));
      const completedTeacherIds = new Set(requiredTeacherIds.filter((teacherId) => submittedTeacherIds.has(teacherId)
        && hasCompletedTeachingWeek(plan?.id, teacherId, requirements.filter((requirement) => requirement.teacherId === teacherId), planEntrySummaries)));
      const completedLessons = requirements.reduce((total, requirement) => total + (submittedTeacherIds.has(requirement.teacherId)
        ? completedLessonCount(plan?.id, requirement.teacherId, [requirement], planEntrySummaries) : 0), 0);
      const publishedTeacherIds = new Set(plan?.status === "published"
        ? planSubmissions
          .filter((submission) => submission.weeklyPlanId === plan.id && (submission.status === "approved" || plan.manualPublicationOverride && submission.status === "submitted" || teacherPublicationOverrides.some((exception) => exception.planId === plan.id && exception.teacherId === submission.teacherId)) && meaningfulEntryKeys.has(`${submission.teacherId}:${submission.subjectId}`))
          .map((submission) => submission.teacherId)
        : []);
      const requiredTeachers = requiredTeacherIds.flatMap((teacherId) => accountsByUser.get(teacherId) ? [accountsByUser.get(teacherId) as ManagedAccount] : []);
      const completedTeachers = requiredTeachers.filter((teacher) => teacher.userId && completedTeacherIds.has(teacher.userId));
      const missingTeachers = requiredTeachers.filter((teacher) => !teacher.userId || !completedTeacherIds.has(teacher.userId));
      const publishedTeachers = requiredTeachers.filter((teacher) => teacher.userId && publishedTeacherIds.has(teacher.userId));
      const publicationState: ClassCoverage["publicationState"] = publishedTeachers.length === 0
        ? "not_published"
        : publishedTeachers.length === requiredTeachers.length && requiredTeachers.length > 0
          ? "fully_published"
          : "partially_published";
      return {
        classId: schoolClass.id,
        grade: schoolClass.grade,
        section: schoolClass.section,
        plan,
        requiredTeachers,
        completedTeachers,
        missingTeachers,
        publishedTeachers,
        publicationState,
        approvalState: classApprovalState(plan?.id, requirements, planSubmissions),
        completionPercent: lessonCompletionPercent(completedLessons, requirements.length),
        completedLessons,
        requiredLessons: requirements.length,
        departments: Array.from(new Set(requirements.map((requirement) => requirement.department))).sort(),
      };
    }).sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section));
  }, [accounts, classes, effectiveTimetableRequirements, planEntrySummaries, planSubmissions, schoolHolidays, selectedPlanWeekId, teacherPublicationOverrides, weeklyPlans]);
  const planTrackingRows = useMemo<PlanTrackingRow[]>(() => {
    const accountsByUser = new Map(accounts.filter((account) => account.userId).map((account) => [account.userId as string, account]));
    const accountsByStaff = new Map(accounts.map((account) => [account.staffId, account]));
    const planByClass = new Map(weeklyPlans.filter((plan) => plan.weekId === selectedPlanWeekId).map((plan) => [plan.classId, plan]));
    const classById = new Map(classes.map((schoolClass) => [schoolClass.id, schoolClass]));
    const supervisorNamesByTeacherStaff = new Map<string, string[]>();
    supervisorLinks.forEach((link) => {
      const supervisor = accountsByStaff.get(link.supervisorStaffId);
      if (!supervisor) return;
      const names = supervisorNamesByTeacherStaff.get(link.teacherStaffId) ?? [];
      if (!names.includes(supervisor.name)) names.push(supervisor.name);
      supervisorNamesByTeacherStaff.set(link.teacherStaffId, names);
    });

    const teacherClassRequirements = new Map<string, TimetableRequirement[]>();
    const holidayDaysForTracking = new Set(schoolHolidays.filter((holiday) => holiday.week_id === selectedPlanWeekId).map((holiday) => holiday.day_of_week));
    effectiveTimetableRequirements.filter((requirement) => !holidayDaysForTracking.has(requirement.dayOfWeek)).forEach((requirement) => {
      const key = `${requirement.classId}:${requirement.teacherId}`;
      const rows = teacherClassRequirements.get(key) ?? [];
      rows.push(requirement);
      teacherClassRequirements.set(key, rows);
    });

    return Array.from(teacherClassRequirements.entries()).flatMap(([key, requirements]) => {
      const first = requirements[0];
      const teacher = accountsByUser.get(first.teacherId);
      const schoolClass = classById.get(first.classId);
      if (!teacher || !schoolClass) return [];
      const plan = planByClass.get(first.classId) ?? null;
      const submissions = planSubmissions.filter((submission) => submission.weeklyPlanId === plan?.id && submission.teacherId === first.teacherId);
      const meaningfulSubjectIds = new Set(planEntrySummaries
        .filter((entry) => entry.weeklyPlanId === plan?.id && entry.teacherId === first.teacherId && entry.hasContent)
        .map((entry) => entry.subjectId));
      const meaningfulSubmissions = submissions.filter((submission) => meaningfulSubjectIds.has(submission.subjectId));
      const latestSubmission = submissions.slice().sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())[0];
      const holidayDays = new Set(schoolHolidays.filter((holiday) => holiday.week_id === selectedPlanWeekId).map((holiday) => holiday.day_of_week));
      const weekComplete = hasCompletedTeachingWeek(plan?.id, first.teacherId, requirements.filter((requirement) => !holidayDays.has(requirement.dayOfWeek)), planEntrySummaries);
      let status: PlanTrackingStatus = "not_started";
      if (meaningfulSubmissions.some((submission) => submission.status === "changes_requested")) status = "changes_requested";
      else if (meaningfulSubmissions.some((submission) => submission.status === "submitted")) status = "submitted";
      else if (meaningfulSubmissions.some((submission) => submission.status === "draft")) status = "draft";
      else if (meaningfulSubmissions.some((submission) => submission.status === "approved")) status = plan?.status === "published" ? "published" : "approved_waiting";
      const exception = teacherPublicationOverrides.find((item) => item.planId === plan?.id && item.teacherId === first.teacherId);
      if (exception) status = plan?.status === "published" ? "published" : "approved_waiting";
      const submittedDates = submissions.map((submission) => submission.submittedAt).filter((value): value is string => Boolean(value)).sort();
      const reviewedDates = submissions.map((submission) => submission.reviewedAt).filter((value): value is string => Boolean(value)).sort();
      return [{
        key,
        isPublished: plan?.status === "published" && meaningfulSubmissions.some(submission => submission.status === "approved" || (plan.manualPublicationOverride || Boolean(exception)) && submission.status === "submitted"),
        classId: first.classId,
        grade: schoolClass.grade,
        section: schoolClass.section,
        teacher,
        supervisorName: teacher.role === "Admin" ? "Automatic approval (supervisor plan)" : (supervisorNamesByTeacherStaff.get(teacher.staffId) ?? []).join(" + ") || "Not assigned",
        department: teacher.department,
        subjects: Array.from(new Set([...requirements.map((requirement) => requirement.subjectName), ...submissions.map((submission) => submission.subjectName)])).sort(),
        status,
        submittedAt: submittedDates.at(-1) ?? null,
        reviewedAt: reviewedDates.at(-1) ?? null,
        reviewNote: latestSubmission?.reviewNote ?? "",
        weekComplete, weeklyPlanId: plan?.id ?? "", hasContent: meaningfulSubjectIds.size > 0, canPublishExceptionally: meaningfulSubmissions.length > 0 && meaningfulSubmissions.every((submission) => ["submitted", "approved"].includes(submission.status)), overrideAt: exception?.publishedAt ?? null, overrideBy: exception?.publishedBy ?? null,
      }];
    }).sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section) || a.teacher.name.localeCompare(b.teacher.name));
  }, [accounts, classes, effectiveTimetableRequirements, planEntrySummaries, planSubmissions, schoolHolidays, selectedPlanWeekId, supervisorLinks, teacherPublicationOverrides, weeklyPlans]);
  const filteredPlanTrackingRows = useMemo(() => planTrackingRows.filter((row) => (
    (planGradeFilter === "all" || String(row.grade) === planGradeFilter)
    && (planSectionFilter === "all" || row.section === planSectionFilter)
    && (planDepartmentFilter === "all" || row.department === planDepartmentFilter)
    && (planTrackingStatusFilter === "all" || row.status === planTrackingStatusFilter)
  )), [planDepartmentFilter, planGradeFilter, planSectionFilter, planTrackingRows, planTrackingStatusFilter]);
  const trackingStatusCounts = useMemo(() => planTrackingRows.reduce<Record<PlanTrackingStatus, number>>((counts, row) => ({ ...counts, [row.status]: counts[row.status] + 1 }), {
    not_started: 0, draft: 0, submitted: 0, changes_requested: 0, approved_waiting: 0, published: 0,
  }), [planTrackingRows]);
  const overviewTeacherGaps = useMemo<TeacherGapClass[]>(() => planTrackingRows.flatMap((row) => {
    const planId = row.weeklyPlanId;
    const closedDays = new Set(schoolHolidays.filter((holiday) => holiday.week_id === selectedPlanWeekId).map((holiday) => holiday.day_of_week));
    const requirements = effectiveTimetableRequirements.filter((requirement) => requirement.classId === row.classId && requirement.teacherId === row.teacher.userId && !closedDays.has(requirement.dayOfWeek));
    const entries = planEntrySummaries.filter((entry) => entry.weeklyPlanId === planId && entry.teacherId === row.teacher.userId);
    const submissions = planSubmissions.filter((submission) => submission.weeklyPlanId === planId && submission.teacherId === row.teacher.userId);
    const missing = missingTeacherLessons(requirements, entries, submissions);
    return missing.length ? [{ key: row.key, teacherId: row.teacher.userId ?? row.teacher.staffId, teacherName: row.teacher.name, grade: row.grade, section: row.section, completed: requirements.length - missing.length, total: requirements.length, missing }] : [];
  }), [effectiveTimetableRequirements, planEntrySummaries, planSubmissions, planTrackingRows, schoolHolidays, selectedPlanWeekId]);
  const overviewSupervisorGaps = planTrackingRows.filter((row) => row.status === "submitted");
  const teacherGapReport = teacherGapGroups(overviewTeacherGaps, dashboardArabic);
  const pendingApprovalRows: ApprovalGap[] = overviewSupervisorGaps.flatMap((row) => {
    const pending = planSubmissions.filter((submission) => submission.weeklyPlanId === row.weeklyPlanId && submission.teacherId === row.teacher.userId && submission.status === "submitted");
    const supervisorIds = new Set(supervisorLinks.filter((link) => link.teacherStaffId === row.teacher.staffId).map((link) => link.supervisorStaffId));
    const supervisors = accounts.filter((account) => supervisorIds.has(account.staffId));
    const dates = pending.map((submission) => submission.submittedAt).filter((date): date is string => Boolean(date)).sort();
    return (supervisors.length ? supervisors : [{ staffId: "unassigned", name: dashboardArabic ? "لم يُحدد مشرف" : "Supervisor not assigned" }]).map((supervisor) => ({ key: row.key, supervisorId: supervisor.staffId, supervisorName: supervisor.name, teacherName: row.teacher.name, grade: row.grade, section: row.section, subjects: Array.from(new Set(pending.map((submission) => submission.subjectName))).sort(), submittedAt: dates[0] ?? null }));
  });
  const supervisorGapReport = supervisorGapGroups(pendingApprovalRows, dashboardArabic);
  const filteredClassCoverage = useMemo(() => weeklyClassCoverage.filter((coverage) => {
    const published = coverage.publicationState !== "not_published";
    return (planGradeFilter === "all" || String(coverage.grade) === planGradeFilter)
      && (planSectionFilter === "all" || coverage.section === planSectionFilter)
      && (planDepartmentFilter === "all" || coverage.departments.includes(planDepartmentFilter))
      && (planPublicationFilter === "all"
        || (planPublicationFilter === "fully_published" && coverage.publicationState === "fully_published")
        || (planPublicationFilter === "partially_published" && coverage.publicationState === "partially_published")
        || (planPublicationFilter === "unpublished" && !published));
  }), [planDepartmentFilter, planGradeFilter, planPublicationFilter, planSectionFilter, weeklyClassCoverage]);
  const fullyPublishedClassCount = weeklyClassCoverage.filter((coverage) => coverage.publicationState === "fully_published").length;
  const partiallyPublishedClassCount = weeklyClassCoverage.filter((coverage) => coverage.publicationState === "partially_published").length;
  const unpublishedClassCount = weeklyClassCoverage.filter((coverage) => coverage.publicationState === "not_published").length;
  const publicationSummary = schoolPublicationSummary(weeklyPlans, classes.map(schoolClass => schoolClass.id), selectedPlanWeekId);
  const publishedClassPlanCount = publicationSummary.published;
  const parentVisibleClassPlanCount = selectedPlanWeek?.parent_portal_visible ? publishedClassPlanCount : 0;
  const fullyCompletedClassCount = weeklyClassCoverage.filter((coverage) => coverage.completionPercent === 100).length;
  const requiredLessonCount = weeklyClassCoverage.reduce((total, coverage) => total + coverage.requiredLessons, 0);
  const completedLessonTotal = weeklyClassCoverage.reduce((total, coverage) => total + coverage.completedLessons, 0);
  const schoolWeeklyCompletionPercent = lessonCompletionPercent(completedLessonTotal, requiredLessonCount);
  const schoolWeeklyPublicationPercent = publicationSummary.percent;

  const exceptionalTeacherCandidates = planTrackingRows.filter((row) => row.weeklyPlanId && row.hasContent && !row.overrideAt && row.canPublishExceptionally && row.status === "submitted");
  const teacherExceptionTarget = (row: PlanTrackingRow): ExceptionalTeacherTarget => ({
    planId: row.weeklyPlanId, teacherId: row.teacher.userId as string, teacherName: row.teacher.name,
    className: `Grade ${row.grade} · ${row.section}`, weekId: selectedPlanWeekId, weekLabel: selectedPlanWeek?.label ?? "Selected week",
    stage: row.status.replaceAll("_", " "), lessonCount: planEntrySummaries.filter((entry) => entry.weeklyPlanId === row.weeklyPlanId && entry.teacherId === row.teacher.userId && entry.hasContent).length,
  });
  const confirmTeacherExceptionalPublication = async () => {
    if (!exceptionalTargets?.length || loading || loadedReportWeek !== selectedPlanWeekId) return;
    const confirmedTargets = exceptionalTargets;
    setBusy(true); setErrorMessage(""); setSuccessMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const result = confirmedTargets.length === 1
        ? await supabase.rpc("publish_teacher_plan_exceptionally", { target_plan_id: confirmedTargets[0].planId, target_teacher_id: confirmedTargets[0].teacherId })
        : await supabase.rpc("publish_week_teacher_plans_exceptionally", { target_week_id: confirmedTargets[0].weekId, targets: confirmedTargets.map((target) => ({ plan_id: target.planId, teacher_id: target.teacherId })) });
      if (result.error) throw result.error;
      const count = confirmedTargets.length === 1 ? Number(Boolean(result.data)) : Number(result.data ?? 0);
      setExceptionalTargets(null);
      await loadDashboard();
      setSuccessMessage(dashboardArabic ? `تم نشر ${count} خطة استثنائيًا بواسطة المشرف العام مع الحفاظ على قرارات المشرفين. تظهر لأولياء الأمور عندما يكون الأسبوع ظاهرًا.` : `${count} teacher plan(s) published exceptionally by the General Supervisor. Supervisor decisions were preserved. Families can view them when the week is visible.`);
    } catch (error) {
      setErrorMessage(error && typeof error === "object" && "message" in error ? String(error.message) : dashboardArabic ? "تعذر النشر الاستثنائي. لم يتم حفظ نشر جزئي للمجموعة." : "Exceptional publication failed. No partial batch was saved.");
    } finally { setBusy(false); }
  };

  const bulkPublishCandidates = useMemo(() => {
    const holidayDays = new Set(schoolHolidays.filter(holiday => holiday.week_id === selectedPlanWeekId).map(holiday => holiday.day_of_week));
    const classesByPlan = new Map(weeklyPlans.filter(plan => plan.weekId === selectedPlanWeekId).map(plan => [plan.id, plan.classId]));
    const requiredSlots = new Set(effectiveTimetableRequirements.filter(requirement => !holidayDays.has(requirement.dayOfWeek)).map(requirement => `${requirement.classId}:${requirement.teacherId}:${requirement.subjectId}:${requirement.dayOfWeek}:${requirement.periodNumber}`));
    const eligibleEntries = planEntrySummaries.filter(entry => requiredSlots.has(`${classesByPlan.get(entry.weeklyPlanId)}:${entry.teacherId}:${entry.subjectId}:${entry.dayOfWeek}:${entry.periodNumber}`));
    return schoolPublicationCandidates(weeklyPlans, selectedPlanWeekId, eligibleEntries, planSubmissions, teacherPublicationOverrides);
  }, [weeklyPlans, selectedPlanWeekId, planEntrySummaries, planSubmissions, teacherPublicationOverrides, schoolHolidays, effectiveTimetableRequirements]);
  useEffect(() => {
    if (!bulkPublishCheckPending || loading || loadedReportWeek !== selectedPlanWeekId || !selectedPlanWeek) return;
    const timer = window.setTimeout(() => {
      setBulkPublishCheckPending(false);
      if (!bulkPublishCandidates.length) {
        setPublicationNotice({ tone: "info", title: dashboardArabic ? "حالة نشر الخطط" : "Plan publication status", message: publishedClassPlanCount > 0
          ? (dashboardArabic ? "الخطط المتاحة للنشر منشورة بالفعل، ولا توجد خطط جديدة جاهزة للنشر. الخطط غير المرسلة أو المُعادة للتعديل لا يشملها النشر." : "Available plans are already published. No new plans are ready to publish. Drafts and returned plans are not included.")
          : (dashboardArabic ? "لا توجد خطط مرسلة وجاهزة للنشر لهذا الأسبوع." : "No submitted plans are ready to publish for this week.") });
        return;
      }
      setBulkPublishScope({ weekId: selectedPlanWeek.id, label: selectedPlanWeek.label, hidden: !selectedPlanWeek.parent_portal_visible, targets: bulkPublishCandidates.map(plan => ({ id: plan.id, label: plan.className })) });
      setBulkPublishConfirmationOpen(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [bulkPublishCheckPending, loading, loadedReportWeek, selectedPlanWeekId, selectedPlanWeek, bulkPublishCandidates, dashboardArabic, publishedClassPlanCount]);
  const requestSchoolPublication = async () => {
    if (busy || loading || bulkPublishCheckPending || !selectedPlanWeekId) return;
    setBulkPublishCheckPending(true);
    // Re-read the dashboard first so a late submission is included even without a manual refresh.
    if (!await loadDashboard()) {
      setBulkPublishCheckPending(false);
      setPublicationNotice({ tone: "error", title: dashboardArabic ? "تعذر فحص الخطط" : "Could not check plans", message: dashboardArabic ? "تعذر تحديث البيانات. لم يتم تنفيذ أي نشر؛ حاول مرة أخرى." : "The latest data could not be loaded. No publication was attempted; please retry." });
    }
  };
  const holidaysForSelectedWeek = useMemo(() => schoolHolidays.filter((holiday) => holiday.week_id === selectedHolidayWeekId), [schoolHolidays, selectedHolidayWeekId]);

  useEffect(() => {
    if (!reportPending || loading || loadedReportWeek !== selectedPlanWeekId || !selectedPlanWeek) return;
    const rowsByTeacher = new Map<string, PlanTrackingRow[]>();
    planTrackingRows.forEach((row) => {
      const rows = rowsByTeacher.get(row.teacher.staffId) ?? [];
      rows.push(row);
      rowsByTeacher.set(row.teacher.staffId, rows);
    });
    const coverageByClass = new Map(weeklyClassCoverage.map((coverage) => [coverage.classId, coverage]));
    const isCompleted = (row: PlanTrackingRow) => Boolean(coverageByClass.get(row.classId)?.completedTeachers.some((teacher) => teacher.userId === row.teacher.userId));
    const hasSentAllClassSubjects = (row: PlanTrackingRow) => {
      const planId = coverageByClass.get(row.classId)?.plan?.id;
      if (!planId || !row.teacher.userId) return false;
      const holidayDays = new Set(schoolHolidays.filter((holiday) => holiday.week_id === selectedPlanWeekId).map((holiday) => holiday.day_of_week));
      const subjectIds = new Set(effectiveTimetableRequirements
        .filter((requirement) => requirement.classId === row.classId && requirement.teacherId === row.teacher.userId && !holidayDays.has(requirement.dayOfWeek))
        .map((requirement) => requirement.subjectId));
      return subjectIds.size > 0 && [...subjectIds].every((subjectId) => planSubmissions.some((submission) =>
        submission.weeklyPlanId === planId && submission.teacherId === row.teacher.userId && submission.subjectId === subjectId
        && (submission.status === "submitted" || submission.status === "approved")));
    };
    const teachers = Array.from(rowsByTeacher.entries()).map(([id, rows]) => {
      const completed = rows.filter(isCompleted).length;
      const total = rows.length;
      const sentWithGapsRows = rows.filter((row) => !isCompleted(row) && hasSentAllClassSubjects(row));
      const sentWithGapsKeys = new Set(sentWithGapsRows.map((row) => row.key));
      const lessonProgress = rows.reduce((progress, row) => {
        const holidayDays = new Set(schoolHolidays.filter((holiday) => holiday.week_id === selectedPlanWeekId).map((holiday) => holiday.day_of_week));
        const requirements = effectiveTimetableRequirements.filter((requirement) => requirement.classId === row.classId && requirement.teacherId === row.teacher.userId && !holidayDays.has(requirement.dayOfWeek));
        const planId = coverageByClass.get(row.classId)?.plan?.id;
        const sent = planSubmissions.some((submission) => submission.weeklyPlanId === planId && submission.teacherId === row.teacher.userId && (submission.status === "submitted" || submission.status === "approved"));
        return { completed: progress.completed + (sent ? completedLessonCount(planId, row.teacher.userId ?? "", requirements, planEntrySummaries) : 0), total: progress.total + requirements.length };
      }, { completed: 0, total: 0 });
      const percent = lessonCompletionPercent(lessonProgress.completed, lessonProgress.total);
      return {
        id, name: rows[0].teacher.name,
        completedClasses: rows.filter(isCompleted).map((row) => `${row.grade}${row.section}`),
        sentWithGapsClasses: sentWithGapsRows.map((row) => `${row.grade}${row.section}`),
        incompleteClasses: rows.filter((row) => !isCompleted(row) && !sentWithGapsKeys.has(row.key)).map((row) => `${row.grade}${row.section}`),
        completed, total, percent,
        status: percent === 100 ? "مكتمل" : percent > 0 || sentWithGapsRows.length > 0 ? "مكتمل جزئيًا" : "لم يكتمل",
      };
    }).sort((a, b) => a.name.localeCompare(b.name, "ar"));
    const planIdByClass = new Map(weeklyClassCoverage.flatMap((coverage) => coverage.plan ? [[coverage.classId, coverage.plan.id] as const] : []));
    const subjectIdsByTeacherClass = new Map<string, Set<string>>();
    effectiveTimetableRequirements.forEach((requirement) => {
      const key = `${requirement.classId}:${requirement.teacherId}`;
      const subjectIds = subjectIdsByTeacherClass.get(key) ?? new Set<string>();
      subjectIds.add(requirement.subjectId);
      subjectIdsByTeacherClass.set(key, subjectIds);
    });
    const supervisorIds = new Set(supervisorLinks.map((link) => link.supervisorStaffId));
    const supervisors = accounts.filter((account) => supervisorIds.has(account.staffId)).map((supervisor) => {
      const linkedTeacherIds = new Set(supervisorLinks.filter((link) => link.supervisorStaffId === supervisor.staffId).map((link) => link.teacherStaffId));
      const linkedRows = planTrackingRows.filter((row) => linkedTeacherIds.has(row.teacher.staffId));
      const progress = supervisorReportProgress(linkedRows.flatMap((row) => row.teacher.userId ? [{
        classId: row.classId,
        teacherId: row.teacher.userId,
        subjectIds: [...(subjectIdsByTeacherClass.get(row.key) ?? [])],
      }] : []), planIdByClass, planSubmissions);
      return {
        id: supervisor.staffId, name: supervisor.name,
        approved: progress.approved, total: progress.total, percent: progress.percent,
        lastApproval: progress.lastApproval ? new Intl.DateTimeFormat("ar-SA", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(new Date(progress.lastApproval)) : "—",
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
    const timer = window.setTimeout(() => {
      setAchievementReport({
        weekNumber: selectedPlanWeek.week_number,
        weekRange: formatAcademicWeekRange(selectedPlanWeek, "ar-EG"),
        generatedAt: new Intl.DateTimeFormat("ar-SA", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(new Date()),
        teachers, supervisors,
      });
      setReportPending(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [accounts, effectiveTimetableRequirements, loading, loadedReportWeek, planEntrySummaries, planSubmissions, planTrackingRows, reportPending, schoolHolidays, selectedPlanWeek, selectedPlanWeekId, supervisorLinks, weeklyClassCoverage]);

  const openAchievementReport = async () => {
    if (!selectedPlanWeekId) return;
    setReportPending(true);
    const loaded = await loadDashboard();
    if (!loaded) setReportPending(false);
  };

  const changeOwnPassword = async () => {
    const arabicUi = typeof window !== "undefined" && window.localStorage.getItem("andalus-language") === "ar";
    setOwnPasswordMessage("");
    if (!ownPassword.current) {
      setOwnPasswordTone("error");
      setOwnPasswordMessage(arabicUi ? "أدخل كلمة المرور الحالية." : "Enter your current password.");
      return;
    }
    if (ownPassword.next.length < 8) {
      setOwnPasswordTone("error");
      setOwnPasswordMessage(arabicUi ? "يجب ألا تقل كلمة المرور الجديدة عن 8 أحرف." : "The new password must contain at least 8 characters.");
      return;
    }
    if (ownPassword.next !== ownPassword.confirm) {
      setOwnPasswordTone("error");
      setOwnPasswordMessage(arabicUi ? "كلمة المرور الجديدة وتأكيدها غير متطابقين." : "The new password and confirmation do not match.");
      return;
    }
    setBusy(true);
    setOwnPasswordTone("info");
    setOwnPasswordMessage(arabicUi ? "جارٍ تحديث كلمة المرور بأمان…" : "Updating your password securely…");
    try {
      const { error } = await getSupabaseBrowserClient().auth.updateUser({ password: ownPassword.next, current_password: ownPassword.current });
      if (error) throw error;
      setOwnPassword({ current: "", next: "", confirm: "" });
      setOwnPasswordTone("success");
      setOwnPasswordMessage(arabicUi ? "تم تغيير كلمة مرور حساب المشرف العام بنجاح." : "Your General Supervisor password was changed successfully.");
    } catch (error) {
      setOwnPasswordTone("error");
      setOwnPasswordMessage(error instanceof Error ? (arabicUi ? `تعذر تغيير كلمة المرور: ${error.message}` : error.message) : (arabicUi ? "تعذر تغيير كلمة المرور." : "Your password could not be changed."));
    } finally {
      setBusy(false);
    }
  };

  const publishAllSchoolPlans = async () => {
    if (!bulkPublishScope || bulkPublishScope.weekId !== selectedPlanWeekId || publicationInFlight.current) return;
    const scope = bulkPublishScope;
    publicationInFlight.current = true;
    setBulkPublishConfirmationOpen(false);
    setBusy(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const result = await publishSchoolTargets(scope.targets, scope.weekId, async id => {
        const response = await supabase.rpc("set_weekly_plan_publication_override", { target_plan_id: id, should_publish: true });
        return !response.error && response.data === true;
      }, async id => {
        const response = await supabase.from("weekly_plans").select("week_id,status,manual_publication_override").eq("id", id).single();
        if (response.error) throw response.error;
        return response.data ? { weekId: String(response.data.week_id), status: String(response.data.status), manualPublicationOverride: Boolean(response.data.manual_publication_override) } : null;
      });
      const refreshed = await loadDashboard();
      const hasProblems = result.failed.length > 0 || result.uncertain.length > 0;
      const count = result.published.length;
      const message = dashboardArabic
        ? `تم التأكد من نشر ${count} خطة فصل في ${scope.label}. ${scope.hidden ? "الأسبوع مخفي عن ولي الأمر؛ سيظهر المحتوى عند إظهاره." : "الخطط متاحة لولي الأمر حسب إعداد إظهار الأسبوع."} قرارات المشرفين ونواقص المعلمين لم تتغير.`
        : `${count} class plan(s) confirmed published in ${scope.label}. ${scope.hidden ? "The week is hidden from families; content appears when visibility is enabled." : "Plans are available to families according to week visibility."} Supervisor decisions and teacher gaps were preserved.`;
      setPublicationNotice({ tone: hasProblems ? "error" : "success", title: dashboardArabic ? hasProblems ? "نتيجة النشر — تحتاج مراجعة" : "تم نشر الخطط بنجاح" : hasProblems ? "Publication needs attention" : "Plans published successfully", message,
        details: [
          ...result.failed.map(label => dashboardArabic ? `تعذر نشر: ${label}` : `Could not publish: ${label}`),
          ...result.uncertain.map(label => dashboardArabic ? `تعذر التأكد من النشر: ${label}. حدّث البيانات قبل إعادة المحاولة.` : `Could not verify publication: ${label}. Refresh before retrying.`),
          ...(!refreshed ? [dashboardArabic ? "تم فحص الحفظ، لكن تعذر تحديث عرض اللوحة. حدّث الصفحة." : "Saved state was checked, but the dashboard could not refresh. Reload the page."] : []),
        ] });
      if (!hasProblems) setSuccessMessage(message);
    } catch {
      setPublicationNotice({ tone: "error", title: dashboardArabic ? "تعذر تأكيد النشر" : "Publication could not be confirmed", message: dashboardArabic ? "راجع حالة الخطط بعد تحديث الصفحة قبل إعادة المحاولة. لم يتم تغيير قرارات المشرفين." : "Refresh the plans before retrying. Supervisor decisions were not changed." });
    } finally {
      setBusy(false);
      publicationInFlight.current = false;
    }
  };

  const reviewRequest = async (status: "approved" | "rejected") => {
    if (!reviewAccount?.requestId || !currentAdminId) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.from("registration_requests").update({
        status,
        reviewed_by: currentAdminId,
        reviewed_at: new Date().toISOString(),
        review_note: status === "rejected" ? "Rejected by General Supervisor" : null,
      }).eq("id", reviewAccount.requestId);
      if (error) throw error;
      setReviewAccount(null);
      setSuccessMessage(status === "approved" ? "Account approved and activated successfully." : "Account request rejected.");
      await loadDashboard();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The account request could not be updated.");
    } finally {
      setBusy(false);
    }
  };

  const toggleAccountStatus = async () => {
    if (!reviewAccount?.userId) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const nextStatus = reviewAccount.status === "Suspended" ? "active" : "suspended";
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.from("profiles").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("user_id", reviewAccount.userId);
      if (error) throw error;
      setReviewAccount(null);
      setSuccessMessage(nextStatus === "active" ? "Account reactivated successfully." : "Account suspended successfully.");
      await loadDashboard();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The account status could not be changed.");
    } finally {
      setBusy(false);
    }
  };

  const setPlanPublicationOverride = async (plan: ManagedPlan, shouldPublish: boolean) => {
    setBusy(true);
    setErrorMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase.rpc("set_weekly_plan_publication_override", {
        target_plan_id: plan.id,
        should_publish: shouldPublish,
      });
      if (error) throw error;
      if (!data) throw new Error("The publication override was not applied.");
      setSuccessMessage(shouldPublish
        ? `${plan.className} was published by General Supervisor override.`
        : `${plan.className} returned to the normal supervisor approval workflow.`);
      await loadDashboard();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The publication override could not be updated.");
    } finally {
      setBusy(false);
    }
  };

  const removeWeeklyPlan = async (plan: ManagedPlan) => {
    const arabicUi = typeof window !== "undefined" && window.localStorage.getItem("andalus-language") === "ar";
    const confirmed = window.confirm(
      arabicUi
        ? `حذف ${plan.className} — ${plan.week} نهائيًا؟\n\nسيؤدي ذلك إلى حذف الخطة وإدخالات الحصص والاختبارات والملاحظات وطلبات المراجعة لهذا الفصل والأسبوع. لن تتأثر حسابات الموظفين أو التكليفات أو جدول الحصص.`
        : `Permanently delete ${plan.className} — ${plan.week}?\n\nThis removes the plan, lesson entries, quizzes, notes, and review submissions for this class and week. Staff accounts, assignments, and the timetable will not be affected.`,
    );
    if (!confirmed) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.from("weekly_plans").delete().eq("id", plan.id);
      if (error) throw error;
      setSuccessMessage("Weekly plan deleted successfully.");
      await loadDashboard();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The weekly plan could not be deleted.");
    } finally {
      setBusy(false);
    }
  };

  const updateWeeklyPlanAccess = async (isOpen: boolean) => {
    setBusy(true);
    try {
      const { error } = await getSupabaseBrowserClient().from("weekly_plan_access_control").upsert({ id: 1, is_open: isOpen, updated_by: currentAdminId, updated_at: new Date().toISOString() });
      if (error) throw error;
      setWeeklyPlanCreationOpen(isOpen);
      setSuccessMessage(isOpen ? "Weekly plan creation is now open for teachers." : "Weekly plan creation is now closed for teachers.");
    } catch (error) { setErrorMessage(error instanceof Error ? error.message : "The weekly-plan access setting could not be saved."); }
    finally { setBusy(false); }
  };

  const updateTeacherPlanAccess = async (teacherId: string, isOpen: boolean) => {
    setBusy(true);
    try {
      const { error } = await getSupabaseBrowserClient().from("weekly_plan_teacher_access").upsert({ teacher_id: teacherId, is_open: isOpen, updated_by: currentAdminId, updated_at: new Date().toISOString() });
      if (error) throw error;
      setTeacherPlanAccess((current) => ({ ...current, [teacherId]: isOpen }));
      setSuccessMessage("Teacher weekly-plan access updated.");
    } catch (error) { setErrorMessage(error instanceof Error ? error.message : "The teacher access setting could not be saved."); }
    finally { setBusy(false); }
  };

  const updateAcademicWeekVisibility = async (weekId: string, field: "teacher_entry_enabled" | "parent_portal_visible", value: boolean) => {
    if (isAutumnBreakWeek(academicWeeks.find((week) => week.id === weekId))) return;
    setBusy(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      if (localPreview) {
        setAcademicWeeks((current) => current.map((week) => week.id === weekId ? { ...week, [field]: value } : week));
        setSuccessMessage("Local preview only — no school data was changed.");
        return;
      }
      const { data: savedWeek, error } = await getSupabaseBrowserClient().from("academic_weeks")
        .update({ [field]: value })
        .eq("id", weekId)
        .select("id, teacher_entry_enabled, parent_portal_visible")
        .single();
      if (error) throw error;
      if (!savedWeek || savedWeek[field] !== value) throw new Error("The saved week setting could not be verified. Please refresh and try again.");
      setAcademicWeeks((current) => current.map((week) => week.id === weekId ? { ...week, teacher_entry_enabled: savedWeek.teacher_entry_enabled, parent_portal_visible: savedWeek.parent_portal_visible } : week));
      const week = academicWeeks.find((item) => item.id === weekId);
      const weekName = `Week ${week?.week_number ?? ""}`.trim();
      setSuccessMessage(field === "teacher_entry_enabled"
        ? `${weekName} is now ${value ? "open" : "closed"} for teacher entry. Existing work was not changed.`
        : `${weekName} is now ${value ? "visible" : "hidden"} on the parent portal. Publication data was not changed.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The academic-week visibility setting could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const openPlanEditor = async (plan: ManagedPlan) => {
    setEditorLoading(true); setErrorMessage("");
    try {
      const { data, error } = await getSupabaseBrowserClient().from("weekly_plans")
        .select("id, plan_entries(id, day_of_week, period_number, classwork, homework, classera_notes, subjects(parent_plan_name))")
        .eq("id", plan.id).maybeSingle();
      if (error || !data) throw error ?? new Error("Weekly plan could not be found.");
      const rawEntries = (data.plan_entries ?? []) as unknown as { id: string; day_of_week: number; period_number: number; classwork: string; homework: string; classera_notes: string; subjects: { parent_plan_name: string } | { parent_plan_name: string }[] | null }[];
      setEditingPlan({ id: plan.id, className: plan.className, week: plan.week, entries: rawEntries.sort((a, b) => a.day_of_week - b.day_of_week || a.period_number - b.period_number).map((entry) => ({ id: entry.id, day_of_week: entry.day_of_week, period_number: entry.period_number, course: singleRelation(entry.subjects)?.parent_plan_name ?? "Subject", classwork: entry.classwork ?? "", homework: entry.homework ?? "", classeraNotes: entry.classera_notes ?? "" })) });
    } catch (error) { setErrorMessage(error instanceof Error ? error.message : "The plan editor could not be opened."); }
    finally { setEditorLoading(false); }
  };

  const savePlanEdits = async () => {
    if (!editingPlan) return;
    setBusy(true); setErrorMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      const results = await Promise.all(editingPlan.entries.map((entry) => supabase.from("plan_entries").update({ classwork: entry.classwork, homework: entry.homework, classera_notes: entry.classeraNotes, updated_at: new Date().toISOString() }).eq("id", entry.id)));
      const failed = results.find((result) => result.error)?.error;
      if (failed) throw failed;
      setEditingPlan(null); setSuccessMessage("The weekly plan was updated. Its publication status remains governed by the supervisor approval workflow.");
      await loadDashboard();
    } catch (error) { setErrorMessage(error instanceof Error ? error.message : "The weekly-plan changes could not be saved."); }
    finally { setBusy(false); }
  };

  const saveHoliday = async () => {
    if (!currentAdminId || !selectedHolidayWeekId) return;
    setBusy(true); setErrorMessage("");
    try {
      const { error } = await getSupabaseBrowserClient().from("weekly_plan_holidays").upsert({ week_id: selectedHolidayWeekId, day_of_week: Number(holidayDraft.dayOfWeek), title: holidayDraft.title.trim() || "Official Holiday", note: holidayDraft.note.trim() || null, created_by: currentAdminId }, { onConflict: "week_id,day_of_week" });
      if (error) throw error;
      setSuccessMessage("The school-wide holiday is now active for every class in this week.");
      await loadDashboard();
    } catch (error) { setErrorMessage(error instanceof Error ? error.message : "The holiday could not be saved."); }
    finally { setBusy(false); }
  };

  const deleteHoliday = async (holidayId: string) => {
    const arabicUi = typeof window !== "undefined" && window.localStorage.getItem("andalus-language") === "ar";
    if (!window.confirm(arabicUi ? "إزالة هذه الإجازة العامة؟ سيظل محتوى المعلمين محفوظًا." : "Remove this school-wide holiday? Existing teacher content will remain saved.")) return;
    setBusy(true); setErrorMessage("");
    try {
      const { error } = await getSupabaseBrowserClient().from("weekly_plan_holidays").delete().eq("id", holidayId);
      if (error) throw error;
      setSuccessMessage("The holiday was removed. Teacher content was not deleted."); await loadDashboard();
    } catch (error) { setErrorMessage(error instanceof Error ? error.message : "The holiday could not be removed."); }
    finally { setBusy(false); }
  };

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setErrorMessage("");
    try {
      const { error } = await getSupabaseBrowserClient().auth.signOut({ scope: "local" });
      if (error) throw error;
      window.location.replace(`${basePath}/teachers/login/`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : dashboardArabic ? "تعذر تسجيل الخروج. حاول مرة أخرى." : "Could not sign out. Please try again.");
      setSigningOut(false);
    }
  };

  const selectedClass = classes.find((item) => item.id === assignmentDraft.classId);
  const compatibleSubjects = subjects.filter((subject) => !selectedClass || (selectedClass.grade >= subject.minimum_grade && selectedClass.grade <= subject.maximum_grade));

  return (
    <main className="teacher-portal super-admin-portal">
      <aside className="teacher-sidebar super-admin-sidebar">
        <div className="teacher-brand"><img src={`${basePath}/school-logo.png`} alt="AlAndalus Private Schools" /><div><strong>ALANDALUS</strong><span>General Supervisor Control Center</span></div></div>
        <div className="teacher-school-year"><span>Academic year</span><strong>2026–2027</strong></div>
        <nav className="teacher-nav" aria-label="General supervisor navigation">
          <p>General Supervision</p>
          <button className={activeSection === "overview" ? "active" : ""} onClick={() => openSection("overview")}><span className="teacher-nav-icon">⌂</span>{dashboardArabic ? "الرئيسية" : "Dashboard"}</button>
          <button className={activeSection === "approvals" ? "active" : ""} onClick={() => openSection("approvals")}><span className="teacher-nav-icon">AP</span>Account Approvals<small>{pendingCount}</small></button>
          <button className={activeSection === "accounts" ? "active" : ""} onClick={() => openSection("accounts")}><span className="teacher-nav-icon">AC</span>All Accounts</button>
          <button className={activeSection === "roles" ? "active" : ""} onClick={() => openSection("roles")}><span className="teacher-nav-icon">RL</span>Roles & Permissions</button>
          <button className={activeSection === "plans" ? "active" : ""} onClick={() => openSection("plans")}><span className="teacher-nav-icon">WP</span>Manage Public Plans</button>
          <button className={activeSection === "weeks" ? "active" : ""} onClick={() => openSection("weeks")}><span className="teacher-nav-icon">WK</span>{dashboardArabic ? "إظهار الأسابيع" : "Week Visibility"}</button>
          {isFaridSuperAdmin && <button className={activeSection === "announcements" ? "active" : ""} onClick={() => openSection("announcements")}><span className="teacher-nav-icon">AN</span>{dashboardArabic ? "الإعلانات" : "Announcements"}</button>}
          <button className={activeSection === "holidays" ? "active" : ""} onClick={() => openSection("holidays")}><span className="teacher-nav-icon">HD</span>School Holidays</button>
          <p>School System</p>
          <button className={activeSection === "classes" ? "active" : ""} onClick={() => openSection("classes")}><span className="teacher-nav-icon">CL</span>Classes & Subjects</button>
          <button className={activeSection === "activity" ? "active" : ""} onClick={() => openSection("activity")}><span className="teacher-nav-icon">LG</span>Activity Log</button>
          <button className={activeSection === "settings" ? "active" : ""} onClick={() => openSection("settings")}><span className="teacher-nav-icon">ST</span>System Settings</button>
        </nav>
        <div className="super-admin-permission-card"><span>SA</span><div><strong>Primary authority</strong><p>Approve accounts and control every school workspace.</p></div></div>
        <div className="teacher-sidebar-profile"><span className="teacher-avatar super-admin-avatar">MF</span><div><strong>{currentAdminName}</strong><small>General Supervisor</small></div><button aria-label="Open profile menu">•••</button></div>
      </aside>

      <div className={`teacher-mobile-menu super-admin-mobile-menu ${mobileNavigationOpen ? "is-open" : ""}`} aria-hidden={!mobileNavigationOpen}>
        <button type="button" className="teacher-mobile-menu-backdrop" aria-label="Close navigation" onClick={() => setMobileNavigationOpen(false)} />
        <aside className="teacher-mobile-menu-panel">
          <div className="teacher-mobile-menu-heading"><div className="teacher-brand"><img src={`${basePath}/school-logo.png`} alt="" /><div><strong>ALANDALUS</strong><span>General Supervisor</span></div></div><button type="button" aria-label="Close navigation" onClick={() => setMobileNavigationOpen(false)}>×</button></div>
          <nav className="teacher-nav" aria-label="Mobile General supervisor navigation">
            <p>General Supervision</p>
            <button className={activeSection === "overview" ? "active" : ""} onClick={() => openSection("overview")}><span className="teacher-nav-icon">⌂</span>{dashboardArabic ? "الرئيسية" : "Dashboard"}</button>
            <button className={activeSection === "approvals" ? "active" : ""} onClick={() => openSection("approvals")}><span className="teacher-nav-icon">AP</span>Account Approvals<small>{pendingCount}</small></button>
            <button className={activeSection === "accounts" ? "active" : ""} onClick={() => openSection("accounts")}><span className="teacher-nav-icon">AC</span>All Accounts</button>
            <button className={activeSection === "roles" ? "active" : ""} onClick={() => openSection("roles")}><span className="teacher-nav-icon">RL</span>Roles & Permissions</button>
            <button className={activeSection === "plans" ? "active" : ""} onClick={() => openSection("plans")}><span className="teacher-nav-icon">WP</span>Manage Public Plans</button>
            <button className={activeSection === "weeks" ? "active" : ""} onClick={() => openSection("weeks")}><span className="teacher-nav-icon">WK</span>{dashboardArabic ? "إظهار الأسابيع" : "Week Visibility"}</button>
            {isFaridSuperAdmin && <button className={activeSection === "announcements" ? "active" : ""} onClick={() => openSection("announcements")}><span className="teacher-nav-icon">AN</span>{dashboardArabic ? "الإعلانات" : "Announcements"}</button>}
            <button className={activeSection === "holidays" ? "active" : ""} onClick={() => openSection("holidays")}><span className="teacher-nav-icon">HD</span>School Holidays</button>
            <p>School System</p>
            <button className={activeSection === "classes" ? "active" : ""} onClick={() => openSection("classes")}><span className="teacher-nav-icon">CL</span>Classes & Subjects</button>
            <button className={activeSection === "activity" ? "active" : ""} onClick={() => openSection("activity")}><span className="teacher-nav-icon">LG</span>Activity Log</button>
            <button className={activeSection === "settings" ? "active" : ""} onClick={() => openSection("settings")}><span className="teacher-nav-icon">ST</span>System Settings</button>
          </nav>
        </aside>
      </div>

      <section className="teacher-main">
        <header className="teacher-topbar"><div className="teacher-mobile-brand"><button type="button" className="teacher-mobile-menu-button" aria-label="Open navigation" onClick={() => setMobileNavigationOpen(true)}>☰</button><img src={`${basePath}/school-logo.png`} alt="" /><strong>General Supervisor</strong></div><label className="teacher-search"><span>⌕</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search real staff names or assignments" /></label><div className="teacher-top-actions"><span className="teacher-sync"><i /> Supabase connected</span><button className="teacher-icon-button super-settings-shortcut" type="button" aria-label={dashboardArabic ? "الإعدادات" : "Settings"} title={dashboardArabic ? "الإعدادات" : "Settings"} onClick={() => openSection("settings")}>⚙</button><button className="teacher-icon-button" aria-label="Notifications">◇<b>{pendingCount}</b></button><button className="teacher-profile-chip"><span className="teacher-avatar super-admin-avatar">MF</span><span><strong>{currentAdminName}</strong><small>General Supervisor</small></span></button></div></header>

        <div className="teacher-content super-admin-content">
          <div className="teacher-page-heading"><div><p className="teacher-kicker">{currentSection.kicker}</p><h1>{currentSection.title}</h1><span>{currentSection.description}</span></div>{activeSection !== "plans" && activeSection !== "overview" && <button type="button" className="teacher-primary-button super-admin-plans-link" onClick={() => openSection("plans")}>{dashboardArabic ? "إدارة الخطط المنشورة" : "Manage public weekly plans"} <span>→</span></button>}</div>

          {errorMessage && <p className="super-admin-live-message error" role="alert">{errorMessage}</p>}
          {successMessage && <p className="super-admin-live-message success" role="status">{successMessage}</p>}

          {activeSection === "overview" && <div className="super-overview" dir={dashboardArabic ? "rtl" : "ltr"}>
            <section className="super-overview-hero">
              <div><span>{dashboardArabic ? "متابعة حية للمدرسة" : "Live school overview"}</span><h2>{dashboardArabic ? "كل ما تحتاج متابعته، في مكان واحد" : "Everything that needs your attention"}</h2><p>{dashboardArabic ? "اختر الأسبوع لعرض إنجاز المعلمين، اعتماد المشرفين، وحالة النشر دون تغيير أي خطة." : "Choose a week to see teacher completion, supervisor approvals and publication status without changing any plan."}</p></div>
              <label>{dashboardArabic ? "الأسبوع الدراسي" : "School week"}<select value={selectedPlanWeekId} disabled={loading || busy} onChange={(event) => selectPlanWeek(event.target.value)}>{academicWeeks.map((week) => <option key={week.id} value={week.id}>{formatStaffWeekOption(week, dashboardArabic, dashboardArabic ? undefined : week.label)}</option>)}</select></label>
            </section>
            {selectedAutumnBreak ? <AutumnWeekStatus arabic={dashboardArabic} /> : <>
            <section className="super-overview-stats" aria-label="Weekly school progress" aria-busy={loading}>
              <article><span>{dashboardArabic ? "إنجاز المعلمين" : "Teacher completion"}</span><strong>{reportReady ? `${schoolWeeklyCompletionPercent}%` : "—"}</strong><p>{reportReady ? <>{completedLessonTotal} / {requiredLessonCount} {dashboardArabic ? "حصة مكتملة في الفصول المكلفين بها" : "assigned lessons with Classwork"}</> : reportLoadingMessage}</p><i style={{ width: reportReady ? `${schoolWeeklyCompletionPercent}%` : "0%" }} />{reportReady && overviewTeacherGaps.length > 0 && <button type="button" className="super-overview-gap-button" onClick={() => setOverviewGapView(overviewGapView === "teachers" ? null : "teachers")}>{dashboardArabic ? "عرض نواقص المعلمين" : "View teacher gaps"}</button>}</article>
              <article><span>{dashboardArabic ? "بانتظار المشرف" : "Waiting for supervisor"}</span><strong>{reportReady ? trackingStatusCounts.submitted : "—"}</strong><p>{reportReady ? dashboardArabic ? "خطة مرسلة تحتاج مراجعة" : "submitted plans need review" : reportLoadingMessage}</p>{reportReady && overviewSupervisorGaps.length > 0 && <button type="button" className="super-overview-gap-button" onClick={() => setOverviewGapView(overviewGapView === "supervisors" ? null : "supervisors")}>{dashboardArabic ? "عرض الاعتمادات الناقصة" : "View pending approvals"}</button>}</article>
              <article><span>{dashboardArabic ? "خطط الفصول المنشورة" : "Published class plans"}</span><strong>{reportReady ? publishedClassPlanCount : "—"}<small> / {weeklyClassCoverage.length}</small></strong><p>{reportReady ? dashboardArabic ? "منشورة في قاعدة البيانات، حتى لو الأسبوع مخفي" : "Published in the database, even if the week is hidden" : reportLoadingMessage}</p><p>{dashboardArabic ? "نسبة نشر الفصول" : "Class publication rate"}: <b>{reportReady ? `${schoolWeeklyPublicationPercent}%` : "—"}</b></p><div className="super-overview-visibility-line"><span>{dashboardArabic ? "ظاهرة لأولياء الأمور" : "Visible to families"}</span><b>{reportReady ? parentVisibleClassPlanCount : "—"}</b></div></article>
              <article className="super-overview-week-control"><span>{dashboardArabic ? "التحكم في الأسبوع" : "Week access"}</span><h3>{dashboardArabic ? `الأسبوع ${selectedPlanWeek?.week_number ?? "—"}` : `Week ${selectedPlanWeek?.week_number ?? "—"}`}</h3><div className="super-overview-week-control-row"><div><b>{dashboardArabic ? "إدخال المعلمين" : "Teacher entry"}</b><small>{dashboardArabic ? "كتابة الخطة وإرسالها" : "Write and submit plans"}</small></div><WeekAccessSwitch checked={selectedPlanWeek?.teacher_entry_enabled ?? false} disabled={busy || loading || !selectedPlanWeek} label={dashboardArabic ? "فتح أو غلق إدخال المعلمين لهذا الأسبوع" : "Toggle teacher entry for this week"} onChange={(next) => { if (selectedPlanWeek) void updateAcademicWeekVisibility(selectedPlanWeek.id, "teacher_entry_enabled", next); }} arabic={dashboardArabic} /></div><div className="super-overview-week-control-row"><div><b>{dashboardArabic ? "منصة ولي الأمر" : "Parent portal"}</b><small>{dashboardArabic ? "إظهار الأسبوع المنشور" : "Show published week"}</small></div><WeekAccessSwitch checked={selectedPlanWeek?.parent_portal_visible ?? false} disabled={busy || loading || !selectedPlanWeek} label={dashboardArabic ? "إظهار أو إخفاء الأسبوع لولي الأمر" : "Toggle parent visibility for this week"} onChange={(next) => { if (selectedPlanWeek) void updateAcademicWeekVisibility(selectedPlanWeek.id, "parent_portal_visible", next); }} arabic={dashboardArabic} /></div></article>
            </section>
            {overviewGapView && <WeeklyGapPanel key={selectedPlanWeekId + overviewGapView + dashboardArabic} kind={overviewGapView} groups={overviewGapView === "teachers" ? teacherGapReport : supervisorGapReport} arabic={dashboardArabic} weekNumber={selectedPlanWeek?.week_number ?? 0} weekRange={selectedPlanWeek ? formatAcademicWeekRange(selectedPlanWeek, dashboardArabic ? "ar-EG" : "en-GB") : ""} logoUrl={basePath + "/school-logo.png"} onClose={() => setOverviewGapView(null)} />}
            <section className="super-overview-lower"><article className="teacher-card super-overview-actions"><div><span>{dashboardArabic ? "إجراءات سريعة" : "Quick actions"}</span><h2>{dashboardArabic ? "ابدأ من هنا" : "Start here"}</h2></div><button type="button" onClick={() => openSection("plans")}>{dashboardArabic ? "عرض مسار الخطط" : "Track weekly plans"}<b>↗</b></button><button type="button" onClick={() => openSection("approvals")}>{dashboardArabic ? `مراجعة طلبات الحسابات (${pendingCount})` : `Review accounts (${pendingCount})`}<b>↗</b></button><button type="button" onClick={() => openSection("weeks")}>{dashboardArabic ? "التحكم في إظهار الأسابيع" : "Control week visibility"}<b>↗</b></button></article>
              <article className="teacher-card super-overview-report"><span>{dashboardArabic ? "التقرير الأسبوعي" : "Weekly report"}</span><h2>{dashboardArabic ? "إنجاز المعلمين والمشرفين" : "Teacher and supervisor achievement"}</h2><p>{dashboardArabic ? "تقرير بالأسماء والفصول ونسب الإنجاز والاعتمادات لحظة طلبه، جاهز للطباعة أو الحفظ PDF." : "A point-in-time report with names, classes, completion and approvals, ready to print or save as PDF."}</p><button type="button" className="teacher-primary-button" disabled={loading || reportPending || !selectedPlanWeekId} onClick={() => void openAchievementReport()}>{reportPending ? (dashboardArabic ? "جارٍ تحديث البيانات…" : "Refreshing data…") : (dashboardArabic ? "عرض التقرير" : "View report")}</button></article></section>
            </>}
          </div>}

          {(activeSection === "approvals" || activeSection === "accounts") && <>
            <section className="teacher-stats" aria-label="Account approval summary">
              <article><span className="stat-icon magenta">PN</span><div><small>Pending approval</small><strong>{pendingCount}</strong><p>Waiting for your decision</p></div></article>
              <article><span className="stat-icon cyan">AC</span><div><small>Active accounts</small><strong>{activeCount}</strong><p>Can access their workspace</p></div></article>
              <article><span className="stat-icon navy">NR</span><div><small>Not registered</small><strong>{notRegisteredCount}</strong><p>Listed staff without accounts</p></div></article>
              <article><span className="stat-icon amber">AD</span><div><small>Active admins</small><strong>{adminCount}</strong><p>Admin Control Center access</p></div></article>
            </section>

            <section className="teacher-card super-admin-accounts-card">
              <div className="super-admin-toolbar">
                <div><h2>{activeSection === "approvals" ? "Account requests requiring review" : "Real school staff directory"}</h2><p>{loading ? "Loading accounts from Supabase…" : `${tableAccounts.length} staff members shown`}</p></div>
                <label className="super-admin-mobile-search">Search<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or username" /></label>
                <div className="super-admin-filters"><label>Role<select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}><option value="All Roles">All Roles</option><option value="Teacher">Teacher</option><option value="Admin">Admin</option></select></label><label>Status<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="All Statuses">All Statuses</option><option value="Pending">Pending</option><option value="Active">Active</option><option value="Suspended">Suspended</option><option value="Rejected">Rejected</option><option value="Not Registered">Not Registered</option></select></label></div>
              </div>
              <div className="super-admin-table-wrap"><table className="super-admin-table"><thead><tr><th>School Staff</th><th>Role</th><th>Department / Assignments</th><th>Requested</th><th>Status</th><th>Last Action</th><th>Actions</th></tr></thead><tbody>
                {loading && <tr><td className="super-empty" colSpan={7}>Loading the real school directory…</td></tr>}
                {!loading && tableAccounts.map((account) => (
                  <tr key={account.id}><td><div className="super-account-name"><span>{initials(account.name)}</span><div><strong>{account.name}</strong><small>{account.username === "Not registered" ? account.department : `@${account.username}`}</small></div></div></td><td><span className={`super-role ${account.role.toLowerCase()}`}>{account.role === "Teacher" ? "TC · Teacher" : "AD · Admin"}</span></td><td>{account.assignmentSummary}</td><td>{account.requested}</td><td><span className={`super-account-status ${account.status.toLowerCase().replace(" ", "-")}`}><i />{account.status}</span></td><td>{account.lastAction}</td><td><div className="super-row-actions">
                    {account.status === "Pending" || account.status === "Rejected" ? <button className="review" onClick={() => openAccount(account)}>Review</button> : null}
                    {account.status === "Active" || account.status === "Suspended" ? <><button className="manage" onClick={() => openAccount(account)}>Manage</button>{account.status === "Active" && account.userId && (account.role === "Teacher" || account.administrativeRole?.includes("Supervisor")) && <Link className="staff-open-workspace" href={`/teachers/?staff=${encodeURIComponent(account.userId)}&section=Overview`}>{dashboardArabic ? "فتح لوحة المستخدم" : "Open staff workspace"}</Link>}</> : null}
                    {account.status === "Not Registered" ? <span className="super-waiting-registration">Waiting for registration</span> : null}
                  </div></td></tr>
                ))}
                {!loading && tableAccounts.length === 0 && <tr><td className="super-empty" colSpan={7}>{activeSection === "approvals" ? "No account requests need your review right now." : "No real staff accounts match the selected filters."}</td></tr>}
              </tbody></table></div>
            </section>
          </>}

          {activeSection === "roles" && <section className="super-admin-section-grid">
            <article className="teacher-card super-system-card"><span>SA</span><h2>General Supervisor</h2><p>Full school access: approves accounts, assigns classes and subjects, suspends users, manages every plan and controls platform settings.</p><strong>1 primary account</strong></article>
            <article className="teacher-card super-system-card"><span>VP</span><h2>Vice Principal</h2><p>School-wide administrative review access after account approval. Weekly-plan editing remains limited by the assigned admin scope.</p><strong>{accounts.filter((account) => account.administrativeRole === "Vice Principal").length} listed vice principals</strong></article>
            <article className="teacher-card super-system-card"><span>SP</span><h2>Department Supervisor</h2><p>Reviews only the teachers in the supervisor’s own department: English, Arabic & Social Studies, or Math & Science.</p><strong>{accounts.filter((account) => account.administrativeRole?.includes("Supervisor")).length} listed supervisors</strong></article>
            <article className="teacher-card super-system-card"><span>TC</span><h2>Teacher</h2><p>Creates weekly-plan content only for the classes and subjects assigned by the General Supervisor.</p><strong>{accounts.filter((account) => account.role === "Teacher").length} listed teachers</strong></article>
          </section>}

          {activeSection === "plans" && (selectedAutumnBreak ? <section className="autumn-week-report">
            <div className="super-admin-filters super-plan-report-filters"><label>{dashboardArabic ? "الأسبوع الدراسي" : "School week"}<select value={selectedPlanWeekId} onChange={(event) => selectPlanWeek(event.target.value)}>{academicWeeks.map((week) => <option key={week.id} value={week.id}>{formatStaffWeekOption(week, dashboardArabic)}</option>)}</select></label></div>
            <AutumnWeekStatus arabic={dashboardArabic} />
          </section> : <>
            <section className="super-plan-report-summary" aria-label="Weekly publication report">
              <article><small>Fully published classes</small><strong>{fullyPublishedClassCount}<em> / {weeklyClassCoverage.length}</em></strong><p>Every assigned teacher has published content</p></article>
              <article><small>Partially published</small><strong>{partiallyPublishedClassCount}</strong><p>Published content is saved; missing teachers stay blank</p></article>
              <article><small>Not published</small><strong>{unpublishedClassCount}</strong><p>Includes plans still being written or reviewed</p></article>
              <article><small>100% teacher completion</small><strong>{fullyCompletedClassCount}</strong><p>Every assigned lesson has Classwork in a sent plan</p></article>
              <article className="overall completion"><small>School weekly-plan completion</small><strong>{schoolWeeklyCompletionPercent}%</strong><div><i style={{ width: `${schoolWeeklyCompletionPercent}%` }} /></div><p>Selected week: <b>{selectedPlanWeek?.label || `Week ${selectedPlanWeek?.week_number ?? "—"}`}</b></p></article>
              <article className="overall publication"><small>School publication rate</small><strong>{schoolWeeklyPublicationPercent}%</strong><div><i style={{ width: `${schoolWeeklyPublicationPercent}%` }} /></div><p>{publishedClassPlanCount} / {publicationSummary.total} {dashboardArabic ? "فصل منشور في قاعدة البيانات" : "classes published in the database"}</p><p>Selected week: <b>{selectedPlanWeek?.label || `Week ${selectedPlanWeek?.week_number ?? "—"}`}</b></p></article>
            </section>

            <section className="teacher-card super-admin-accounts-card super-plan-report-card">
              <div className="super-admin-toolbar super-plan-report-toolbar"><div><h2>Weekly school publication report</h2><p>Completion is based on sent lessons with Classwork; approval and publication are tracked separately.</p></div><div className="super-plan-report-actions"><Link className="teacher-secondary-button" href="/weekly-plan">Open family plan page</Link><button type="button" className="teacher-primary-button super-bulk-publish-button" disabled={busy || loading || bulkPublishCheckPending || !selectedPlanWeekId} onClick={() => void requestSchoolPublication()}>{dashboardArabic ? bulkPublishCheckPending ? "جارٍ فحص الخطط…" : "اعتماد ونشر جميع الخطط" : bulkPublishCheckPending ? "Checking plans…" : "Approve & publish all school plans"}</button></div></div>
              <div className="super-admin-filters super-plan-report-filters">
                <label>School week<select value={selectedPlanWeekId} disabled={loading || busy} onChange={(event) => selectPlanWeek(event.target.value)}>{academicWeeks.map((week) => <option key={week.id} value={week.id}>{isAutumnBreakWeek(week) ? autumnBreakWeekLabel(dashboardArabic) : week.label || `Week ${week.week_number}`}</option>)}</select></label>
                <label>Grade<select value={planGradeFilter} onChange={(event) => setPlanGradeFilter(event.target.value)}><option value="all">All grades</option>{Array.from(new Set(classes.map((schoolClass) => schoolClass.grade))).map((grade) => <option key={grade} value={grade}>Grade {grade}</option>)}</select></label>
                <label>Section<select value={planSectionFilter} onChange={(event) => setPlanSectionFilter(event.target.value)}><option value="all">All sections</option>{Array.from(new Set(classes.map((schoolClass) => schoolClass.section))).sort().map((section) => <option key={section} value={section}>Section {section}</option>)}</select></label>
                <label>Department<select value={planDepartmentFilter} onChange={(event) => setPlanDepartmentFilter(event.target.value)}><option value="all">All departments</option>{planDepartments.map((department) => <option key={department} value={department}>{department}</option>)}</select></label>
                <label>Publication<select value={planPublicationFilter} onChange={(event) => setPlanPublicationFilter(event.target.value)}><option value="all">All classes</option><option value="fully_published">Fully published</option><option value="partially_published">Partially published</option><option value="unpublished">Not published</option></select></label>
                <span className="super-waiting-registration">{filteredClassCoverage.length} classes shown</span>
              </div>
              <div className="super-admin-table-wrap"><table className="super-admin-table super-plan-report-table"><thead><tr><th>Class</th><th>Teacher completion</th><th>Teachers</th><th>Publication</th><th>Entries</th><th>Updated</th><th>Actions</th></tr></thead><tbody>
                {filteredClassCoverage.map((coverage) => {
                  const plan = coverage.plan;
                  const statusLabel = classApprovalLabel(coverage.approvalState, dashboardArabic);
                  return <tr key={coverage.classId}><td><strong>Grade {coverage.grade} · {coverage.section}</strong></td><td><div className="super-class-completion"><strong>{coverage.completionPercent}%</strong><div><i style={{ width: `${coverage.completionPercent}%` }} /></div><small>{coverage.completedLessons} of {coverage.requiredLessons} lessons with Classwork</small></div></td><td><details className="super-plan-teacher-details"><summary>View teacher status</summary><div>{coverage.completedTeachers.map((teacher) => <span className="complete" key={teacher.userId}>✓ {teacher.name}</span>)}{coverage.missingTeachers.map((teacher) => <span className="missing" key={teacher.userId}>○ {teacher.name}</span>)}{coverage.requiredTeachers.length === 0 && <span>No assigned teachers</span>}</div></details></td><td><span className={`super-account-status ${coverage.approvalState === "approved" ? "published" : "draft"}`}><i />{statusLabel}</span><small className="super-tracking-review-note">{plan?.status === "published" ? (dashboardArabic ? "منشورة" : "Published") : (dashboardArabic ? "غير منشورة" : "Not published")}</small>{plan?.status === "published" && <small className="super-tracking-review-note">{selectedPlanWeek?.parent_portal_visible ? (dashboardArabic ? "ظاهرة لولي الأمر" : "Visible to families") : (dashboardArabic ? "مخفية عن ولي الأمر" : "Hidden from families")}</small>}{plan?.manualPublicationOverride ? <small className="super-plan-override-note">General Supervisor override</small> : null}</td><td>{plan?.entries ?? 0}</td><td>{plan?.updated ?? "—"}</td><td>{plan ? <div className="super-row-actions"><Link href={`/weekly-plan/?grade=${coverage.grade}&section=${coverage.section}&week=${academicWeeks.find((week) => week.id === selectedPlanWeekId)?.week_number ?? 1}`}>View</Link><button disabled={busy || editorLoading} className="manage" onClick={() => void openPlanEditor(plan)}>{editorLoading ? "Opening…" : "Edit"}</button><button disabled={busy} className={plan.manualPublicationOverride ? "super-plan-delete" : "review"} onClick={() => void setPlanPublicationOverride(plan, !plan.manualPublicationOverride)}>{plan.manualPublicationOverride ? "Remove override" : "Force publish"}</button><button disabled={busy} className="super-plan-delete" onClick={() => void removeWeeklyPlan(plan)}>Delete</button></div> : <span className="super-waiting-registration">Waiting for teachers</span>}</td></tr>;
                })}
                {!loading && filteredClassCoverage.length === 0 && <tr><td className="super-empty" colSpan={7}>No classes match the selected filters.</td></tr>}
              </tbody></table></div>
            </section>

            <section className="teacher-card super-admin-accounts-card super-plan-tracking-card">
              <div className="super-admin-toolbar super-plan-tracking-heading"><div><p className="teacher-kicker">Plan approval route</p><h2>Track every teacher plan</h2><span>Each row reflects that teacher&apos;s own work only; a partially published class never marks every teacher as published.</span></div><label>Route status<select value={planTrackingStatusFilter} onChange={(event) => setPlanTrackingStatusFilter(event.target.value)}><option value="all">All route statuses</option><option value="not_started">Not started</option><option value="draft">Draft — not sent</option><option value="submitted">Waiting for supervisor</option><option value="changes_requested">Returned for changes</option><option value="approved_waiting">Approved — publication pending</option><option value="published">Approved and published</option></select></label></div>
              <div className="super-plan-tracking-counts" aria-label="Teacher plan route summary">
                <button type="button" className={planTrackingStatusFilter === "not_started" ? "active not-started" : "not-started"} onClick={() => setPlanTrackingStatusFilter("not_started")}><strong>{trackingStatusCounts.not_started}</strong><span>Not started</span></button>
                <button type="button" className={planTrackingStatusFilter === "draft" ? "active draft" : "draft"} onClick={() => setPlanTrackingStatusFilter("draft")}><strong>{trackingStatusCounts.draft}</strong><span>Drafts not sent</span></button>
                <button type="button" className={planTrackingStatusFilter === "submitted" ? "active submitted" : "submitted"} onClick={() => setPlanTrackingStatusFilter("submitted")}><strong>{trackingStatusCounts.submitted}</strong><span>Waiting for supervisor</span></button>
                <button type="button" className={planTrackingStatusFilter === "changes_requested" ? "active changes" : "changes"} onClick={() => setPlanTrackingStatusFilter("changes_requested")}><strong>{trackingStatusCounts.changes_requested}</strong><span>Returned for changes</span></button>
                <button type="button" className={planTrackingStatusFilter === "approved_waiting" ? "active approved" : "approved"} onClick={() => setPlanTrackingStatusFilter("approved_waiting")}><strong>{trackingStatusCounts.approved_waiting}</strong><span>Approved, publication pending</span></button>
                <button type="button" className={planTrackingStatusFilter === "published" ? "active published" : "published"} onClick={() => setPlanTrackingStatusFilter("published")}><strong>{trackingStatusCounts.published}</strong><span>Approved and published</span></button>
                {planTrackingStatusFilter !== "all" && <button type="button" className="clear" onClick={() => setPlanTrackingStatusFilter("all")}><strong>×</strong><span>Show all</span></button>}
              </div>
              <div className="super-teacher-exception-toolbar"><button type="button" className="teacher-primary-button" disabled={busy || !exceptionalTeacherCandidates.length} onClick={() => setExceptionalTargets(exceptionalTeacherCandidates.map(teacherExceptionTarget))}>{dashboardArabic ? "نشر كل الخطط غير المعتمدة استثنائيًا" : "Publish all unapproved plans exceptionally"} ({exceptionalTeacherCandidates.length})</button><span>{dashboardArabic ? "الأسبوع المختار · جميع الفصول · الخطط المرسلة للمشرف فقط · متاح حتى مع غلق الأسبوع" : "Selected week · all classes · submitted plans only · available even when the week is closed"}</span></div>
              <div className="super-admin-table-wrap"><table className="super-admin-table super-plan-tracking-table"><thead><tr><th>Teacher</th><th>Class & subjects</th><th>Responsible supervisor</th><th>Current stage</th><th>Sent / waiting</th><th>Plan route</th></tr></thead><tbody>
                {filteredPlanTrackingRows.map((row) => {
                  const stageLabel = row.overrideAt ? (dashboardArabic ? "منشورة استثنائيًا بواسطة المشرف العام" : "Exceptionally published by the General Supervisor") : row.status === "not_started" ? "Not started"
                    : row.status === "draft" ? "Draft — not sent"
                      : row.status === "submitted" ? `Waiting for ${row.supervisorName}`
                        : row.status === "changes_requested" ? "Returned for changes"
                          : row.status === "approved_waiting" ? (dashboardArabic ? "معتمدة — بانتظار النشر" : "Approved — publication pending")
                            : (dashboardArabic ? "معتمدة" : "Approved");
                  const sent = row.submittedAt ? formatDateTime(row.submittedAt) : "Not sent";
                  return <tr key={row.key}><td><div className="super-account-name"><span>{initials(row.teacher.name)}</span><div><strong>{row.teacher.name}</strong><small>{row.department}</small></div></div></td><td><strong>Grade {row.grade} · {row.section}</strong></td><td><strong>{row.supervisorName}</strong></td><td><span className={`super-tracking-status ${row.status}`}><i />{stageLabel}</span>{row.isPublished && <small className="super-tracking-review-note">{dashboardArabic ? "منشورة" : "Published"}</small>}{row.isPublished && <small className="super-tracking-review-note">{selectedPlanWeek?.parent_portal_visible ? (dashboardArabic ? "ظاهرة لولي الأمر" : "Visible to families") : (dashboardArabic ? "مخفية عن ولي الأمر" : "Hidden from families")}</small>}{!row.weekComplete && ["approved_waiting", "published"].includes(row.status) && <small className="super-tracking-review-note">{dashboardArabic ? "بعض حصص المعلم في هذا الأسبوع ما زالت فارغة" : "Some of this teacher's weekly periods are still blank"}</small>}{row.reviewNote && <small className="super-tracking-review-note">Supervisor note: {row.reviewNote}</small>}</td><td><strong>{sent}</strong>{row.status === "submitted" && <small className="super-tracking-wait">{waitingDuration(row.submittedAt)}</small>}</td><td><details className="super-plan-route"><summary>View route</summary><ol><li className={row.status !== "not_started" ? "done" : "current"}><i />Plan started</li><li className={(row.overrideAt ? Boolean(row.submittedAt) : ["submitted", "changes_requested", "approved_waiting", "published"].includes(row.status)) ? "done" : row.status === "draft" ? "current" : ""}><i />Sent to supervisor</li><li className={!row.overrideAt && ["approved_waiting", "published"].includes(row.status) ? "done" : ["submitted", "changes_requested"].includes(row.status) ? "current" : ""}><i />{row.overrideAt ? (dashboardArabic ? "قرار المشرف محفوظ" : "Supervisor decision preserved") : (dashboardArabic ? "قرار المشرف" : "Supervisor decision")}{row.reviewedAt ? <small>{formatDateTime(row.reviewedAt)}</small> : null}</li><li className={row.isPublished ? "done" : row.status === "approved_waiting" ? "current" : ""}><i />{dashboardArabic ? "تم النشر في قاعدة البيانات" : "Published in database"}</li>{row.overrideAt && <li className="done"><i />{dashboardArabic ? "نشر استثنائي بواسطة المشرف العام" : "Exceptional publication by the General Supervisor"}<small>{formatDateTime(row.overrideAt)}</small><small>{accounts.find((account) => account.userId === row.overrideBy)?.name ?? (dashboardArabic ? "المشرف العام" : "General Supervisor")}</small></li>}</ol></details>{row.overrideAt ? <small className="super-teacher-exception-note">{dashboardArabic ? "منشورة استثنائيًا" : "Exceptionally published"} · {formatDateTime(row.overrideAt)}</small> : <button type="button" className="super-teacher-exception-action" disabled={busy || !row.weeklyPlanId || !row.hasContent || !row.canPublishExceptionally || row.status === "published"} onClick={() => setExceptionalTargets([teacherExceptionTarget(row)])}>{dashboardArabic ? "نشر استثنائي" : "Publish exceptionally"}</button>}</td></tr>;
                })}
                {!loading && filteredPlanTrackingRows.length === 0 && <tr><td className="super-empty" colSpan={6}>No teacher plans match the selected route filters.</td></tr>}
              </tbody></table></div>
            </section>
          </>)}

          {activeSection === "holidays" && <section className="teacher-card super-admin-accounts-card">
            <div className="super-admin-toolbar"><div><h2>School-wide holiday control</h2><p>A holiday replaces that day&apos;s lessons for every class. Saved teacher content is kept safely in the database.</p></div></div>
            <div className="super-assignment-picker super-holiday-editor"><label>School week<select value={selectedHolidayWeekId} onChange={(event) => setSelectedHolidayWeekId(event.target.value)}>{academicWeeks.map((week) => <option key={week.id} value={week.id}>{isAutumnBreakWeek(week) ? autumnBreakWeekLabel(dashboardArabic) : week.label || `Week ${week.week_number}`}</option>)}</select></label><label>Day<select value={holidayDraft.dayOfWeek} onChange={(event) => setHolidayDraft({ ...holidayDraft, dayOfWeek: event.target.value })}>{holidayDays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label><label>Holiday title<input value={holidayDraft.title} onChange={(event) => setHolidayDraft({ ...holidayDraft, title: event.target.value })} /></label><label>Family note<input value={holidayDraft.note} onChange={(event) => setHolidayDraft({ ...holidayDraft, note: event.target.value })} placeholder="Optional parent-facing note" /></label><button disabled={busy || !selectedHolidayWeekId} type="button" className="teacher-primary-button" onClick={() => void saveHoliday()}>{busy ? "Saving…" : "Save holiday"}</button></div>
            <div className="super-assignment-list">{holidaysForSelectedWeek.map((holiday) => <span key={holiday.id}><strong>{holidayDays[holiday.day_of_week]}: {holiday.title}</strong>{holiday.note ? <small>{holiday.note}</small> : null}<button disabled={busy} type="button" onClick={() => void deleteHoliday(holiday.id)} aria-label="Remove holiday">×</button></span>)}{holidaysForSelectedWeek.length === 0 && <small>No school-wide holidays are set for this week.</small>}</div>
          </section>}

          {activeSection === "classes" && <section className="super-admin-structure-layout">
            <article className="teacher-card super-structure-card"><div><h2>School Classes</h2><p>{classes.length} active class sections</p></div><div className="super-class-chip-grid">{classes.map((schoolClass) => <span key={schoolClass.id}>Grade {schoolClass.grade}<b>{schoolClass.section}</b></span>)}</div></article>
            <article className="teacher-card super-structure-card"><div><h2>Weekly-plan Subjects</h2><p>{subjects.length} active subjects available for assignments</p></div><div className="super-subject-list">{subjects.map((subject) => <span key={subject.id}><strong>{subject.name_en}</strong><small>Grades {subject.minimum_grade}–{subject.maximum_grade}</small></span>)}</div></article>
          </section>}

          {activeSection === "activity" && <section className="teacher-card super-activity-card"><div><h2>Recent Account Activity</h2><p>Registration and approval activity from the live directory.</p></div><ul>{accounts.filter((account) => account.status !== "Not Registered").map((account) => <li key={account.id}><span>{initials(account.name)}</span><div><strong>{account.name}</strong><small>{account.lastAction}</small></div><time>{account.requested}</time></li>)}</ul>{accounts.every((account) => account.status === "Not Registered") && <div className="super-section-empty"><span>LG</span><strong>No staff account activity yet</strong><p>New registration requests and your approval actions will appear here.</p></div>}</section>}

          {activeSection === "announcements" && isFaridSuperAdmin && <AnnouncementsPanel weeks={academicWeeks} classes={classes} adminId={currentAdminId} weekId={selectedPlanWeekId} onWeekChange={setSelectedPlanWeekId} arabic={dashboardArabic} />}

          {activeSection === "weeks" && <section className="teacher-card super-week-visibility-card">
            <div className="super-week-visibility-heading"><div><span>WK</span><div><h2>{dashboardArabic ? "التحكم في الأسابيع الدراسية" : "Academic-week visibility"}</h2><p>{dashboardArabic ? "فتح الأسبوع للمعلمين وإظهاره لأولياء الأمور إعدادان مستقلان. إغلاق أي منهما لا يحذف الخطط أو الاعتمادات أو المحتوى المنشور." : "Teacher entry and parent visibility are independent. Closing either switch never deletes plans, submissions, approvals, or published content."}</p></div></div><div><strong>{academicWeeks.filter((week) => week.teacher_entry_enabled).length}</strong><small>{dashboardArabic ? "أسابيع مفتوحة للمعلمين" : "open for teachers"}</small><strong>{academicWeeks.filter((week) => week.parent_portal_visible).length}</strong><small>{dashboardArabic ? "أسابيع ظاهرة لأولياء الأمور" : "visible to parents"}</small></div></div>
            <div className="super-week-visibility-list">{academicWeeks.map((week) => <article key={week.id}><div className="super-week-identity"><span>{String(week.week_number).padStart(2, "0")}</span><div><strong>{isAutumnBreakWeek(week) ? autumnBreakWeekLabel(dashboardArabic) : dashboardArabic ? `الأسبوع ${week.week_number}` : `Week ${week.week_number}`}</strong><small>{formatAcademicWeekRange(week, dashboardArabic ? "ar-EG" : "en-GB")}</small></div></div><label className={week.teacher_entry_enabled ? "enabled" : "disabled"}><span><strong>{dashboardArabic ? "إدخال خطة المعلمين" : "Teacher entry"}</strong><small>{dashboardArabic ? week.teacher_entry_enabled ? "يمكن للمعلمين الكتابة والإرسال" : "مخفي ومغلق أمام المعلمين" : week.teacher_entry_enabled ? "Teachers can write and submit" : "Hidden and locked for teachers"}</small></span><input type="checkbox" checked={week.teacher_entry_enabled} disabled={busy || isAutumnBreakWeek(week)} onChange={(event) => void updateAcademicWeekVisibility(week.id, "teacher_entry_enabled", event.target.checked)} /><b>{dashboardArabic ? week.teacher_entry_enabled ? "مفتوح" : "مغلق" : week.teacher_entry_enabled ? "Open" : "Closed"}</b></label><label className={week.parent_portal_visible ? "enabled" : "disabled"}><span><strong>{dashboardArabic ? "منصة ولي الأمر" : "Parent portal"}</strong><small>{dashboardArabic ? week.parent_portal_visible ? "يمكن مشاهدة الخطط المنشورة" : "مخفي حتى لو كانت الخطة منشورة" : week.parent_portal_visible ? "Published plans can be viewed" : "Hidden even when published"}</small></span><input type="checkbox" checked={week.parent_portal_visible} disabled={busy || isAutumnBreakWeek(week)} onChange={(event) => void updateAcademicWeekVisibility(week.id, "parent_portal_visible", event.target.checked)} /><b>{dashboardArabic ? week.parent_portal_visible ? "ظاهر" : "مخفي" : week.parent_portal_visible ? "Visible" : "Hidden"}</b></label></article>)}</div>
          </section>}

          {activeSection === "settings" && <section className="super-admin-section-grid">
            <StaffLanguagePreference />
            <article className="teacher-card super-system-card super-signout-card"><span>↪</span><h2>{dashboardArabic ? "تسجيل الخروج" : "Sign out"}</h2><p>{dashboardArabic ? "إنهاء جلسة المشرف العام الحالية والعودة إلى صفحة تسجيل الدخول، دون التأثير على أجهزتك الأخرى." : "End this General Supervisor session and return to sign-in without affecting your other devices."}</p><button type="button" className="teacher-secondary-button super-signout-button" disabled={signingOut} onClick={() => void signOut()}>{signingOut ? dashboardArabic ? "جارٍ تسجيل الخروج…" : "Signing out…" : dashboardArabic ? "تسجيل الخروج" : "Sign out"}</button></article>
            <article className="teacher-card super-system-card super-own-password-card"><span>PW</span><h2>Change my password</h2><p>Confirm your current password, then choose a new password for this General Supervisor account.</p><div className="super-own-password-fields"><label>Current password<input type="password" value={ownPassword.current} onChange={(event) => setOwnPassword({ ...ownPassword, current: event.target.value })} autoComplete="current-password" /></label><label>New password<input type="password" value={ownPassword.next} onChange={(event) => setOwnPassword({ ...ownPassword, next: event.target.value })} minLength={8} autoComplete="new-password" /></label><label>Confirm new password<input type="password" value={ownPassword.confirm} onChange={(event) => setOwnPassword({ ...ownPassword, confirm: event.target.value })} minLength={8} autoComplete="new-password" /></label></div><button type="button" disabled={busy || !ownPassword.current || ownPassword.next.length < 8 || ownPassword.next !== ownPassword.confirm} className="teacher-primary-button" onClick={() => void changeOwnPassword()}>{busy ? "Updating…" : "Change my password"}</button>{ownPasswordMessage && <div className={`super-password-reset-message ${ownPasswordTone}`} role={ownPasswordTone === "error" ? "alert" : "status"}>{ownPasswordMessage}</div>}</article>
            <article className="teacher-card super-system-card super-access-control-card"><span>WP</span><h2>Weekly-plan creation access</h2><p>Open or close plan creation for all teachers, then set individual exceptions.</p><strong>{weeklyPlanCreationOpen ? "Open for teachers" : "Closed for teachers"}</strong><button type="button" disabled={busy} className="teacher-primary-button" onClick={() => void updateWeeklyPlanAccess(!weeklyPlanCreationOpen)}>{weeklyPlanCreationOpen ? "Close creation" : "Open creation"}</button><div className="super-teacher-access-list">{accounts.filter((account) => account.role === "Teacher" && account.userId).map((account) => { const isOpen = teacherPlanAccess[account.userId as string] ?? weeklyPlanCreationOpen; return <label key={account.userId}><span>{account.name}<small>@{account.username}</small></span><input type="checkbox" checked={isOpen} disabled={busy} onChange={(event) => void updateTeacherPlanAccess(account.userId as string, event.target.checked)} /><b>{isOpen ? "Open" : "Closed"}</b></label>; })}</div></article>
            <article className="teacher-card super-system-card connected"><span>DB</span><h2>Database</h2><p>Supabase is connected and the protected school directory is available.</p><strong>Connected</strong></article>
            <article className="teacher-card super-system-card"><span>AY</span><h2>Academic Year</h2><p>The dashboard and weekly-plan workspace are prepared for the current school year.</p><strong>2026–2027</strong></article>
            <article className="teacher-card super-system-card"><span>RG</span><h2>Grades & Sections</h2><p>Two sections are available for every grade from Grade 1 through Grade 10.</p><strong>{classes.length} active classes</strong></article>
            <article className="teacher-card super-system-card"><span>SC</span><h2>Security</h2><p>Role-based access and Row Level Security protect staff-only database operations.</p><strong>Access control active</strong></article>
          </section>}
        </div>
      </section>

      {achievementReport && (
        <div className="super-report-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setAchievementReport(null)}>
          <section className="super-report-dialog" role="dialog" aria-modal="true" aria-labelledby="achievement-report-title" dir="rtl">
            <div className="super-report-toolbar"><strong>تقرير الأسبوع {achievementReport.weekNumber}</strong><div><button type="button" onClick={() => window.print()}>طباعة / حفظ PDF</button><button type="button" onClick={() => setAchievementReport(null)}>إغلاق</button></div></div>
            <div className="super-report-paper">
              <header><img src={`${basePath}/school-logo.png`} alt="شعار مدارس الأندلس الأهلية" /><div><span>مدارس الأندلس الأهلية · المسار المصري</span><h2 id="achievement-report-title">تقرير إنجاز المعلمين والمشرفين للأسبوع رقم {achievementReport.weekNumber}</h2><p>{achievementReport.weekRange}</p></div></header>
              <div className="super-report-meta"><span>وقت استخراج التقرير: {achievementReport.generatedAt}</span><span>حالة البيانات لحظة الضغط على «عرض التقرير»</span></div>
              <section>
                <h3>أولًا: إنجاز المعلمين</h3>
                <p>تُحسب النسبة من حصص المعلم المجدولة في جميع فصوله بعد إرسال الخطة؛ تكفي كتابة عمل الحصة، والواجب وملاحظات كلاسيرا اختياريان. الفصل المُرسل مع حصص فارغة يظهر منفصلًا، وتظل نسبته وحالته جزئيتين حتى تُستكمل الحصص.</p>
                <table className="super-report-teacher-table"><thead><tr><th>المعلم</th><th>فصول المعلم</th><th>المنجز</th><th>النسبة</th><th>الحالة</th></tr></thead><tbody>
                  {achievementReport.teachers.map((teacher) => <tr key={teacher.id}>
                    <td className="super-report-person">{teacher.name}</td>
                    <td><div className="super-report-class-lines">
                      <div className="super-report-class-line done"><strong>المكتملة</strong><div>{teacher.completedClasses.length ? teacher.completedClasses.map((className) => <span key={className} dir="ltr">{className}</span>) : <em>لا يوجد</em>}</div></div>
                      {teacher.sentWithGapsClasses.length > 0 && <div className="super-report-class-line sent-with-gaps"><strong>بها حصص فارغة</strong><div>{teacher.sentWithGapsClasses.map((className) => <span key={className} dir="ltr">{className}</span>)}</div></div>}
                      <div className="super-report-class-line pending"><strong>غير المكتملة</strong><div>{teacher.incompleteClasses.length ? teacher.incompleteClasses.map((className) => <span key={className} dir="ltr">{className}</span>) : <em>لا يوجد</em>}</div></div>
                    </div></td>
                    <td className="super-report-count"><span dir="ltr">{teacher.completed} / {teacher.total}</span></td>
                    <td className="super-report-percent"><b className={teacher.percent === 100 ? "complete" : teacher.status === "مكتمل جزئيًا" ? "partial" : "missing"}>{teacher.percent}%</b></td>
                    <td><span className={`super-report-status ${teacher.percent === 100 ? "complete" : teacher.status === "مكتمل جزئيًا" ? "partial" : "missing"}`}>{teacher.status}</span></td>
                  </tr>)}
                  {achievementReport.teachers.length === 0 && <tr><td colSpan={5}>لا توجد تكليفات معلّم مرتبطة بالجدول لهذا الأسبوع.</td></tr>}
                </tbody></table>
              </section>
              <section>
                <h3>ثانيًا: اعتماد المشرفين</h3>
                <p>تُحسب نسبة المشرف من خطط فصول معلميه التي أُرسلت للمراجعة فقط؛ الخطط التي لم تُرسل والمسودات لا تُنقص نسبته. وإذا أُرسلت عدة مواد للفصل، تُعتمد كلها لاكتمال هذا الفصل.</p>
                <table className="super-report-supervisor-table"><thead><tr><th>المشرف</th><th>المعتمدة من المرسلة</th><th>غير المعتمدة</th><th>نسبة الاعتماد</th><th>آخر اعتماد</th></tr></thead><tbody>
                  {achievementReport.supervisors.map((supervisor) => <tr key={supervisor.id}>
                    <td className="super-report-person">{supervisor.name}</td>
                    <td className="super-report-count"><span dir="ltr">{supervisor.approved} / {supervisor.total}</span></td>
                    <td className="super-report-count pending">{supervisor.total - supervisor.approved}</td>
                    <td className="super-report-percent"><b className={supervisor.percent === 100 ? "complete" : supervisor.percent !== null && supervisor.percent > 0 ? "partial" : "missing"}>{supervisor.percent === null ? "لا توجد خطط مرسلة" : `${supervisor.percent}%`}</b></td>
                    <td className="super-report-date">{supervisor.lastApproval}</td>
                  </tr>)}
                  {achievementReport.supervisors.length === 0 && <tr><td colSpan={5}>لا يوجد ربط إشراف مفعّل في البيانات الحالية.</td></tr>}
                </tbody></table>
              </section>
              <footer>منصة الخطط الأسبوعية · مدارس الأندلس الأهلية — المسار المصري</footer>
            </div>
          </section>
        </div>
      )}

      {exceptionalTargets && <TeacherPublicationDialog arabic={dashboardArabic} targets={exceptionalTargets} busy={busy} onCancel={() => setExceptionalTargets(null)} onConfirm={() => void confirmTeacherExceptionalPublication()} />}
      {bulkPublishConfirmationOpen && bulkPublishScope && <div className="weekly-send-confirmation-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && setBulkPublishConfirmationOpen(false)}><section className="weekly-send-confirmation super-bulk-publish-confirmation" role="alertdialog" aria-modal="true" aria-labelledby="bulk-school-publish-title"><span aria-hidden="true">SA</span><h3 id="bulk-school-publish-title">{dashboardArabic ? "تأكيد نشر جميع الخطط الجاهزة؟" : "Publish all ready plans?"}</h3><p><strong>{bulkPublishScope.label}</strong> — {dashboardArabic ? "سيتم نشر الخطط المرسلة الجاهزة فقط، بما فيها الخطط المتأخرة داخل فصل منشور. المسودات ونواقص المعلمين وقرارات المشرفين تبقى كما هي." : "Only ready, submitted plans will be published, including late submissions in published classes. Drafts, teacher gaps and supervisor decisions are preserved."}</p><div className="super-bulk-publish-summary"><strong>{bulkPublishScope.targets.length}<small>{dashboardArabic ? "فصول بها محتوى جديد للنشر" : "classes with new content to publish"}</small></strong></div><p>{bulkPublishScope.hidden ? (dashboardArabic ? "الأسبوع مخفي عن ولي الأمر؛ النشر لا يفتح إظهاره تلقائيًا." : "The week is hidden from families. Publishing will not enable its visibility.") : (dashboardArabic ? "الأسبوع ظاهر لأولياء الأمور." : "The week is visible to families.")}</p><div><button type="button" className="teacher-secondary-button" onClick={() => setBulkPublishConfirmationOpen(false)}>{dashboardArabic ? "إلغاء" : "Cancel"}</button><button type="button" className="teacher-primary-button" disabled={busy || bulkPublishScope.weekId !== selectedPlanWeekId} onClick={() => void publishAllSchoolPlans()}>{dashboardArabic ? "تأكيد النشر" : "Confirm publication"}</button></div></section></div>}
      {publicationNotice && <SchoolPublicationDialog notice={publicationNotice} onClose={() => setPublicationNotice(null)} />}

      {editingPlan && (
        <div className="teacher-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !busy && setEditingPlan(null)}>
          <section className="teacher-editor-modal super-review-modal" role="dialog" aria-modal="true" aria-labelledby="edit-plan-title">
            <div className="teacher-modal-heading"><div><p>General Supervisor editor</p><h2 id="edit-plan-title">{editingPlan.className} · {editingPlan.week}</h2></div><button disabled={busy} aria-label="Close editor" onClick={() => setEditingPlan(null)}>×</button></div>
            <p className="super-assignment-help">Changes are saved directly to the approved paper layout. Publication still follows the required supervisor approval workflow.</p>
            <div className="super-plan-editor-list">{editingPlan.entries.map((entry, index) => <article key={entry.id}><header><strong>{holidayDays[entry.day_of_week]} · Period {entry.period_number}</strong><span>{entry.course}</span></header><label>Classwork<textarea rows={2} value={entry.classwork} onChange={(event) => setEditingPlan((current) => current ? { ...current, entries: current.entries.map((item, itemIndex) => itemIndex === index ? { ...item, classwork: event.target.value } : item) } : current)} /></label><label>Homework<textarea rows={2} value={entry.homework} onChange={(event) => setEditingPlan((current) => current ? { ...current, entries: current.entries.map((item, itemIndex) => itemIndex === index ? { ...item, homework: event.target.value } : item) } : current)} /></label><label>Classera notes<textarea rows={2} value={entry.classeraNotes} onChange={(event) => setEditingPlan((current) => current ? { ...current, entries: current.entries.map((item, itemIndex) => itemIndex === index ? { ...item, classeraNotes: event.target.value } : item) } : current)} /></label></article>)}</div>
            <div className="teacher-editor-footer"><button disabled={busy} type="button" className="teacher-secondary-button" onClick={() => setEditingPlan(null)}>Cancel</button><button disabled={busy} type="button" className="teacher-primary-button" onClick={() => void savePlanEdits()}>{busy ? "Saving…" : "Save changes"}</button></div>
          </section>
        </div>
      )}

      {reviewAccount && (
        <div className="teacher-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !busy && setReviewAccount(null)}>
          <section className="teacher-editor-modal super-review-modal" role="dialog" aria-modal="true" aria-labelledby="review-account-title">
            <div className="teacher-modal-heading"><div><p>{reviewAccount.status === "Pending" || reviewAccount.status === "Rejected" ? "General Supervisor approval" : "Live account management"}</p><h2 id="review-account-title">{reviewAccount.status === "Pending" || reviewAccount.status === "Rejected" ? "Review account request" : "Manage real staff account"}</h2></div><button disabled={busy} aria-label="Close review" onClick={() => setReviewAccount(null)}>×</button></div>
            <div className="super-review-profile"><span>{initials(reviewAccount.name)}</span><div><strong>{reviewAccount.name}</strong><small>{reviewAccount.username === "Not registered" ? reviewAccount.department : `@${reviewAccount.username}`} · {reviewAccount.status}</small></div></div>
            <form onSubmit={(event) => { event.preventDefault(); if (reviewAccount.status === "Pending" || reviewAccount.status === "Rejected") void reviewRequest("approved"); else setReviewAccount(null); }}>
              <div className="super-review-grid"><div><small>School role</small><strong>{reviewAccount.administrativeRole ?? reviewAccount.role}</strong></div><div><small>Department</small><strong>{reviewAccount.department}</strong></div></div>

              {(reviewAccount.status === "Pending" || reviewAccount.status === "Rejected") && <div className="super-review-note"><span>SA</span><p>Approving this request creates the real active profile and sends this user to the correct dashboard. The account role comes from the approved school directory and cannot be changed by the applicant.</p></div>}

              {(reviewAccount.status === "Active" || reviewAccount.status === "Suspended") && (reviewAccount.role === "Teacher" || reviewAccount.administrativeRole?.includes("Supervisor")) && <div className="super-assignment-manager"><label>Teaching Classes & Subjects</label><div className="super-assignment-picker"><label>Class<select disabled={busy} value={assignmentDraft.classId} onChange={(event) => { const classId = event.target.value; const schoolClass = classes.find((item) => item.id === classId); const firstCompatible = subjects.find((subject) => schoolClass && schoolClass.grade >= subject.minimum_grade && schoolClass.grade <= subject.maximum_grade); setAssignmentDraft({ classId, subjectId: firstCompatible?.id ?? "" }); }}>{classes.map((schoolClass) => <option key={schoolClass.id} value={schoolClass.id}>Grade {schoolClass.grade} {schoolClass.section}</option>)}</select></label><label>Subject<select disabled={busy} value={assignmentDraft.subjectId} onChange={(event) => setAssignmentDraft({ ...assignmentDraft, subjectId: event.target.value })}>{compatibleSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name_en}</option>)}</select></label><button disabled={busy || !assignmentDraft.subjectId} type="button" className="teacher-secondary-button" onClick={() => void addAssignment()}>{busy ? "Saving…" : "Add & save assignment"}</button></div><div className="super-assignment-list">{reviewAccount.assignments.map((assignment, index) => <span key={`${assignment.id ?? "new"}-${assignment.classId}-${assignment.subjectId}`}>{assignment.label}<button disabled={busy} type="button" aria-label={`Remove ${assignment.label}`} onClick={() => void removeAssignment(index)}>×</button></span>)}{reviewAccount.assignments.length === 0 && <small>No classes or subjects assigned yet.</small>}</div><p className="super-assignment-help">Every addition or removal is saved to Supabase immediately. The teacher or supervisor will see it after refreshing their workspace.</p></div>}

              {(reviewAccount.status === "Active" || reviewAccount.status === "Suspended") && reviewAccount.role === "Admin" && <div className="super-review-note"><span>AD</span><p>{reviewAccount.administrativeRole ?? "Administrator"} · {reviewAccount.department}. Admin scope is assigned from the approved school directory.</p></div>}

              {(reviewAccount.status === "Active" || reviewAccount.status === "Suspended") && reviewAccount.userId && <section className="super-password-reset"><div><small>Account recovery</small><h3>Set a temporary password</h3><p>Use this only when a staff member cannot sign in. Share the new password privately; it is never stored in this page.</p></div><label>Temporary password<input type="password" value={temporaryPassword} onChange={(event) => setTemporaryPassword(event.target.value)} minLength={8} autoComplete="new-password" placeholder="At least 8 characters" /></label><button disabled={busy || temporaryPassword.length < 8} type="button" className="teacher-primary-button" onClick={() => void resetAccountPassword()}>{busy ? "Saving…" : "Reset password"}</button>{passwordResetMessage && <p className={`super-password-reset-message ${passwordResetTone}`} role={passwordResetTone === "error" ? "alert" : "status"}>{passwordResetMessage}</p>}</section>}

              <div className="teacher-editor-footer">
                {reviewAccount.status === "Pending" || reviewAccount.status === "Rejected" ? <button disabled={busy || reviewAccount.status === "Rejected"} type="button" className="super-reject-button" onClick={() => void reviewRequest("rejected")}>Reject request</button> : <button disabled={busy} type="button" className="super-reject-button" onClick={() => void toggleAccountStatus()}>{reviewAccount.status === "Suspended" ? "Reactivate account" : "Suspend account"}</button>}
                <div><button disabled={busy} type="button" className="teacher-secondary-button" onClick={() => setReviewAccount(null)}>{(reviewAccount.role === "Teacher" || reviewAccount.administrativeRole?.includes("Supervisor")) && reviewAccount.status === "Active" ? "Done" : "Cancel"}</button>{(reviewAccount.status === "Pending" || reviewAccount.status === "Rejected" || (reviewAccount.role === "Admin" && !reviewAccount.administrativeRole?.includes("Supervisor"))) && <button disabled={busy} type="submit" className="teacher-primary-button">{busy ? "Saving…" : reviewAccount.status === "Pending" || reviewAccount.status === "Rejected" ? "Approve account" : "Close"}</button>}</div>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
