import { useEffect, useMemo, useRef, useState } from "react";
import { AUTO_REFRESH_MIN_INTERVAL, buildPlanView, fetchPlanBundle, fetchPublishedPlans, peekPlanBundle, peekPublishedPlans, PlanUnavailableError, type PlanView, type PublishedPlan } from "../../lib/parent-plan-data";

const localIsoDate = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };

/** The plan for the current week when it is published, otherwise the newest one. */
export function defaultPlan(plans: PublishedPlan[], today = localIsoDate()) {
  return plans.find((plan) => plan.startsOn <= today && today <= plan.endsOn) ?? plans[0] ?? null;
}

type Loaded = { key: string; plans: PublishedPlan[]; failed: boolean };
type LoadedView = { planId: string; view: PlanView | null; failed: boolean };

/**
 * Published plans of one class and the content of the chosen week, with the same
 * rules as the weekly plan page: cached copy first, then the network answer.
 */
export function useClassPlan(grade: number | undefined, section: string | undefined) {
  const key = `${grade}-${section}`;
  const [list, setList] = useState<Loaded | null>(null);
  const [content, setContent] = useState<LoadedView | null>(null);
  const [chosen, setChosen] = useState<{ key: string; week: number } | null>(null);
  const [version, setVersion] = useState(0);
  const lastRefresh = useRef(0);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastRefresh.current < AUTO_REFRESH_MIN_INTERVAL) return;
      lastRefresh.current = Date.now();
      setVersion((value) => value + 1);
    };
    lastRefresh.current = Date.now();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, []);

  useEffect(() => {
    if (grade === undefined || section === undefined) return;
    let cancelled = false;
    const cached = peekPublishedPlans(grade, section);
    void Promise.resolve(cached).then((plans) => { if (plans && !cancelled) setList({ key, plans, failed: false }); });
    fetchPublishedPlans(grade, section)
      .then((plans) => { if (!cancelled) setList({ key, plans, failed: false }); })
      .catch(() => { if (!cancelled && !cached) setList({ key, plans: [], failed: true }); });
    return () => { cancelled = true; };
  }, [grade, key, section, version]);

  const current = list?.key === key ? list : null;
  const plan = useMemo(() => {
    if (!current) return null;
    return (chosen?.key === key && current.plans.find((item) => item.weekNumber === chosen.week)) || defaultPlan(current.plans);
  }, [chosen, current, key]);

  useEffect(() => {
    if (!plan) return;
    let cancelled = false;
    const cached = peekPlanBundle(plan.id);
    void Promise.resolve(cached).then((bundle) => { if (bundle && !cancelled) setContent({ planId: plan.id, view: buildPlanView(plan, bundle), failed: false }); });
    fetchPlanBundle(plan)
      .then((bundle) => { if (!cancelled) setContent({ planId: plan.id, view: buildPlanView(plan, bundle), failed: false }); })
      .catch((error) => { if (!cancelled && (!cached || error instanceof PlanUnavailableError)) setContent({ planId: plan.id, view: null, failed: true }); });
    return () => { cancelled = true; };
  }, [plan, version]);

  const shown = plan && content?.planId === plan.id ? content : null;
  return {
    plans: current?.plans ?? [], plan, view: shown?.view ?? null, version,
    loading: !current || Boolean(plan && !shown), failed: Boolean(current?.failed || shown?.failed),
    chooseWeek: (week: number) => setChosen({ key, week }),
    retry: () => { setList(null); setContent(null); setVersion((value) => value + 1); },
  };
}
