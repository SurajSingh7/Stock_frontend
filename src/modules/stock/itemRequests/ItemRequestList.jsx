"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Inbox, RotateCcw } from "lucide-react";
import { fetchScopedBranches } from "@/modules/stock/shared/lookupsApi";
import Pagination from "@/shared/ui/pagination/Pagination";
import { SearchableSelect, inputCls } from "@/modules/stock/shared/StockSharedUI";
import { fetchRequests, fetchStatusCounts } from "./itemRequestApi";
import { REQUEST_STATUS, REQUEST_STATUS_TABS, RequestStatusBadge, IssuedProgress, fmtDateTime, requestSummary, WebhookSyncBadge } from "./requestUi";

const th = "px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600 whitespace-nowrap";

// Status tabs, each in its own colour; All is indigo.
const TAB_TONE = {
  "": ["bg-indigo-600 text-white", "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"],
  PENDING: ["bg-amber-600 text-white", "bg-amber-50 text-amber-700 hover:bg-amber-100"],
  CLOSED: ["bg-emerald-600 text-white", "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"],
  SHORT_CLOSED: ["bg-slate-600 text-white", "bg-slate-100 text-slate-700 hover:bg-slate-200"],
  DECLINED: ["bg-rose-600 text-white", "bg-rose-50 text-rose-700 hover:bg-rose-100"],
};

/*
  Item Requests (ISSUE only since 2026-12). Pending covers partly given too:
  the Given column shows how far each one has got.
*/
const ItemRequestList = () => {
  const router = useRouter();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Open work first: that is what the store comes here for.
  const [status, setStatus] = useState("PENDING");
  const [branchId, setBranchId] = useState("");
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
    (async () => {
      try {
        setBranches(await fetchScopedBranches("item-requests"));
      } catch {
        setBranches([]);
      }
    })();
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const base = {};
      if (branchId) base.branchId = branchId;
      if (debounced) base.search = debounced;
      const [list, c] = await Promise.all([
        fetchRequests({ ...base, ...(status ? { status } : {}), page: String(page), limit: String(limit) }),
        fetchStatusCounts(base),
      ]);
      setRows(list.rows);
      setTotal(list.total);
      setCounts(c);
    } catch (err) {
      setError(err.message);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [status, branchId, debounced, page, limit]);

  useEffect(() => { load(); }, [load]);

  const changeFilter = (setter) => (v) => { setter(v); setPage(1); };
  const tabs = [{ value: "", label: "All", n: counts.ALL || 0 }, ...REQUEST_STATUS_TABS.map((s) => ({ value: s, label: REQUEST_STATUS[s].label, n: counts[s] || 0 }))];
  const cols = 10;

  return (
    <div className="min-h-screen bg-slate-50/60 p-6">
      <div className="mb-5">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Item Requests</h1>
        <p className="mt-0.5 text-sm text-slate-500">Subscribers&apos; requests for stock: issue what you have now, the rest later.</p>
      </div>

      {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const [on, off] = TAB_TONE[t.value] || TAB_TONE[""];
            const active = status === t.value;
            return (
              <button
                key={t.value || "all"}
                type="button"
                onClick={() => changeFilter(setStatus)(t.value)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${active ? `${on} shadow-sm` : off}`}
              >
                {t.label}
                <span className={`rounded-full px-1.5 text-xs ${active ? "bg-white/20" : "bg-white/80"}`}>{t.n}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-72">
            <input value={search} onChange={(e) => changeFilter(setSearch)(e.target.value)} placeholder="Search request no., order ID, username…" className={inputCls} />
          </div>
          <div className="w-56">
            <SearchableSelect value={branchId} onChange={changeFilter(setBranchId)} options={branches.map((b) => ({ value: b._id, label: b.name }))} placeholder="All branches" />
          </div>
          {(branchId || search) && (
            <button
              type="button"
              onClick={() => { setBranchId(""); setSearch(""); setPage(1); }}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-100"
            >
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[1100px] border-collapse text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className={th}>Request No.</th>
              <th className={th}>Order ID</th>
              <th className={th}>Username</th>
              <th className={th}>Service Type</th>
              <th className={th}>Items</th>
              <th className={th}>Branch</th>
              <th className={th}>Given</th>
              <th className={th}>Status</th>
              <th className={th} title="Has the requesting website been told about the latest change?">Website Sync</th>
              <th className={th}>Raised</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}><td colSpan={cols} className="px-4 py-3"><div className="h-5 animate-pulse rounded bg-slate-100" /></td></tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={cols} className="px-4 py-14 text-center">
                  <Inbox className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 text-sm font-medium text-slate-700">No requests here</p>
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r._id} onClick={() => router.push(`/stock/allotment/requests/${r._id}`)} className="cursor-pointer transition hover:bg-indigo-50/40">
                  <td className="px-4 py-3 font-mono font-semibold text-indigo-700">
                    {r.requestNumber}
                    {r.channel === "TEST_SIMULATOR" && <span className="ml-1 rounded bg-yellow-100 px-1 text-[10px] font-bold text-yellow-800">TEST</span>}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">{r.subscriber?.orderId}</td>
                  <td className="px-4 py-3 text-slate-700">{r.subscriber?.username || "—"}</td>
                  <td className="px-4 py-3 text-slate-700">{r.subscriber?.serviceType || "—"}</td>
                  <td className="max-w-56 px-4 py-3 text-slate-600">
                    <p className="truncate" title={requestSummary(r)}>{requestSummary(r)}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{r.branchId?.name || "—"}</td>
                  <td className="px-4 py-3"><IssuedProgress issued={r.issuedQty} requested={r.requestedQty} /></td>
                  <td className="px-4 py-3"><RequestStatusBadge status={r.status} /></td>
                  <td className="px-4 py-3"><WebhookSyncBadge webhook={r.webhook} /></td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {fmtDateTime(r.createdAt)}
                    {r.requestedBy?.name ? <div>{r.requestedBy.name}</div> : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {total > 10 && (
        <div className="mt-5">
          <Pagination currentPage={page} totalItems={total} itemsPerPage={limit} onPageChange={setPage} onItemsPerPageChange={(n) => { setLimit(n); setPage(1); }} />
        </div>
      )}
    </div>
  );
};

export default ItemRequestList;
