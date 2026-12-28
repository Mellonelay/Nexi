import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useConfigurationRecovery } from "@/admin/data/use-configuration-recovery";
import { PageHeader } from "@/admin/components/PageHeader";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { ProviderBadge } from "@/admin/components/ProviderBadge";
import {
  DataTable,
  type DataTableColumn,
  type DataTableFilter,
} from "@/admin/components/DataTable";
import { DetailDrawer } from "@/admin/components/DetailDrawer";
import { FormDrawer } from "@/admin/components/FormDrawer";
import { ConsequentialActionDialog } from "@/admin/components/ConsequentialActionDialog";
import { AuditTimeline } from "@/admin/components/AuditTimeline";
import { LoadingSkeleton, ErrorState } from "@/admin/components/states";
import { useAdminData, useAdminQuery } from "@/admin/data/context";
import { useAdminSession } from "@/admin/session/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { Network } from "@/admin/types";

export const Route = createFileRoute("/networks")({ component: Page });

function Page() {
  return (
    <RouteGuard permission="networks.view">
      <Inner />
    </RouteGuard>
  );
}

function Inner() {
  const provider = useAdminData();
  const session = useAdminSession();
  const q = useAdminQuery("listNetworks", (p) => p.listNetworks());
  const assetsQ = useAdminQuery(
    "listDepositAssets",
    (p) =>
      session.can("assets.view") && p.listDepositAssets
        ? p.listDepositAssets()
        : Promise.resolve([]),
    [session.roleId],
  );
  const [creating, setCreating] = useState<"asset" | "network" | null>(null);
  const [newCurrencyId, setNewCurrencyId] = useState("");
  const [newSymbol, setNewSymbol] = useState("");
  const [newName, setNewName] = useState("");
  const [newLogo, setNewLogo] = useState("");
  const [newCode, setNewCode] = useState("");
  const [editingAsset, setEditingAsset] = useState<{
    id: number;
    symbol: string;
    name: string;
    logo?: string;
    reviewedConfiguration?: string;
  } | null>(null);
  const [editAssetName, setEditAssetName] = useState("");
  const [editAssetLogo, setEditAssetLogo] = useState("");
  const [editAssetReason, setEditAssetReason] = useState("");
  const [editAssetError, setEditAssetError] = useState("");
  const [createReason, setCreateReason] = useState("");
  const [createError, setCreateError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Network | null>(null);
  const [toggling, setToggling] = useState<Network | null>(null);
  const [addingAddress, setAddingAddress] = useState<Network | null>(null);
  const [disablingAddress, setDisablingAddress] = useState<{
    network: Network;
    addressId: string;
    address: string;
    isActive: boolean;
    reviewedConfiguration?: string;
  } | null>(null);
  const [capabilityChange, setCapabilityChange] = useState<{
    net: Network;
    direction: "deposit" | "withdraw";
  } | null>(null);

  const pendingOriginal = useConfigurationRecovery(
    session.actorId ?? null,
    "wallet",
    (resolution, kind) => {
      if (resolution !== "rejected") {
        if (kind === "wallet-currency-create" || kind === "wallet-network-create")
          setCreating(null);
        if (kind === "wallet-currency-update") {
          setEditingAsset(null);
          setEditing(null);
        }
        if (kind === "network-state") setToggling(null);
        if (kind === "wallet-network-update") setCapabilityChange(null);
        if (kind === "wallet-address-create") setAddingAddress(null);
        if (kind === "wallet-address-state") setDisablingAddress(null);
      }
      q.refresh();
      assetsQ.refresh();
    },
  );

  const nets = useMemo(() => q.data ?? [], [q.data]);
  const selected = useMemo(
    () => (selectedId ? (nets.find((n) => n.id === selectedId) ?? null) : null),
    [nets, selectedId],
  );

  if (q.loading)
    return (
      <Shell>
        <LoadingSkeleton rows={5} />
      </Shell>
    );
  if (q.error)
    return (
      <Shell>
        <ErrorState title="Could not load networks" description={q.error.message} />
      </Shell>
    );

  const canEdit = session.can("deposit_wallet.edit");
  const canCreate = canEdit && !!provider.createDepositAsset && !!provider.createDepositNetwork;
  const createValid =
    createReason.trim().length >= 6 &&
    newName.trim().length >= 2 &&
    (creating === "asset"
      ? /^[A-Z0-9._-]{2,20}$/.test(newSymbol.trim().toUpperCase()) &&
        (!newLogo.trim() || /^https:\/\//i.test(newLogo.trim()))
      : creating === "network" &&
        Number(newCurrencyId) > 0 &&
        /^[A-Z0-9_-]{2,32}$/.test(newCode.trim().toUpperCase()));

  const columns: DataTableColumn<Network>[] = [
    {
      key: "asset",
      header: "Asset",
      sortValue: (n) => n.assetSymbol,
      cell: (n) => <span className="mono text-sm font-medium text-primary">{n.assetSymbol}</span>,
    },
    {
      key: "name",
      header: "Network",
      sortValue: (n) => n.name,
      cell: (n) => <span className="text-sm">{n.name}</span>,
    },
    {
      key: "chain",
      header: "Chain ID",
      sortValue: (n) => n.chainId,
      cell: (n) => <span className="mono text-xs">{n.chainId}</span>,
    },
    {
      key: "contract",
      header: "Contract",
      cell: (n) =>
        n.contract ? (
          <span className="mono text-[11px] text-muted-foreground">{n.contract}</span>
        ) : (
          <span className="text-xs italic text-muted-foreground">native</span>
        ),
    },
    {
      key: "conf",
      header: "Confs",
      align: "right",
      sortValue: (n) => n.confirmations,
      cell: (n) => <span className="mono text-xs">{n.confirmations}</span>,
    },
    {
      key: "minWd",
      header: "Min WD",
      align: "right",
      cell: (n) => <span className="mono text-xs">{n.minWithdrawal}</span>,
    },
    {
      key: "fee",
      header: "WD fee",
      align: "right",
      cell: (n) => <span className="mono text-xs">{n.withdrawalFee}</span>,
    },
    {
      key: "state",
      header: "State",
      cell: (n) => (
        <StatusBadge tone={n.enabled ? "success" : "neutral"}>
          {n.enabled ? "enabled" : "disabled"}
        </StatusBadge>
      ),
    },
  ];

  const filters: DataTableFilter<Network>[] = [
    {
      key: "state",
      label: "state",
      options: [
        { value: "enabled", label: "Enabled" },
        { value: "disabled", label: "Disabled" },
      ],
      match: (n, v) => (v === "enabled" ? n.enabled : !n.enabled),
    },
  ];

  return (
    <Shell>
      {!canEdit && (
        <p role="status" className="mb-3 text-sm text-muted-foreground">
          Only Super Admin can modify Deposit Wallet Settings. You can inspect the current
          configuration.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={!canCreate || pendingOriginal}
          onClick={() => {
            setCreating("asset");
            setCreateError("");
            setCreateReason("");
            setNewName("");
            setNewSymbol("");
            setNewLogo("");
          }}
        >
          Add deposit asset
        </Button>
        <Button
          disabled={!canCreate || pendingOriginal || assetsQ.loading || !assetsQ.data?.length}
          onClick={() => {
            setCreating("network");
            setCreateError("");
            setCreateReason("");
            setNewName("");
            setNewCode("");
            setNewCurrencyId(String(assetsQ.data?.[0]?.id ?? ""));
          }}
        >
          Add deposit network
        </Button>
      </div>
      <section
        className="space-y-2 rounded-xl border border-border bg-card p-3"
        aria-labelledby="configured-assets-heading"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="configured-assets-heading" className="text-sm font-semibold">
              Deposit assets
            </h2>
            <p className="text-xs text-muted-foreground">
              Assets and logos shown in the Public deposit flow.
            </p>
          </div>
          <span className="text-xs text-muted-foreground">
            {assetsQ.data?.length ?? 0} configured
          </span>
        </div>
        {assetsQ.error ? (
          <p className="text-sm text-destructive">
            Could not load deposit assets: {assetsQ.error.message}
          </p>
        ) : assetsQ.loading ? (
          <p className="text-xs text-muted-foreground">Loading deposit assets…</p>
        ) : (assetsQ.data ?? []).length === 0 ? (
          <p className="text-xs text-muted-foreground">No deposit assets are configured.</p>
        ) : (
          <div className="divide-y divide-border">
            {(assetsQ.data ?? []).map((asset) => (
              <div
                key={asset.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {asset.name} <span className="font-mono text-primary">{asset.symbol}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {asset.logo ? "Logo configured" : "No logo configured"}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    !canEdit ||
                    pendingOriginal ||
                    !provider.updateDepositAsset ||
                    !asset.reviewedConfiguration
                  }
                  onClick={() => {
                    setEditingAsset(asset);
                    setEditAssetName(asset.name);
                    setEditAssetLogo(asset.logo ?? "");
                    setEditAssetReason("");
                    setEditAssetError("");
                  }}
                >
                  Edit asset
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
      <FormDrawer
        open={canEdit && creating !== null}
        onOpenChange={(open) => {
          if (!open) setCreating(null);
        }}
        title={creating === "asset" ? "Add deposit asset" : "Add deposit network"}
        description="Configure a deposit destination from canonical wallet assets. New assets start with deposits and withdrawals disabled."
        submitLabel="Create"
        submitDisabled={!createValid || !canCreate || pendingOriginal}
        testId="create-deposit-configuration"
        onSubmit={async () => {
          if (!canCreate || !creating || !createValid) return;
          const ctx = {
            actor: session.actorName,
            actorId: session.actorId ?? undefined,
            role: session.roleId,
            environment: session.environment,
            reason: createReason.trim(),
          };
          try {
            const result =
              creating === "asset"
                ? await provider.createDepositAsset?.(
                    {
                      symbol: newSymbol.trim().toUpperCase(),
                      name: newName.trim(),
                      ...(newLogo.trim() ? { logo: newLogo.trim() } : {}),
                    },
                    ctx,
                  )
                : await provider.createDepositNetwork?.(
                    {
                      currencyId: Number(newCurrencyId),
                      code: newCode.trim().toUpperCase(),
                      name: newName.trim(),
                    },
                    ctx,
                  );
            if (!result?.ok || !result.auditId)
              throw new Error("Configuration receipt was not confirmed");
            assetsQ.refresh();
            q.refresh();
            setCreating(null);
          } catch (error) {
            setCreateError(error instanceof Error ? error.message : "Configuration was not saved");
          }
        }}
      >
        {creating === "network" ? (
          <>
            <label className="text-xs" htmlFor="deposit-currency">
              Deposit asset
            </label>
            <select
              id="deposit-currency"
              className="h-10 rounded-md border border-input bg-background px-3"
              value={newCurrencyId}
              onChange={(event) => setNewCurrencyId(event.target.value)}
            >
              <option value="">Select asset</option>
              {(assetsQ.data ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.symbol} — {item.name}
                </option>
              ))}
            </select>
            <label className="text-xs" htmlFor="deposit-network-code">
              Network code
            </label>
            <Input
              id="deposit-network-code"
              value={newCode}
              placeholder="ERC20"
              onChange={(event) => setNewCode(event.target.value)}
            />
          </>
        ) : (
          <>
            <label className="text-xs" htmlFor="deposit-asset-symbol">
              Asset symbol
            </label>
            <Input
              id="deposit-asset-symbol"
              value={newSymbol}
              placeholder="USDT"
              onChange={(event) => setNewSymbol(event.target.value)}
            />
          </>
        )}
        <label className="text-xs" htmlFor="deposit-config-name">
          {creating === "network" ? "Network name" : "Asset name"}
        </label>
        <Input
          id="deposit-config-name"
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
        />
        {creating === "asset" ? (
          <>
            <label className="text-xs" htmlFor="deposit-asset-logo">
              Asset logo URL (HTTPS)
            </label>
            <Input
              id="deposit-asset-logo"
              type="url"
              inputMode="url"
              value={newLogo}
              placeholder="https://example.com/asset.svg"
              onChange={(event) => setNewLogo(event.target.value)}
            />
          </>
        ) : null}
        <label className="text-xs" htmlFor="deposit-config-reason">
          Reason (audited)
        </label>
        <Input
          id="deposit-config-reason"
          value={createReason}
          onChange={(event) => setCreateReason(event.target.value)}
        />
        {createError ? (
          <p role="alert" className="text-sm text-destructive">
            {createError}
          </p>
        ) : null}
      </FormDrawer>
      <FormDrawer
        open={canEdit && editingAsset !== null}
        onOpenChange={(open) => {
          if (!open) setEditingAsset(null);
        }}
        title={editingAsset ? `Edit ${editingAsset.symbol} deposit asset` : "Edit deposit asset"}
        description="Update the asset name or logo used by Public deposit screens. Changes are audited."
        submitLabel="Save asset"
        submitDisabled={
          !editingAsset ||
          !editingAsset.reviewedConfiguration ||
          pendingOriginal ||
          !canEdit ||
          editAssetName.trim().length < 2 ||
          editAssetReason.trim().length < 6 ||
          (!!editAssetLogo.trim() && !/^https:\/\//i.test(editAssetLogo.trim()))
        }
        testId="edit-deposit-asset"
        onSubmit={async () => {
          if (!canEdit || !editingAsset || !provider.updateDepositAsset) return;
          try {
            const result = await provider.updateDepositAsset(
              editingAsset.id,
              { name: editAssetName.trim(), logo: editAssetLogo.trim() || null },
              {
                actor: session.actorName,
                actorId: session.actorId ?? undefined,
                role: session.roleId,
                environment: session.environment,
                reason: editAssetReason.trim(),
                reviewedConfiguration: editingAsset.reviewedConfiguration,
              },
            );
            if (!result.ok || !result.auditId) throw new Error("Asset receipt was not confirmed");
            assetsQ.refresh();
            q.refresh();
            setEditingAsset(null);
          } catch (error) {
            setEditAssetError(error instanceof Error ? error.message : "Asset was not saved");
          }
        }}
      >
        <label className="text-xs" htmlFor="edit-deposit-asset-name">
          Asset name
        </label>
        <Input
          id="edit-deposit-asset-name"
          value={editAssetName}
          onChange={(event) => setEditAssetName(event.target.value)}
        />
        <label className="text-xs" htmlFor="edit-deposit-asset-logo">
          Asset logo URL (HTTPS)
        </label>
        <Input
          id="edit-deposit-asset-logo"
          type="url"
          inputMode="url"
          value={editAssetLogo}
          placeholder="https://example.com/asset.svg"
          onChange={(event) => setEditAssetLogo(event.target.value)}
        />
        <label className="text-xs" htmlFor="edit-deposit-asset-reason">
          Reason (audited)
        </label>
        <Input
          id="edit-deposit-asset-reason"
          value={editAssetReason}
          onChange={(event) => setEditAssetReason(event.target.value)}
        />
        {editAssetError ? (
          <p role="alert" className="text-sm text-destructive">
            {editAssetError}
          </p>
        ) : null}
      </FormDrawer>
      <DataTable
        data={nets}
        columns={columns}
        filters={filters}
        searchable={(n) => `${n.assetSymbol} ${n.name} ${n.chainId} ${n.contract ?? ""}`}
        searchPlaceholder="Search asset, network, chain, contract…"
        rowKey={(n) => n.id}
        onRowClick={(n) => setSelectedId(n.id)}
        rowActions={(n) => (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              data-testid={`net-inspect-${n.id}`}
              onClick={() => setSelectedId(n.id)}
            >
              Inspect
            </Button>
            <Button
              variant="outline"
              size="sm"
              data-testid={`net-edit-${n.id}`}
              disabled={!canEdit || pendingOriginal}
              onClick={() => setEditing(n)}
            >
              Edit
            </Button>
            <Button
              variant={n.enabled ? "destructive" : "default"}
              size="sm"
              disabled={!canEdit || pendingOriginal}
              data-testid={`net-toggle-${n.id}`}
              onClick={() => setToggling(n)}
            >
              {n.enabled ? "Disable" : "Enable"}
            </Button>
          </div>
        )}
      />

      <DetailDrawer
        open={!!selected}
        onOpenChange={(o) => {
          if (!o) setSelectedId(null);
        }}
        title={
          selected ? (
            <span>
              {selected.name} <span className="mono text-primary">({selected.assetSymbol})</span>
            </span>
          ) : (
            ""
          )
        }
        subtitle={selected ? `${selected.chainId} · ${selected.id}` : undefined}
        badges={
          selected ? (
            <StatusBadge tone={selected.enabled ? "success" : "neutral"}>
              {selected.enabled ? "enabled" : "disabled"}
            </StatusBadge>
          ) : null
        }
        sections={
          selected
            ? [
                {
                  id: "chain",
                  title: "Chain",
                  fields: [
                    { label: "Network", value: selected.name },
                    { label: "Asset", value: selected.assetSymbol, mono: true },
                    { label: "Chain ID", value: selected.chainId, mono: true },
                    { label: "Decimals", value: String(selected.decimals), mono: true },
                    { label: "Contract", value: selected.contract ?? "native", mono: true },
                    {
                      label: "Explorer",
                      value: (
                        <a
                          href={selected.explorer}
                          className="text-primary hover:underline"
                          target="_blank"
                          rel="noreferrer"
                        >
                          {selected.explorer}
                        </a>
                      ),
                    },
                  ],
                },
                {
                  id: "limits",
                  title: "Deposit & withdrawal",
                  fields: [
                    { label: "Min deposit", value: selected.minDeposit, mono: true },
                    { label: "Min withdrawal", value: selected.minWithdrawal, mono: true },
                    { label: "Withdrawal fee", value: selected.withdrawalFee, mono: true },
                    {
                      label: "Required confirmations",
                      value: String(selected.confirmations),
                      mono: true,
                    },
                    {
                      label: "Deposit state",
                      value: (
                        <StatusBadge tone={selected.depositEnabled ? "success" : "neutral"}>
                          {selected.depositEnabled ? "enabled" : "disabled"}
                        </StatusBadge>
                      ),
                    },
                    {
                      label: "Withdrawal state",
                      value: (
                        <StatusBadge tone={selected.withdrawEnabled ? "success" : "neutral"}>
                          {selected.withdrawEnabled ? "enabled" : "disabled"}
                        </StatusBadge>
                      ),
                    },
                  ],
                },
                {
                  id: "capabilities",
                  title: "Asset and network gates",
                  fields: [
                    {
                      label: "Asset-wide deposit gate",
                      value: selected.currencyDepositEnabled === true ? "Enabled" : "Disabled",
                    },
                    {
                      label: "Asset-wide withdrawal gate",
                      value: selected.currencyWithdrawEnabled === true ? "Enabled" : "Disabled",
                    },
                    {
                      label: "Network deposit gate",
                      value: (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={
                            !canEdit ||
                            pendingOriginal ||
                            !selected.networkReviewedConfiguration ||
                            !provider.updateWalletNetworkCapabilities
                          }
                          onClick={() =>
                            setCapabilityChange({ net: selected, direction: "deposit" })
                          }
                        >
                          {selected.networkDepositEnabled
                            ? "Disable network deposits"
                            : "Enable network deposits"}
                        </Button>
                      ),
                    },
                    {
                      label: "Network withdrawal gate",
                      value: (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={
                            !canEdit ||
                            pendingOriginal ||
                            !selected.networkReviewedConfiguration ||
                            !provider.updateWalletNetworkCapabilities
                          }
                          onClick={() =>
                            setCapabilityChange({ net: selected, direction: "withdraw" })
                          }
                        >
                          {selected.networkWithdrawEnabled
                            ? "Disable network withdrawals"
                            : "Enable network withdrawals"}
                        </Button>
                      ),
                    },
                  ],
                },
                {
                  id: "deposit-addresses",
                  title: "Deposit destinations",
                  content: (
                    <div className="space-y-2">
                      {(selected.depositAddresses ?? []).length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          No deposit address is configured.
                        </p>
                      ) : (
                        (selected.depositAddresses ?? []).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-start justify-between gap-3 rounded-md border border-border/60 bg-background/40 p-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium">
                                {item.network}
                                {item.label ? ` · ${item.label}` : ""}
                                <span className="ml-2">
                                  <StatusBadge tone={item.isActive ? "success" : "neutral"}>
                                    {item.isActive ? "active" : "disabled"}
                                  </StatusBadge>
                                </span>
                              </p>
                              <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
                                {item.address}
                              </p>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={
                                !canEdit ||
                                pendingOriginal ||
                                !item.reviewedConfiguration ||
                                !provider.setDepositAddressState
                              }
                              onClick={() =>
                                setDisablingAddress({
                                  network: selected,
                                  addressId: item.id,
                                  address: item.address,
                                  isActive: item.isActive,
                                  reviewedConfiguration: item.reviewedConfiguration,
                                })
                              }
                            >
                              {item.isActive ? "Disable" : "Enable"}
                            </Button>
                          </div>
                        ))
                      )}
                    </div>
                  ),
                },
                {
                  id: "audit",
                  title: "Audit timeline",
                  content: <AuditTimeline targetId={selected.id} heading="" limit={15} />,
                },
              ]
            : []
        }
        actions={
          selected ? (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={!canEdit || !selected.currencyId}
                onClick={() => setAddingAddress(selected)}
              >
                Add deposit address
              </Button>
              <Button
                variant="outline"
                size="sm"
                data-testid="net-detail-edit"
                disabled={!canEdit || pendingOriginal}
                onClick={() => setEditing(selected)}
              >
                Edit
              </Button>
              <Button
                variant={selected.enabled ? "destructive" : "default"}
                size="sm"
                disabled={!canEdit || pendingOriginal}
                data-testid="net-detail-toggle"
                onClick={() => setToggling(selected)}
              >
                {selected.enabled ? "Disable" : "Enable"}
              </Button>
            </>
          ) : null
        }
      />

      <DepositAddressForm
        net={canEdit ? addingAddress : null}
        onClose={() => setAddingAddress(null)}
        onSubmit={async (input, reason) => {
          if (!canEdit || !addingAddress?.currencyId) return;
          try {
            const result = await provider.addDepositAddress(addingAddress.currencyId, input, {
              actor: session.actorName,
              actorId: session.actorId ?? undefined,
              role: session.roleId,
              environment: session.environment,
              reason,
            });
            if (!result.ok || !result.auditId) throw new Error("Destination receipt not confirmed");
          } finally {
            q.refresh();
          }
        }}
      />

      {canEdit && disablingAddress ? (
        <ConsequentialActionDialog
          open
          onOpenChange={(open) => {
            if (!open) setDisablingAddress(null);
          }}
          title={disablingAddress.isActive ? "Disable deposit address" : "Enable deposit address"}
          description="Change this destination without deleting its history. Public availability also depends on the asset and network gates."
          target={<span className="break-all font-mono text-xs">{disablingAddress.address}</span>}
          targetId={disablingAddress.addressId}
          action="networks.deposit-address.state"
          permission="deposit_wallet.edit"
          currentState={
            <StatusBadge tone={disablingAddress.isActive ? "success" : "neutral"}>
              {disablingAddress.isActive ? "active" : "disabled"}
            </StatusBadge>
          }
          proposedState={
            <StatusBadge tone={disablingAddress.isActive ? "neutral" : "success"}>
              {disablingAddress.isActive ? "disabled" : "active"}
            </StatusBadge>
          }
          destructive={disablingAddress.isActive}
          submitLabel={disablingAddress.isActive ? "Disable address" : "Enable address"}
          successMessage="Deposit address change recorded"
          onConfirm={async (reason) => {
            if (!provider.setDepositAddressState)
              throw new Error("Deposit address state control unavailable");
            try {
              return await provider.setDepositAddressState(
                disablingAddress.addressId,
                !disablingAddress.isActive,
                {
                  actor: session.actorName,
                  actorId: session.actorId ?? undefined,
                  role: session.roleId,
                  environment: session.environment,
                  reason,
                  reviewedConfiguration: disablingAddress.reviewedConfiguration,
                },
              );
            } finally {
              q.refresh();
            }
          }}
          onSuccess={() => {
            setDisablingAddress(null);
            q.refresh();
          }}
        />
      ) : null}

      <NetworkEditForm
        net={canEdit ? editing : null}
        pendingOriginal={pendingOriginal}
        onClose={() => setEditing(null)}
        onSubmit={async (patch, reason) => {
          if (!canEdit || !editing) return;
          try {
            const result = await provider.updateNetwork(editing.id, patch, {
              actor: session.actorName,
              actorId: session.actorId ?? undefined,
              role: session.roleId,
              environment: session.environment,
              reason,
              reviewedConfiguration: {
                networkId: editing.id,
                currencyId: editing.currencyId,
                token: editing.currencyReviewedConfiguration,
              },
            });
            if (!result.ok || !result.auditId)
              throw new Error("Asset-wide wallet configuration receipt not confirmed");
          } finally {
            q.refresh();
            assetsQ.refresh();
          }
        }}
      />

      {canEdit && capabilityChange && provider.updateWalletNetworkCapabilities ? (
        <ConsequentialActionDialog
          open
          onOpenChange={(open) => {
            if (!open) setCapabilityChange(null);
          }}
          title={`Change network ${capabilityChange.direction === "deposit" ? "deposit" : "withdrawal"} gate`}
          description="This changes only the selected network capability. It does not change the asset-wide setting or other networks."
          target={`${capabilityChange.net.assetSymbol} · ${capabilityChange.net.name}`}
          targetId={capabilityChange.net.id}
          action="networks.capability"
          permission="deposit_wallet.edit"
          currentState={
            (
              capabilityChange.direction === "deposit"
                ? capabilityChange.net.networkDepositEnabled
                : capabilityChange.net.networkWithdrawEnabled
            )
              ? "enabled"
              : "disabled"
          }
          proposedState={
            (
              capabilityChange.direction === "deposit"
                ? capabilityChange.net.networkDepositEnabled
                : capabilityChange.net.networkWithdrawEnabled
            )
              ? "disabled"
              : "enabled"
          }
          onConfirm={async (reason) => {
            const n = capabilityChange.net;
            const deposit = capabilityChange.direction === "deposit";
            try {
              return await provider.updateWalletNetworkCapabilities!(
                n.id,
                deposit
                  ? { depositEnabled: !n.networkDepositEnabled }
                  : { withdrawEnabled: !n.networkWithdrawEnabled },
                {
                  actor: session.actorName,
                  actorId: session.actorId ?? undefined,
                  role: session.roleId,
                  environment: session.environment,
                  reason,
                  reviewedConfiguration: n.networkReviewedConfiguration,
                },
              );
            } finally {
              q.refresh();
            }
          }}
          onSuccess={() => setCapabilityChange(null)}
        />
      ) : null}
      {canEdit && toggling ? (
        <ConsequentialActionDialog
          open
          onOpenChange={(o) => {
            if (!o) setToggling(null);
          }}
          title={toggling.enabled ? "Disable network" : "Enable network"}
          description="Disabling stops both capabilities for this network. Enabling restores its network gate without changing individual capability or asset-wide settings."
          target={
            <span>
              {toggling.name} · {toggling.assetSymbol}
            </span>
          }
          targetId={toggling.id}
          action="networks.toggle"
          permission="deposit_wallet.edit"
          currentState={
            <StatusBadge tone={toggling.enabled ? "success" : "neutral"}>
              {toggling.enabled ? "enabled" : "disabled"}
            </StatusBadge>
          }
          proposedState={
            <StatusBadge tone={toggling.enabled ? "neutral" : "success"}>
              {toggling.enabled ? "disabled" : "enabled"}
            </StatusBadge>
          }
          destructive={toggling.enabled}
          submitLabel={toggling.enabled ? "Disable network" : "Enable network"}
          successMessage="Network updated"
          onConfirm={(reason) =>
            provider.toggleNetwork(toggling.id, !toggling.enabled, {
              actor: session.actorName,
              actorId: session.actorId,
              role: session.roleId,
              environment: session.environment,
              reason,
              reviewedConfiguration: toggling.networkReviewedConfiguration,
            })
          }
          onSuccess={() => {
            setToggling(null);
            q.refresh();
          }}
        />
      ) : null}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Networks"
        description="Chain identity, contract, decimals, explorer, confirmations, limits, and fees."
        badges={
          <>
            <ProviderBadge />
          </>
        }
      />
      {children}
    </div>
  );
}

const validCurrencyDecimal = (value: string) =>
  value.length <= 80 && /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value);

function decimalAtLeast(value: string, minimum: string): boolean {
  if (!validCurrencyDecimal(value) || !validCurrencyDecimal(minimum)) return false;
  const [valueWhole, valueFraction = ""] = value.split(".");
  const [minWhole, minFraction = ""] = minimum.split(".");
  if (valueWhole.length !== minWhole.length) return valueWhole.length > minWhole.length;
  if (valueWhole !== minWhole) return valueWhole > minWhole;
  const scale = Math.max(valueFraction.length, minFraction.length);
  return valueFraction.padEnd(scale, "0") >= minFraction.padEnd(scale, "0");
}

function NetworkEditForm({
  net,
  pendingOriginal,
  onClose,
  onSubmit,
}: {
  net: Network | null;
  pendingOriginal: boolean;
  onClose: () => void;
  onSubmit: (
    patch: Partial<
      Pick<
        Network,
        | "decimals"
        | "minDeposit"
        | "maxDeposit"
        | "minWithdrawal"
        | "maxWithdrawal"
        | "withdrawalFee"
        | "confirmations"
        | "depositEnabled"
        | "withdrawEnabled"
      >
    >,
    reason: string,
  ) => Promise<void>;
}) {
  const [state, setState] = useState({
    decimals: 0,
    minDeposit: "",
    maxDeposit: "",
    minWithdrawal: "",
    maxWithdrawal: "",
    withdrawalFee: "",
    confirmations: 0,
    depositEnabled: true,
    withdrawEnabled: true,
  });
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (net) {
      setState({
        decimals: net.decimals,
        minDeposit: net.minDeposit,
        maxDeposit: net.maxDeposit ?? "",
        minWithdrawal: net.minWithdrawal,
        maxWithdrawal: net.maxWithdrawal ?? "",
        withdrawalFee: net.withdrawalFee,
        confirmations: net.confirmations,
        depositEnabled: net.currencyDepositEnabled === true,
        withdrawEnabled: net.currencyWithdrawEnabled === true,
      });
      setReason("");
    }
  }, [net?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const reasonOk = reason.trim().length >= 6;
  const limitsValid =
    validCurrencyDecimal(state.minDeposit) &&
    decimalAtLeast(state.maxDeposit, state.minDeposit) &&
    validCurrencyDecimal(state.minWithdrawal) &&
    decimalAtLeast(state.maxWithdrawal, state.minWithdrawal) &&
    validCurrencyDecimal(state.withdrawalFee);

  return (
    <FormDrawer
      open={!!net}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={net ? `Asset-wide wallet config — ${net.assetSymbol}` : ""}
      description="These limits, precision, fees and asset gates apply to every network of this asset. Network capabilities are controlled separately."
      submitLabel="Save wallet config"
      submitDisabled={
        pendingOriginal ||
        !reasonOk ||
        !limitsValid ||
        !net?.currencyReviewedConfiguration ||
        net.currencyDepositEnabled === undefined ||
        net.currencyWithdrawEnabled === undefined
      }
      onSubmit={async () => {
        await onSubmit(
          {
            decimals: state.decimals,
            minDeposit: state.minDeposit,
            maxDeposit: state.maxDeposit,
            minWithdrawal: state.minWithdrawal,
            maxWithdrawal: state.maxWithdrawal,
            withdrawalFee: state.withdrawalFee,
            confirmations: state.confirmations,
            depositEnabled: state.depositEnabled,
            withdrawEnabled: state.withdrawEnabled,
          },
          reason.trim(),
        );
        onClose();
      }}
      testId="net-edit-drawer"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-center justify-between rounded-md border border-border/60 bg-background/40 px-3 py-2">
          <span className="text-sm">Asset-wide deposits enabled</span>
          <Switch
            checked={state.depositEnabled}
            onCheckedChange={(v) => setState((s) => ({ ...s, depositEnabled: !!v }))}
          />
        </label>
        <label className="flex items-center justify-between rounded-md border border-border/60 bg-background/40 px-3 py-2">
          <span className="text-sm">Asset-wide withdrawals enabled</span>
          <Switch
            checked={state.withdrawEnabled}
            onCheckedChange={(v) => setState((s) => ({ ...s, withdrawEnabled: !!v }))}
          />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Min deposit">
          <Input
            value={state.minDeposit}
            onChange={(e) => setState((s) => ({ ...s, minDeposit: e.target.value }))}
          />
        </Field>
        <Field label="Max deposit">
          <Input
            value={state.maxDeposit}
            onChange={(e) => setState((s) => ({ ...s, maxDeposit: e.target.value }))}
          />
        </Field>
        <Field label="Min withdrawal">
          <Input
            value={state.minWithdrawal}
            onChange={(e) => setState((s) => ({ ...s, minWithdrawal: e.target.value }))}
          />
        </Field>
        <Field label="Max withdrawal">
          <Input
            value={state.maxWithdrawal}
            onChange={(e) => setState((s) => ({ ...s, maxWithdrawal: e.target.value }))}
          />
        </Field>
        <Field label="Withdrawal fee">
          <Input
            value={state.withdrawalFee}
            onChange={(e) => setState((s) => ({ ...s, withdrawalFee: e.target.value }))}
          />
        </Field>
        <Field label="Required confirmations">
          <Input
            type="number"
            min={0}
            value={state.confirmations}
            onChange={(e) => setState((s) => ({ ...s, confirmations: Number(e.target.value) }))}
          />
        </Field>
        <Field label="Decimals">
          <Input
            type="number"
            min={0}
            value={state.decimals}
            onChange={(e) => setState((s) => ({ ...s, decimals: Number(e.target.value) }))}
          />
        </Field>
      </div>
      {!limitsValid ? (
        <p className="text-xs text-destructive">
          Maximum values must be greater than or equal to their minimums; fee cannot be negative.
        </p>
      ) : null}
      <Field label="Reason (auditable, ≥ 6 chars)">
        <textarea
          data-testid="net-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
      </Field>
    </FormDrawer>
  );
}

function DepositAddressForm({
  net,
  onClose,
  onSubmit,
}: {
  net: Network | null;
  onClose: () => void;
  onSubmit: (
    input: { network: string; address: string; label?: string },
    reason: string,
  ) => Promise<void>;
}) {
  const [network, setNetwork] = useState("");
  const [address, setAddress] = useState("");
  const [label, setLabel] = useState("");
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (!net) return;
    setNetwork(net.chainId);
    setAddress("");
    setLabel("");
    setReason("");
  }, [net?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const valid =
    network.trim().length >= 2 && address.trim().length >= 8 && reason.trim().length >= 6;
  return (
    <FormDrawer
      open={!!net}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={net ? `Add deposit address — ${net.assetSymbol}` : ""}
      description="Adds an audited deposit destination to the canonical wallet configuration. Public visibility also requires an enabled currency and network."
      submitLabel="Add deposit address"
      submitDisabled={!valid}
      onSubmit={async () => {
        await onSubmit(
          {
            network: network.trim(),
            address: address.trim(),
            ...(label.trim() ? { label: label.trim() } : {}),
          },
          reason.trim(),
        );
        onClose();
      }}
    >
      <Field label="Network">
        <Input value={network} onChange={(e) => setNetwork(e.target.value)} />
      </Field>
      <Field label="Deposit address">
        <Input value={address} onChange={(e) => setAddress(e.target.value)} className="font-mono" />
      </Field>
      <Field label="Label (optional)">
        <Input value={label} onChange={(e) => setLabel(e.target.value)} />
      </Field>
      <Field label="Reason (auditable, ≥ 6 chars)">
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
        />
      </Field>
    </FormDrawer>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}
