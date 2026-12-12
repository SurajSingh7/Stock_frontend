"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Plus, PackageOpen, Users, RotateCcw, Search, Eye, Pencil, ChevronRight, Ban, CopyPlus } from "lucide-react";
import Pagination from "@/shared/ui/pagination/Pagination";
import { useCan } from "@/context/PermissionContext";
import { Modal, SearchableSelect, inputCls, unitLabel } from "@/modules/stock/shared/StockSharedUI";
import { PersonCell, RowMenu, InfoPopover } from "@/modules/stock/inventoryTransfer/shared";
import { CancelEntryModal } from "./OpeningStockModals";
import DateRangeButton from "@/modules/stock/shared/DateRangeButton";
import { entryApi } from "./openingStockApi";
import { kindConfig } from "./openingKinds";
import { fmtDate } from "@/modules/stock/inventory/itemBadges";
import { KindBadge, personSummary } from "@/modules/stock/people/PersonSearch";

const STATUS_LOOK = {
  DRAFT: { label: "Draft", pill: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  POSTED: { label: "Posted", pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  CANCELLED: { label: "Cancelled", pill: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
};

export const StatusBadge = ({ status }) => {
  const look = STATUS_LOOK[status] || STATUS_LOOK.DRAFT;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${look.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${look.dot}`} />
      {look.label}
    </span>
  );
};

// Status tabs in their status colour, with counts — the same look as the
// other list pages (Purchase Order Approval, Stock Transfer).
const STATUS_TABS = [
  { key: "", label: "All", active: "border-indigo-600 bg-indigo-600 text-white", inactive: "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100", chipActive: "bg-indigo-500 text-indigo-50", chipInactive: "bg-indigo-100 text-indigo-700" },
  { key: "DRAFT", label: "Draft", active: "border-amber-600 bg-amber-600 text-white", inactive: "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100", chipActive: "bg-amber-500 text-amber-50", chipInactive: "bg-amber-100 text-amber-700" },
  { key: "POSTED", label: "Posted", active: "border-emerald-600 bg-emerald-600 text-white", inactive: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100", chipActive: "bg-emerald-500 text-emerald-50", chipInactive: "bg-emerald-100 text-emerald-700" },
  // Opening Stock (store) only — Opening Issued Stock has no cancel.
  { key: "CANCELLED", label: "Cancelled", storeOnly: true, active: "border-rose-600 bg-rose-600 text-white", inactive: "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100", chipActive: "bg-rose-500 text-rose-50", chipInactive: "bg-rose-100 text-rose-700" },
];

const th = "px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600";

const qtyText = (n, unit) => {
  const v = Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });
  return unit === "meter" ? `${v} m` : `${v} ${unitLabel(unit) || "pcs"}`;
};

// "1 product name" or "3 products ▸" — the popup lists each with its quantity.
const ProductsCell = ({ entry }) => {
  const [open, setOpen] = useState(false);
  const products = entry.products || [];
  if (products.length === 0) return <span className="text-slate-300">—</span>;
  if (products.length === 1) return <span className="text-slate-800">{products[0].name}</span>;
  return (
    <>
      <button
        type="button" onClick={() => setOpen(true)}
        className="inline-flex items-center gap-0.5 font-semibold text-indigo-600 hover:underline"
      >
        {products.length} products <ChevronRight className="h-3.5 w-3.5" />
      </button>
      {open && (
        <Modal title={`${entry.entryNumber} — ${products.length} products`} onClose={() => setOpen(false)} maxWidth="max-w-md">
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {products.map((p) => (
                <li key={p.productDefinitionId} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="text-slate-800">{p.name}</span>
                  <span className="font-semibold tabular-nums text-slate-900">{qtyText(p.quantity, p.unit)}</span>
                </li>
              ))}
            </ul>
        </Modal>
      )}
    </>
  );
};

// "12 pcs · 50 m" — pieces and metres are never added together.
const quantityText = (entry) => (entry.quantity || []).map((q) => qtyText(q.quantity, q.unit)).join(" · ") || "—";

// "All working", or "10 ok · 2 faulty · 1 dead".
const ConditionCell = ({ c = {} }) => {
  if (!c.faulty && !c.beyondRepair) return <span className="font-medium text-emerald-700">All working</span>;
  return (
    <span className="text-slate-700">
      {[c.working && `${c.working} ok`, c.faulty && <span key="f" className="font-semibold text-amber-700">{c.faulty} faulty</span>, c.beyondRepair && <span key="d" className="font-semibold text-rose-600">{c.beyondRepair} dead</span>]
        .filter(Boolean)
        .reduce((acc, x, i) => (i ? [...acc, " · ", x] : [x]), [])}
    </span>
  );
};

/*
  Opening Stock — In Store (kind STORE) and With People (kind ISSUED) share
  this list: one filter row (search, branch, entry date, Reset), the status
  tabs under it, and the entries. In Action, 👁 opens an entry to read and
  ✏ (drafts only) opens it to change.
*/
const OpeningStockList = ({ kind = "STORE" }) => {
  const router = useRouter();
  const cfg = kindConfig(kind);
  const api = useMemo(() => entryApi(cfg.kind), [cfg.kind]);
  const issued = cfg.kind === "ISSUED";
  const can = useCan();
  const canCreate = can(cfg.moduleKey, "CREATE");
  const canUpdate = can(cfg.moduleKey, "UPDATE");
  // Opening Stock (store) only: take back a posted entry (wrong product …).
  const canCancel = !issued && can(cfg.moduleKey, "CANCEL");
  const [cancelling, setCancelling] = useState(null); // { entry, copy }

  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [status, setStatus] = useState("");
  const [branchId, setBranchId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [branches, setBranches] = useState([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    api.fetchFormOptions().then((o) => setBranches(o.branches || [])).catch(() => setBranches([]));
  }, [api]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = { page: String(page), limit: String(limit) };
      if (status) query.status = status;
      if (branchId) query.branchId = branchId;
      if (debounced) query.search = debounced;
      if (from) query.from = from;
      if (to) query.to = to;
      const res = await api.fetchEntries(query);
      setRows(res.rows);
      setTotal(res.total);
      setCounts(res.counts);
    } catch (err) {
      setError(err.message);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [api, page, limit, status, branchId, debounced, from, to]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [status, branchId, debounced, from, to]);

  const filtered = !!branchId || !!search || !!from || !!to;
  const reset = () => { setBranchId(""); setSearch(""); setFrom(""); setTo(""); };
  const open = (r) => router.push(`${cfg.path}/${r._id}`);
  const cols = 10;

  return (
    <div className="min-h-screen bg-slate-50/60 p-6">
      {/* Title row — compact, like the other list pages. */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-900">
          {issued ? <Users className="h-5 w-5 text-indigo-600" /> : <PackageOpen className="h-5 w-5 text-indigo-600" />} {cfg.title}
        </h1>
        {canCreate && (
          <button
            type="button" onClick={() => router.push(`${cfg.path}/new`)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" /> New Entry
          </button>
        )}
      </div>

      {error && <div className="mb-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      {/* One row of filters, then the status tabs. */}
      <div className="mb-2.5 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={cfg.searchPlaceholder} className={`${inputCls} pl-9`} />
        </div>
        <div className="w-full sm:w-52">
          <SearchableSelect value={branchId} onChange={setBranchId} options={branches.map((b) => ({ value: b._id, label: b.name }))} placeholder="All branches" />
        </div>
        <DateRangeButton from={from} to={to} onFrom={setFrom} onTo={setTo} hint={issued ? "Entry date between these dates" : "Stock as of between these dates"} />
        {filtered && (
          <button
            type="button" onClick={reset}
            className="inline-flex h-9.5 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-sm font-semibold text-rose-600 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        )}
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        {STATUS_TABS.filter((t) => !t.storeOnly || !issued).map((t) => {
          const active = status === t.key;
          return (
            <button
              key={t.key || "all"} type="button" onClick={() => setStatus(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-200 ${active ? t.active : t.inactive}`}
            >
              {t.label}
              <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? t.chipActive : t.chipInactive}`}>{counts[t.key || "ALL"] ?? 0}</span>
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-275 border-collapse text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className={th}>Entry No.</th>
              {issued && <th className={th}>With</th>}
              <th className={th}>Branch</th>
              {issued ? <th className={th}>Issued Since</th> : <th className={th}>Stock As Of</th>}
              <th className={th}>Products</th>
              <th className={th}>Quantity</th>
              {!issued && <th className={th}>Condition</th>}
              <th className={th}>Status</th>
              <th className={th}>Created By</th>
              <th className={th}>Posted By</th>
              <th className={`${th} text-right`}>Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={cols} className="px-4 py-3"><div className="h-5 animate-pulse rounded bg-slate-100" /></td>
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={cols} className="px-4 py-14 text-center">
                  <PackageOpen className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 text-sm font-medium text-slate-700">{filtered || status ? "No entry matches the filters" : cfg.empty}</p>
                  {!filtered && !status && canCreate && <p className="mt-1 text-sm text-slate-400">Start one with “New Entry”.</p>}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r._id} className="transition hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-mono font-semibold text-indigo-700">{r.entryNumber}</td>
                  {issued && (
                    <td className="px-4 py-3">
                      {r.issuedTo ? (
                        <>
                          <span className="flex items-center gap-1.5">
                            <span className="font-medium text-slate-900">{r.issuedTo.name || r.issuedTo.username}</span>
                            <KindBadge kind={r.issuedTo.kind} />
                          </span>
                          <span className="text-xs text-slate-500">{personSummary(r.issuedTo)}</span>
                        </>
                      ) : "—"}
                    </td>
                  )}
                  <td className="px-4 py-3 text-slate-700">{r.branchId?.name || "—"}</td>
                  {issued
                    ? <td className="px-4 py-3 text-slate-600">{r.issuedSince ? fmtDate(r.issuedSince) : "—"}</td>
                    : <td className="px-4 py-3 text-slate-600">{fmtDate(r.entryDate)}</td>}
                  <td className="max-w-56 px-4 py-3"><ProductsCell entry={r} /></td>
                  <td className="px-4 py-3 font-semibold tabular-nums text-slate-800">{quantityText(r)}</td>
                  {!issued && <td className="px-4 py-3"><ConditionCell c={r.condition} /></td>}
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1">
                      <StatusBadge status={r.status} />
                      {r.status === "CANCELLED" && (
                        <InfoPopover title="Why it was cancelled">
                          <p className="whitespace-pre-wrap text-sm text-slate-800">{r.cancelReason || "—"}</p>
                          <dl className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                            <div className="flex justify-between gap-3">
                              <dt className="text-slate-500">Cancelled by</dt>
                              <dd className="font-medium text-slate-800">{r.cancelledBy?.name || "—"}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                              <dt className="text-slate-500">On</dt>
                              <dd className="font-medium text-slate-800">{fmtDate(r.cancelledAt)}</dd>
                            </div>
                            {r.copiedFromEntryNumber && (
                              <div className="flex justify-between gap-3">
                                <dt className="text-slate-500">Copied from</dt>
                                <dd>
                                  <button type="button" onClick={() => router.push(`${cfg.path}/${r.copiedFromEntryId}`)} className="font-semibold text-indigo-700 hover:underline">
                                    {r.copiedFromEntryNumber}
                                  </button>
                                </dd>
                              </div>
                            )}
                            {r.copiedToEntryNumber && (
                              <div className="flex justify-between gap-3">
                                <dt className="text-slate-500">Corrected entry</dt>
                                <dd>
                                  <button type="button" onClick={() => router.push(`${cfg.path}/${r.copiedToEntryId}`)} className="font-semibold text-indigo-700 hover:underline">
                                    {r.copiedToEntryNumber}
                                  </button>
                                </dd>
                              </div>
                            )}
                          </dl>
                        </InfoPopover>
                      )}
                      {r.status !== "CANCELLED" && r.copiedFromEntryNumber && (
                        <InfoPopover title="Made from a cancelled entry" width={256}>
                          <p className="text-sm text-slate-700">
                            Copied from{" "}
                            <button type="button" onClick={() => router.push(`${cfg.path}/${r.copiedFromEntryId}`)} className="font-semibold text-indigo-700 hover:underline">
                              {r.copiedFromEntryNumber}
                            </button>
                            , which was cancelled.
                          </p>
                        </InfoPopover>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3"><PersonCell actor={r.createdBy} at={r.createdAt} /></td>
                  <td className="px-4 py-3"><PersonCell actor={r.postedBy} at={r.postedAt} /></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      {r.status === "DRAFT" && canUpdate && (
                        <button
                          type="button" title="Edit" aria-label="Edit"
                          onClick={() => router.push(`${cfg.path}/${r._id}/edit`)}
                          className="inline-flex items-center rounded-lg border border-indigo-200 bg-white px-1.5 py-1.5 text-indigo-700 shadow-sm transition hover:bg-indigo-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button" title="View" aria-label="View"
                        onClick={() => open(r)}
                        className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-slate-600 shadow-sm transition hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      {r.status === "POSTED" && canCancel && (
                        <RowMenu
                          items={[
                            { label: "Cancel Entry", icon: Ban, onClick: () => setCancelling({ entry: r, copy: false }) },
                            { label: "Cancel & Copy to New Draft", icon: CopyPlus, onClick: () => setCancelling({ entry: r, copy: true }) },
                          ]}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {cancelling && (
        <CancelEntryModal
          entry={cancelling.entry}
          copyToDraft={cancelling.copy}
          cancelEntry={api.cancelEntry}
          onClose={() => setCancelling(null)}
          onDone={(res) => {
            setCancelling(null);
            if (res.draft) {
              toast.success(`${res.entryNumber} cancelled — ${res.unitsRemoved} item(s) out of stock. Correct draft ${res.draft.entryNumber} and post it.`);
              router.push(`${cfg.path}/${res.draft._id}/edit`);
            } else {
              toast.success(`${res.entryNumber} cancelled — ${res.unitsRemoved} item(s) taken out of stock`);
              load();
            }
          }}
        />
      )}

      {total > 10 && (
        <div className="mt-5">
          <Pagination currentPage={page} totalItems={total} itemsPerPage={limit} onPageChange={setPage} onItemsPerPageChange={(n) => { setLimit(n); setPage(1); }} />
        </div>
      )}
    </div>
  );
};

export default OpeningStockList;
