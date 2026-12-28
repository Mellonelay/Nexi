import { createFileRoute, useRouterState } from "@tanstack/react-router";
import { useAdminProfileIdentity } from "@/admin/data/profile-identity";
import { FormEvent, useEffect, useRef, useState } from "react";
import { PageHeader } from "@/admin/components/PageHeader";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { ProviderBadge } from "@/admin/components/ProviderBadge";
import { LoadingSkeleton, ErrorState } from "@/admin/components/states";
import { useAdminData, useAdminQuery } from "@/admin/data/context";
import { useAdminSession } from "@/admin/session/session";
import { useConfigurationRecovery } from "@/admin/data/use-configuration-recovery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MiningPlan } from "@/admin/types";

const MAX_MINING_PLAN_COUNT = 7;

export const Route = createFileRoute("/mining")({ component: Page });

const validPlanDecimal = (value: string) =>
  value.length <= 80 && /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value);

function planMaximumAtLeastMinimum(maximum: string, minimum: string): boolean {
  if (!validPlanDecimal(maximum) || !validPlanDecimal(minimum)) return false;
  const [maxWhole, maxFraction = ""] = maximum.split(".");
  const [minWhole, minFraction = ""] = minimum.split(".");
  if (maxWhole.length !== minWhole.length) return maxWhole.length > minWhole.length;
  if (maxWhole !== minWhole) return maxWhole > minWhole;
  const scale = Math.max(maxFraction.length, minFraction.length);
  return maxFraction.padEnd(scale, "0") >= minFraction.padEnd(scale, "0");
}

