"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { AlertCircle, ClipboardList, FileJson } from "lucide-react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/context/AuthContext";
import { adminService } from "@/services/admin.service";
import { getErrorMessage } from "@/lib/api-error";
import { AuditLog } from "@/types/admin";
import { StatusBadge } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import PageHeader from "@/components/ui/PageHeader";
import Pagination from "@/components/ui/Pagination";
import { TableSkeleton } from "@/components/ui/Skeleton";
import Table, { TableColumn } from "@/components/ui/Table";
import Toolbar from "@/components/ui/Toolbar";

const PAGE_LIMIT = 20;
const META_PREVIEW_LIMIT = 56;

function getActionBadgeStatus(action: string): string {
  const normalized = action.toLowerCase();
  if (
    normalized.includes("delete") ||
    normalized.includes("deactivate") ||
    normalized.includes("cancel")
  ) {
    return "cancelled";
  }
  if (normalized.includes("create") || normalized.includes("add")) {
    return "active";
  }
  if (normalized.includes("refund") || normalized.includes("adjust")) {
    return "pending";
  }
  if (
    normalized.includes("update") ||
    normalized.includes("reorder") ||
    normalized.includes("reset")
  ) {
    return "shipped";
  }
  return "refunded";
}

export default function AdminAuditLogsPage() {
  const { user, loading: authLoading } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [entityInput, setEntityInput] = useState("");
  const [actionInput, setActionInput] = useState("");
  const [actorIdInput, setActorIdInput] = useState("");

  const [appliedFilters, setAppliedFilters] = useState({
    entity: "",
    action: "",
    actorId: "",
  });

  const [inspectLog, setInspectLog] = useState<AuditLog | null>(null);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await adminService.getAuditLogs({
        page,
        limit: PAGE_LIMIT,
        ...(appliedFilters.entity ? { entity: appliedFilters.entity } : {}),
        ...(appliedFilters.action ? { action: appliedFilters.action } : {}),
        ...(appliedFilters.actorId ? { actorId: appliedFilters.actorId } : {}),
      });
      setLogs(res.data);
      setTotalPages(res.meta.pages || 1);
      setTotal(res.meta.total);
    } catch (err) {
      const msg = getErrorMessage(err, "Could not load audit log. Try again.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, appliedFilters]);

  useEffect(() => {
    if (user?.role === "admin") {
      fetchLogs();
    }
  }, [user, fetchLogs]);

  const hasFilters = Boolean(
    appliedFilters.entity || appliedFilters.action || appliedFilters.actorId
  );

  const handleApplyFilters = (e: FormEvent) => {
    e.preventDefault();
    setAppliedFilters({
      entity: entityInput.trim(),
      action: actionInput.trim(),
      actorId: actorIdInput.trim(),
    });
    setPage(1);
  };

  const handleClearFilters = () => {
    setEntityInput("");
    setActionInput("");
    setActorIdInput("");
    setAppliedFilters({ entity: "", action: "", actorId: "" });
    setPage(1);
  };

  const columns: TableColumn<AuditLog>[] = [
    {
      key: "createdAt",
      header: "Timestamp",
      render: (log) => (
        <span className="text-xs tabular-nums text-ink-soft">
          {format(new Date(log.createdAt), "MMM d, yyyy HH:mm:ss")}
        </span>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      render: (log) =>
        log.actor ? (
          <div>
            <div className="font-medium text-ink">{log.actor.name}</div>
            <div className="text-xs text-ink-soft">{log.actor.email}</div>
          </div>
        ) : log.actorId ? (
          <span
            className="font-mono text-xs text-ink-soft"
            title={log.actorId}
          >
            {log.actorId.slice(0, 8)}...
          </span>
        ) : (
          <span className="text-ink-soft">System</span>
        ),
    },
    {
      key: "action",
      header: "Action",
      render: (log) => (
        <StatusBadge
          status={getActionBadgeStatus(log.action)}
          label={log.action}
        />
      ),
    },
    {
      key: "entity",
      header: "Entity",
      render: (log) => (
        <div>
          <span className="font-medium text-ink">{log.entity}</span>
          <div
            className="font-mono text-xs text-ink-soft"
            title={log.entityId}
          >
            {log.entityId.slice(0, 8)}...
          </div>
        </div>
      ),
    },
    {
      key: "meta",
      header: "Metadata",
      render: (log) => {
        const hasMeta = log.meta && Object.keys(log.meta).length > 0;
        if (!hasMeta) {
          return <span className="text-ink-soft">—</span>;
        }
        const compact = JSON.stringify(log.meta);
        const preview =
          compact.length > META_PREVIEW_LIMIT
            ? `${compact.slice(0, META_PREVIEW_LIMIT)}...`
            : compact;

        return (
          <div className="flex max-w-sm items-center justify-between gap-2">
            <code className="truncate font-mono text-xs text-ink-soft">
              {preview}
            </code>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              leftIcon={<FileJson className="h-3.5 w-3.5" />}
              onClick={() => setInspectLog(log)}
            >
              Inspect
            </Button>
          </div>
        );
      },
    },
  ];

  if (authLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Audit log" />
        <TableSkeleton rows={8} columns={5} compact />
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return null;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit log"
        count={!loading && !error ? total : undefined}
        description="Inspect administrative changes recorded across catalog, orders, and accounts."
      />

      <form onSubmit={handleApplyFilters}>
        <Toolbar
          actions={
            <>
              <Button type="submit" variant="secondary">
                Apply
              </Button>
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleClearFilters}
                >
                  Clear filters
                </Button>
              )}
            </>
          }
        >
          <div className="w-full sm:w-48">
            <Input
              label="Entity"
              value={entityInput}
              onChange={(e) => setEntityInput(e.target.value)}
              placeholder="e.g. product, order"
              wrapperClassName="mb-0"
            />
          </div>

          <div className="w-full sm:w-48">
            <Input
              label="Action"
              value={actionInput}
              onChange={(e) => setActionInput(e.target.value)}
              placeholder="e.g. create, update"
              wrapperClassName="mb-0"
            />
          </div>

          <div className="w-full sm:w-56">
            <Input
              label="Actor ID"
              value={actorIdInput}
              onChange={(e) => setActorIdInput(e.target.value)}
              placeholder="User UUID"
              wrapperClassName="mb-0"
            />
          </div>
        </Toolbar>
      </form>

      {loading ? (
        <TableSkeleton rows={8} columns={5} compact />
      ) : error ? (
        <EmptyState
          icon={<AlertCircle className="h-5 w-5 text-bad" aria-hidden="true" />}
          title="Could not load audit log"
          description={error}
          action={
            <Button type="button" variant="secondary" onClick={fetchLogs}>
              Try again
            </Button>
          }
        />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-5 w-5" aria-hidden="true" />}
          title={hasFilters ? "No matching audit entries" : "No audit entries"}
          description={
            hasFilters
              ? "Clear the active filters or broaden your entity or action query."
              : "Administrative events will appear here as actions occur."
          }
          action={
            hasFilters ? (
              <Button
                type="button"
                variant="secondary"
                onClick={handleClearFilters}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <Table
            columns={columns}
            data={logs}
            keyExtractor={(l) => l.id}
            compact
          />
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            limit={PAGE_LIMIT}
            onPageChange={setPage}
          />
        </>
      )}

      {/* Audit Metadata Modal */}
      <Modal
        open={inspectLog !== null}
        onClose={() => setInspectLog(null)}
        title="Audit log entry"
        maxWidthClass="max-w-xl"
        footer={
          <Button
            type="button"
            variant="secondary"
            onClick={() => setInspectLog(null)}
          >
            Close
          </Button>
        }
      >
        {inspectLog && (
          <div className="space-y-4">
            <dl className="divide-y divide-line rounded-xl border border-line bg-paper px-4 text-sm">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-ink-soft">Timestamp</dt>
                <dd className="min-w-0 text-right tabular-nums text-ink">
                  {format(
                    new Date(inspectLog.createdAt),
                    "MMM d, yyyy HH:mm:ss"
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-ink-soft">Action</dt>
                <dd>
                  <StatusBadge
                    status={getActionBadgeStatus(inspectLog.action)}
                    label={inspectLog.action}
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-ink-soft">Entity</dt>
                <dd className="min-w-0 break-words text-right text-ink">
                  {inspectLog.entity}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-ink-soft">Entity ID</dt>
                <dd className="min-w-0 break-all text-right font-mono text-xs text-ink">
                  {inspectLog.entityId}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-ink-soft">Actor</dt>
                <dd className="min-w-0 break-all text-right font-mono text-xs text-ink">
                  {inspectLog.actor
                    ? `${inspectLog.actor.name} (${inspectLog.actor.email})`
                    : inspectLog.actorId ?? "System"}
                </dd>
              </div>
            </dl>

            <div>
              <p className="mb-1.5 text-sm font-medium text-ink">Metadata</p>
              <pre className="max-h-72 overflow-auto rounded-xl border border-line bg-paper p-3.5 font-mono text-xs leading-relaxed text-ink">
                {JSON.stringify(inspectLog.meta, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