function Page() {
  return (
    <RouteGuard permission="mining.view">
      <Inner />
    </RouteGuard>
  );
}
function Inner() {
  const provider = useAdminData();
  const session = useAdminSession();
  const profileIdFor = useAdminProfileIdentity();
  const query = useAdminQuery("listMiningPlans", (p) => p.listMiningPlans());
  const subscriptionsQuery = useAdminQuery("listMiningSubscriptions", (p) =>
    p.listMiningSubscriptions(),
  );
  const reference = useRouterState({
    select: (state) => {
      const value = (state.location.search as { reference?: unknown }).reference;
      return typeof value === "string" ? value : undefined;
    },
  });
  const [editing, setEditing] = useState<MiningPlan | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [name, setName] = useState("");
  const [dailyYield, setDailyYield] = useState("0.001");
  const [lockupPeriod, setLockupPeriod] = useState("30");
  const [minDeposit, setMinDeposit] = useState("100");
  const [maxDeposit, setMaxDeposit] = useState("100000");
  const [isActive, setIsActive] = useState(true);
  const [message, setMessage] = useState("");
  const pendingOriginal = useConfigurationRecovery(
    session.identityStatus === "ready" ? session.actorId : null,
    "mining",
    (resolution) => {
      if (savingRef.current) return;
      setEditing(null);
      setName("");
      setIsActive(true);
      setMessage(
        resolution === "accepted"
          ? "Original plan request confirmed. Review current plans before another change."
          : resolution === "rejected"
            ? "Original plan request rejected. Review current plans before another change."
            : "Original saved request changed. Review current plans before another change.",
      );
      query.refresh();
    },
  );
  const canEdit = session.can("mining.edit");
  const planCount = query.data?.length ?? 0;
  useEffect(() => {
    if (!reference) return;
    document.getElementById("mining-" + reference)?.scrollIntoView({ block: "center" });
  }, [reference, subscriptionsQuery.data]);
  if (query.loading) return <LoadingSkeleton rows={5} />;
  if (query.error)
    return <ErrorState title="Could not load mining plans" description={query.error.message} />;
  const ctx = {
    actorId: session.actorId ?? undefined,
    reviewedConfiguration: editing,
    actor: session.actorName,
    role: session.roleId,
    environment: session.environment,
    reason: "Mining product administration",
  } as const;
  const reset = () => {
    setEditing(null);
    setName("");
    setIsActive(true);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (savingRef.current || pendingOriginal) return;
    if (
      !canEdit ||
      (!editing && planCount >= MAX_MINING_PLAN_COUNT) ||
      !name.trim() ||
      !Number.isInteger(Number(lockupPeriod)) ||
      Number(lockupPeriod) < 1 ||
      !validPlanDecimal(dailyYield) ||
      !validPlanDecimal(minDeposit) ||
      !planMaximumAtLeastMinimum(maxDeposit, minDeposit)
    ) {
      setMessage("Enter a valid plan name, duration, payout and deposit limits.");
      return;
    }
    const payload = {
      name: name.trim(),
      currency: editing?.currency ?? "USDT",
      dailyYield,
      lockupPeriod: Number(lockupPeriod),
      minDeposit,
      maxDeposit,
      isActive,
    };
    savingRef.current = true;
    setSaving(true);
    try {
      const result = editing
        ? await provider.updateMiningPlan(editing.id, payload, ctx)
        : await provider.createMiningPlan(payload, ctx);
      if (result.ok) {
        reset();
        query.refresh();
        setMessage("Mining plan saved.");
      } else {
        setMessage("Mining plan was not saved.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Mining plan save not confirmed.");
      query.refresh();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Mining"
        description="Administer backend-defined mining products, lock terms, yield and limits."
        badges={
          <>
            <ProviderBadge />
            <StatusBadge tone="info">Ledger-backed product control</StatusBadge>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <section className="space-y-3">
          {(query.data ?? []).map((plan) => (
            <article key={plan.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{plan.name}</h2>
                  <p className="text-xs text-muted-foreground">
                    {plan.currency} · {plan.lockupPeriod} days · daily rate {plan.dailyYield} ×
                    principal
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone={plan.isActive ? "success" : "neutral"}>
                    {plan.isActive ? "active" : "disabled"}
                  </StatusBadge>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!canEdit || saving || pendingOriginal}
                    onClick={() => {
                      if (savingRef.current || pendingOriginal) return;
                      setEditing(plan);
                      setName(plan.name);
                      setDailyYield(plan.dailyYield);
                      setLockupPeriod(String(plan.lockupPeriod));
                      setMinDeposit(plan.minDeposit);
                      setMaxDeposit(plan.maxDeposit);
                      setIsActive(plan.isActive);
                    }}
                  >
                    Edit
                  </Button>
                </div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Limits: {plan.minDeposit} – {plan.maxDeposit}
              </p>
            </article>
          ))}
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="font-semibold">Subscriptions and rewards</h2>
            {subscriptionsQuery.data?.length ? (
              subscriptionsQuery.data.map((row) => (
                <div
                  key={row.id}
                  id={"mining-" + row.id}
                  className={
                    "mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm " +
                    (reference === row.id ? "border-primary bg-primary/5" : "border-border")
                  }
                >
                  {reference === row.id ? (
                    <p className="w-full text-xs font-medium text-primary">
                      Opened from operator alert
                    </p>
                  ) : null}
                  <span className="min-w-0 break-words">
                    {row.userEmail || "Customer"} · {row.planName || "Plan unavailable"}
                    <span className="mt-1 block break-all font-mono text-xs text-muted-foreground">
                      Profile ID: {profileIdFor(row.userId)}
                    </span>
                  </span>
                  <span className="font-mono">
                    {row.amount} {row.currency} · rewards {row.totalRewards}
                  </span>
                  <StatusBadge tone={row.status === "ACTIVE" ? "success" : "neutral"}>
                    {row.status}
                  </StatusBadge>
                </div>
              ))
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No subscription records returned.
              </p>
            )}
          </div>
        </section>
        <form onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-card p-4">
          <h2 className="font-semibold">{editing ? "Edit plan" : "Create plan"}</h2>
          <p className="text-xs text-muted-foreground">
            {planCount} of {MAX_MINING_PLAN_COUNT} plans configured. Disabled plans count toward the
            limit.
          </p>
          {!editing && planCount >= MAX_MINING_PLAN_COUNT && (
            <p role="status" className="text-sm text-amber-700">
              The seven-plan maximum is reached. Edit an existing plan to change its terms or
              status.
            </p>
          )}
          <label htmlFor="mining-plan-name" className="text-xs font-medium">
            Plan name
          </label>
          <Input
            id="mining-plan-name"
            placeholder="Plan name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={!canEdit || saving || pendingOriginal}
          />
          <label htmlFor="mining-daily-payout" className="text-xs font-medium">
            Daily yield rate (fraction of principal per day; 0.005 = 0.5%)
          </label>
          <Input
            id="mining-daily-payout"
            placeholder="Daily yield"
            value={dailyYield}
            onChange={(event) => setDailyYield(event.target.value)}
            disabled={!canEdit || saving || pendingOriginal}
          />
          <label htmlFor="mining-plan-duration" className="text-xs font-medium">
            Plan duration (days)
          </label>
          <Input
            id="mining-plan-duration"
            placeholder="Lockup days"
            value={lockupPeriod}
            onChange={(event) => setLockupPeriod(event.target.value)}
            disabled={!canEdit || saving || pendingOriginal}
          />
          <label htmlFor="mining-minimum-deposit" className="text-xs font-medium">
            Minimum deposit
          </label>
          <Input
            id="mining-minimum-deposit"
            placeholder="Minimum deposit"
            value={minDeposit}
            onChange={(event) => setMinDeposit(event.target.value)}
            disabled={!canEdit || saving || pendingOriginal}
          />
          <label htmlFor="mining-maximum-deposit" className="text-xs font-medium">
            Maximum deposit
          </label>
          <Input
            id="mining-maximum-deposit"
            placeholder="Maximum deposit"
            value={maxDeposit}
            onChange={(event) => setMaxDeposit(event.target.value)}
            disabled={!canEdit || saving || pendingOriginal}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              disabled={!canEdit || saving || pendingOriginal}
            />
            Plan enabled
          </label>
          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={
                !canEdit ||
                saving ||
                pendingOriginal ||
                (!editing && planCount >= MAX_MINING_PLAN_COUNT)
              }
            >
              {editing ? "Save changes" : "Create plan"}
            </Button>
            {editing && (
              <Button
                type="button"
                variant="outline"
                disabled={saving || pendingOriginal}
                onClick={reset}
              >
                Cancel
              </Button>
            )}
          </div>
          {pendingOriginal && (
            <p role="status" className="text-sm text-muted-foreground">
              Resolve the original plan request in the recovery panel before another change.
            </p>
          )}
          {message && (
            <p role="status" className="text-sm text-muted-foreground">
              {message}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
