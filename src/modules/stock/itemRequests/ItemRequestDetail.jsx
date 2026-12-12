"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowLeft, PackageCheck, Search, Ban, CircleSlash, XCircle, RefreshCw } from "lucide-react";
import { useCan } from "@/context/PermissionContext";
import { Modal, inputCls, unitLabel } from "@/modules/stock/shared/StockSharedUI";
import { ConditionBadge, SourceBadge, WarrantyBadge } from "@/modules/stock/inventory/itemBadges";
import { fetchRequest, fetchAvailableUnits, issueItems, shortCloseRequest, declineRequest, closeRequestLine, retryWebhook } from "./itemRequestApi";
import {
  RequestStatusBadge,
  LineStatusBadge,
  IssuedProgress,
  RequestHistory,
  WebhookSyncBadge,
  fmtDateTime,
  fmtQty,
  lineQty,
} from "./requestUi";

const isUnitLine = (line) => line.trackingMethod === "individual";

/* ============================================================= */
/* One line's picker inside the Issue modal — from ANY product   */
/* of the line's category, this branch's free stock only.        */
/* Individual: pick serials. Batch: a quantity per product.      */
/* ============================================================= */
const LinePicker = ({ request, line, pick, onPick }) => {
  const isUnit = isUnitLine(line);
  const left = line.remainingQty;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [productId, setProductId] = useState("");

  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const d = await fetchAvailableUnits(request._id, { lineId: line._id, search: search.trim(), productId });
        if (alive) { setData(d); setError(null); }
      } catch (err) {
        if (alive) setError(err.message);
      }
    }, search ? 300 : 0);
    return () => { alive = false; clearTimeout(t); };
  }, [request._id, line._id, search, productId]);

  const picked = pick.units;
  const toggle = (id) => {
    const n = new Set(picked);
    if (n.has(id)) n.delete(id);
    else if (n.size < left) n.add(id);
    else { toast.error(`Only ${lineQty(left, line)} left on this item`); return; }
    onPick({ ...pick, units: n });
  };
  const qtyTotal = Object.values(pick.qty).reduce((s, v) => s + (Number(v) || 0), 0);

  return (
    <div>
      <p className="mb-3 text-sm text-slate-500">
        <b className="text-slate-800">{line.categoryPath}</b> · left <b className="text-slate-800">{lineQty(left, line)}</b> · any product of this category can be given.
      </p>
      {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

      {isUnit ? (
        <>
          <div className="mb-2 flex flex-wrap gap-2">
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search serial / MAC…" className={`${inputCls} pl-9`} />
            </div>
            <div className="flex flex-wrap gap-1">
              {[{ _id: "", name: "All products" }, ...(data?.products || [])].map((p) => (
                <button
                  key={p._id || "all"}
                  type="button"
                  onClick={() => setProductId(String(p._id))}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    productId === String(p._id) ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
          <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-100">
            {!data ? (
              <p className="px-4 py-6 text-center text-sm text-slate-400">Loading…</p>
            ) : data.units.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-400">No free unit at {request.branchId?.name}</p>
            ) : (
              data.units.map((u) => (
                <label key={u._id} className={`flex cursor-pointer items-center gap-3 border-b border-slate-50 px-3 py-2 last:border-0 hover:bg-indigo-50/50 ${picked.has(u._id) ? "bg-indigo-50" : ""}`}>
                  <input type="checkbox" checked={picked.has(u._id)} onChange={() => toggle(u._id)} className="h-4 w-4 accent-indigo-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-sm text-slate-900">{u.label}</span>
                    <span className="block text-xs text-slate-500">{u.productName}</span>
                  </span>
                  <span className="flex shrink-0 flex-wrap justify-end gap-1">
                    <ConditionBadge condition={u.condition} />
                    <SourceBadge source={u.source} />
                    <WarrantyBadge endDate={u.warranty?.endDate} />
                  </span>
                </label>
              ))
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500">{picked.size} selected (max {fmtQty(left)})</p>
        </>
      ) : (
        <div className="rounded-xl border border-slate-200">
          {!data ? (
            <p className="px-4 py-6 text-center text-sm text-slate-400">Loading…</p>
          ) : (
            data.products.map((p) => (
              <div key={p._id} className="flex items-center gap-3 border-b border-slate-50 px-4 py-2.5 last:border-0">
                <span className="flex-1 text-sm font-medium text-slate-800">{p.name}</span>
                <span className="text-xs text-slate-500">free {fmtQty(p.availableQty)} {unitLabel(line.unit)}</span>
                <input
                  type="number" min="0" step="any" disabled={!p.availableQty}
                  value={pick.qty[p._id] ?? ""}
                  onChange={(e) => onPick({ ...pick, qty: { ...pick.qty, [p._id]: e.target.value }, free: { ...pick.free, [p._id]: p.availableQty } })}
                  className={`${inputCls} w-28 ${Number(pick.qty[p._id]) > p.availableQty ? "border-rose-400" : ""}`}
                />
              </div>
            ))
          )}
          <p className={`border-t border-slate-100 px-4 py-2 text-xs ${qtyTotal > left + 1e-9 ? "text-rose-600" : "text-slate-500"}`}>
            Total {fmtQty(qtyTotal)} of {lineQty(left, line)} left · taken oldest batch first
          </p>
        </div>
      )}
    </div>
  );
};

/* ============================================================= */
/* Issue — one handover for any of the request's open lines.     */
/* Pick for as many lines as there is stock for; the rest stays  */
/* pending.                                                      */
/* ============================================================= */
const emptyPick = () => ({ units: new Set(), qty: {}, free: {} });
const pickedQty = (line, p) => (isUnitLine(line) ? p.units.size : Object.values(p.qty).reduce((s, v) => s + (Number(v) || 0), 0));
const pickOk = (line, p) => {
  const n = pickedQty(line, p);
  if (n <= 0) return true; // nothing for this line this time
  if (isUnitLine(line)) return n <= line.remainingQty;
  return n <= line.remainingQty + 1e-9 && Object.entries(p.qty).every(([id, v]) => !(Number(v) > (p.free[id] ?? Infinity) + 1e-9));
};

const IssueModal = ({ request, onClose, onIssued }) => {
  const open = useMemo(() => request.lines.filter((l) => l.remainingQty > 0), [request.lines]);
  const [active, setActive] = useState(open[0]?._id);
  const [picks, setPicks] = useState(() => Object.fromEntries(open.map((l) => [l._id, emptyPick()])));
  const [busy, setBusy] = useState(false);

  const chosen = open.filter((l) => pickedQty(l, picks[l._id]) > 0);
  const valid = chosen.length > 0 && open.every((l) => pickOk(l, picks[l._id]));
  const activeLine = open.find((l) => l._id === active);

  const submit = async () => {
    setBusy(true);
    try {
      const lines = chosen.map((l) => {
        const p = picks[l._id];
        return isUnitLine(l)
          ? { requestLineId: l._id, inventoryItemIds: [...p.units] }
          : {
              requestLineId: l._id,
              quantities: Object.entries(p.qty).filter(([, v]) => Number(v) > 0).map(([productDefinitionId, v]) => ({ productDefinitionId, quantity: Number(v) })),
            };
      });
      await issueItems(request._id, { lines });
      toast.success(`Issued ${chosen.map((l) => `${l.categoryPath} ×${lineQty(pickedQty(l, picks[l._id]), l)}`).join(", ")} to ${request.subscriber?.orderId}`);
      onIssued();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} title={`Issue — ${request.requestNumber}`} maxWidth="max-w-4xl">
      <p className="mb-3 text-sm text-slate-500">
        To <b className="text-slate-800">{request.subscriber?.orderId}</b>
        {request.subscriber?.username ? ` · ${request.subscriber.username}` : ""} from <b className="text-slate-800">{request.branchId?.name}</b>.
        Pick for any items you have stock for — the rest stays pending.
      </p>

      <div className="mb-4 flex flex-wrap gap-2">
        {open.map((l) => {
          const n = pickedQty(l, picks[l._id]);
          const bad = !pickOk(l, picks[l._id]);
          return (
            <button
              key={l._id}
              type="button"
              onClick={() => setActive(l._id)}
              className={`rounded-xl border px-3 py-2 text-left transition ${
                active === l._id ? "border-indigo-400 bg-indigo-50 ring-2 ring-indigo-100" : "border-slate-200 bg-white hover:border-indigo-200"
              }`}
            >
              <span className="block max-w-56 truncate text-sm font-semibold text-slate-900" title={l.categoryPath}>{l.categoryPath}</span>
              <span className="mt-0.5 flex items-center gap-2 text-xs">
                <span className="text-slate-500">left {lineQty(l.remainingQty, l)}</span>
                {n > 0 && (
                  <span className={`rounded-full px-1.5 font-semibold ${bad ? "bg-rose-100 text-rose-700" : "bg-indigo-600 text-white"}`}>
                    {fmtQty(n)} picked
                  </span>
                )}
                {!l.availableQty && <span className="font-medium text-rose-600">no stock</span>}
              </span>
            </button>
          );
        })}
      </div>

      {activeLine && (
        <LinePicker
          key={activeLine._id}
          request={request}
          line={activeLine}
          pick={picks[activeLine._id]}
          onPick={(p) => setPicks((all) => ({ ...all, [activeLine._id]: p }))}
        />
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="text-sm text-slate-600">
          {chosen.length === 0
            ? "Nothing picked yet"
            : chosen.map((l) => `${l.categoryPath} ×${lineQty(pickedQty(l, picks[l._id]), l)}`).join(" · ")}
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button>
          <button type="button" disabled={!valid || busy} onClick={submit} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            <PackageCheck className="h-4 w-4" /> {busy ? "Issuing…" : `Issue ${chosen.length} item(s)`}
          </button>
        </div>
      </div>
    </Modal>
  );
};

const ReasonModal = ({ title, hint, confirmLabel, onClose, onConfirm }) => {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="mb-3 text-sm text-slate-500">{hint}</p>
      <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required)" className={inputCls} />
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button>
        <button
          type="button"
          disabled={!reason.trim() || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm(reason.trim());
              onClose();
            } catch {
              // The caller has already shown the error; stay open so it can be retried.
            } finally {
              setBusy(false);
            }
          }}
          className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
        >
          {busy ? "Please wait…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
};

/* ============================================================= */
/* The outgoing lines — one row per category asked for           */
/* ============================================================= */
const th = "px-3 py-2 text-left text-xs font-bold uppercase tracking-wide text-slate-500";

const LinesTable = ({ request, open, canCloseLine, onCloseLine }) => (
  <div className="overflow-x-auto">
    <table className="mt-4 w-full min-w-[640px] text-sm">
      <thead className="border-b border-slate-100">
        <tr>
          <th className={th}>Item</th>
          <th className={`${th} text-right`}>Requested</th>
          <th className={`${th} text-right`}>Issued</th>
          <th className={`${th} text-right`}>Left</th>
          {open && <th className={`${th} text-right`}>Free at branch</th>}
          <th className={th}>Status</th>
          {canCloseLine && <th className={th} />}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-50">
        {request.lines.map((l) => (
          <tr key={l._id} className={l.status === "CLOSED" ? "bg-slate-50/70" : ""}>
            <td className="px-3 py-2.5 align-top">
              <p className="font-medium text-slate-900">{l.categoryPath}</p>
              {l.issuedByProduct.length > 0 && (
                <p className="mt-0.5 text-xs text-slate-500">given: {l.issuedByProduct.map((g) => `${g.productName} ×${fmtQty(g.quantity)}`).join(", ")}</p>
              )}
              {l.closure?.reason && <p className="mt-0.5 text-xs text-slate-500">closed: {l.closure.reason}</p>}
            </td>
            <td className="px-3 py-2.5 text-right align-top tabular-nums text-slate-700">{lineQty(l.requestedQty, l)}</td>
            <td className={`px-3 py-2.5 text-right align-top tabular-nums ${l.issuedQty >= l.requestedQty ? "text-emerald-700" : "text-slate-700"}`}>{fmtQty(l.issuedQty)}</td>
            <td className="px-3 py-2.5 text-right align-top font-semibold tabular-nums text-slate-900">{l.remainingQty > 0 ? fmtQty(l.remainingQty) : "—"}</td>
            {open && (
              <td className={`px-3 py-2.5 text-right align-top tabular-nums ${l.remainingQty > 0 && !l.availableQty ? "font-semibold text-rose-600" : "text-slate-600"}`}>
                {l.remainingQty > 0 ? fmtQty(l.availableQty || 0) : "—"}
              </td>
            )}
            <td className="px-3 py-2.5 align-top"><LineStatusBadge status={l.status} /></td>
            {canCloseLine && (
              <td className="px-3 py-2.5 text-right align-top">
                {l.remainingQty > 0 && (
                  <button type="button" onClick={() => onCloseLine(l)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-600" title="Close this item — nothing more goes out on it">
                    <XCircle className="h-3.5 w-3.5" /> Close item
                  </button>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/* ============================================================= */
/* Detail                                                         */
/* ============================================================= */
const ENDED_BANNER = {
  SHORT_CLOSED: { label: "Short closed", cls: "border-slate-200 bg-slate-100 text-slate-700" },
  DECLINED: { label: "Declined", cls: "border-rose-200 bg-rose-50 text-rose-700" },
};

/* Has the requesting website (its webhook) been told about the latest change? */
const WebsiteSyncCard = ({ request, canRetry, onRetried }) => {
  const [busy, setBusy] = useState(false);
  const w = request.webhook;
  if (!request.apiClientId) return null;
  const retry = async () => {
    setBusy(true);
    try {
      await retryWebhook(request._id);
      toast.success("Queued: sending to the website again");
      setTimeout(onRetried, 2500);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-800">Website sync</p>
        <WebhookSyncBadge webhook={w} />
      </div>
      {!w ? (
        <p className="text-xs text-slate-500">Nothing sent yet. The website is told after each issue, close or decline (if its webhook is set up under API Access).</p>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            Last notice: <b className="text-slate-700">{w.event}</b> · {fmtDateTime(w.at)}
            {w.attempts > 0 ? ` · ${w.attempts} tr${w.attempts === 1 ? "y" : "ies"}` : ""}
          </p>
          {w.lastError && w.status !== "DELIVERED" && <p className="mt-1 break-words text-xs text-rose-600">{w.lastError}</p>}
        </>
      )}
      {w && w.status !== "DELIVERED" && canRetry && (
        <button
          type="button" disabled={busy} onClick={retry}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> Send again
        </button>
      )}
    </div>
  );
};

const ItemRequestDetail = ({ requestId }) => {
  const router = useRouter();
  const can = useCan();
  const canDo = (action) => can("item-requests", action);
  const [request, setRequest] = useState(null);
  const [error, setError] = useState(null);
  const [issuing, setIssuing] = useState(false);
  const [asking, setAsking] = useState(null); // "short-close" | "decline" | { line }

  const load = useCallback(async () => {
    try {
      setRequest(await fetchRequest(requestId));
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [requestId]);

  useEffect(() => { load(); }, [load]);

  const open = request && ["PENDING", "PARTIAL"].includes(request.status);
  const anyFree = !!request?.lines?.some((l) => l.remainingQty > 0 && l.availableQty > 0);
  const given = (request?.issuedQty || 0) > 0;
  const canIssue = open && request.remainingQty > 0 && canDo("ISSUE");
  // Something given → Short Close; nothing given → Decline. Never both.
  const canShortClose = open && given && canDo("SHORT_CLOSE");
  const canDecline = open && !given && canDo("REJECT");
  const canCloseLine = open && canDo("SHORT_CLOSE");
  const extra = useMemo(() => Object.entries(request?.subscriber?.extraFields || {}).filter(([, v]) => v), [request]);
  const lineName = (id) => request?.lines?.find((l) => String(l._id) === String(id))?.categoryPath || "";

  if (error) return <div className="p-6"><div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div></div>;
  if (!request) return <div className="p-6"><div className="h-40 animate-pulse rounded-2xl bg-white" /></div>;

  const ended = ENDED_BANNER[request.status] || (request.status === "PARTIALLY_CLOSED" ? ENDED_BANNER.SHORT_CLOSED : null);

  return (
    <div className="min-h-screen bg-slate-50/60 p-6">
      <button type="button" onClick={() => router.push("/stock/allotment/requests")} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Item Requests
      </button>

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-xl font-semibold text-slate-900">{request.requestNumber}</h1>
            <RequestStatusBadge status={request.status} />
            {request.channel === "TEST_SIMULATOR" && <span className="rounded bg-yellow-100 px-1.5 py-0.5 text-[11px] font-bold text-yellow-800">TEST</span>}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            branch <b className="text-slate-700">{request.branchId?.name}</b> · raised {fmtDateTime(request.createdAt)}
            {request.requestedBy?.name ? ` by ${request.requestedBy.name}` : ""}
          </p>
          {request.remarks && <p className="mt-1 text-sm text-slate-600">“{request.remarks}”</p>}
        </div>
        <div className="flex gap-2">
          {canDecline && (
            <button type="button" onClick={() => setAsking("decline")} className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-50">
              <Ban className="h-4 w-4" /> Decline
            </button>
          )}
          {canShortClose && (
            <button type="button" onClick={() => setAsking("short-close")} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              <CircleSlash className="h-4 w-4" /> Short Close
            </button>
          )}
        </div>
      </div>

      {request.rejection?.reason && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          Rejected {fmtDateTime(request.rejection.at)}{request.rejection.by?.name ? ` by ${request.rejection.by.name}` : ""}: {request.rejection.reason}
        </div>
      )}
      {ended && request.closure?.reason && (
        <div className={`mb-4 rounded-xl border px-4 py-3 text-sm ${ended.cls}`}>
          {ended.label} {fmtDateTime(request.closure.at)}{request.closure.by?.name ? ` by ${request.closure.by.name}` : ""}: {request.closure.reason}
        </div>
      )}

      {request.openElsewhere?.length > 0 && (
        <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">⚠ This subscriber is also waiting for the same item(s) on another request</p>
          <ul className="mt-1 space-y-0.5">
            {request.openElsewhere.map((o) => (
              <li key={`${o.requestId}-${o.categoryId}`}>
                {o.categoryPath}: {lineQty(o.remainingQty, request.lines.find((l) => String(l.categoryId) === String(o.categoryId)))} pending at <b>{o.branchName}</b> on{" "}
                <button type="button" onClick={() => router.push(`/stock/allotment/requests/${o.requestId}`)} className="font-mono font-semibold text-indigo-700 hover:underline">
                  {o.requestNumber}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-amber-800">Check before issuing, so the subscriber is not given the same thing twice.</p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Requested items</p>
                <p className="mt-0.5 text-sm text-slate-500">{request.lines.length} item(s) · from {request.branchId?.name}</p>
              </div>
              <div className="flex items-center gap-6">
                <div className="w-40"><IssuedProgress issued={request.issuedQty} requested={request.requestedQty} /></div>
                {canIssue && (
                  <button
                    type="button"
                    disabled={!anyFree}
                    onClick={() => setIssuing(true)}
                    title={!anyFree ? "No free stock for any open item at this branch" : ""}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <PackageCheck className="h-4 w-4" /> Issue items
                  </button>
                )}
              </div>
            </div>
            <LinesTable request={request} open={open} canCloseLine={canCloseLine} onCloseLine={(line) => setAsking({ line })} />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="mb-3 text-sm font-semibold text-slate-800">Handed over</p>
            {request.issues.length === 0 ? (
              <p className="text-sm text-slate-400">Nothing issued yet.</p>
            ) : (
              <div className="space-y-3">
                {[...request.issues].reverse().map((iss) => (
                  <div key={iss._id} className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3">
                    <p className="text-xs text-slate-500">{fmtDateTime(iss.at)}{iss.by?.name ? ` · ${iss.by.name}` : ""}</p>
                    {iss.lines.map((il, k) => (
                      <p key={k} className="mt-1 text-sm text-slate-800">
                        {request.lines.length > 1 && lineName(il.requestLineId) && <span className="mr-1 text-xs text-slate-500">{lineName(il.requestLineId)} ·</span>}
                        <b>{il.productName}</b> ×{fmtQty(il.quantity)}
                        <span className="ml-2 font-mono text-xs text-slate-500">
                          {il.units.map((u) => (u.quantity ? `${u.label} (${fmtQty(u.quantity)})` : u.label)).join(", ")}
                        </span>
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="mb-3 text-sm font-semibold text-slate-800">Subscriber</p>
            <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-sm">
              <dt className="text-slate-500">Order ID</dt><dd className="col-span-2 font-semibold text-slate-900">{request.subscriber?.orderId}</dd>
              <dt className="text-slate-500">Username</dt><dd className="col-span-2 text-slate-800">{request.subscriber?.username || "—"}</dd>
              <dt className="text-slate-500">Service</dt><dd className="col-span-2 text-slate-800">{request.subscriber?.serviceType || "—"}</dd>
              {extra.map(([k, v]) => (
                <React.Fragment key={k}><dt className="text-slate-500">{k}</dt><dd className="col-span-2 text-slate-800">{v}</dd></React.Fragment>
              ))}
            </dl>
            <button type="button" onClick={() => router.push(`/stock/allotment/subscribers?subscriberId=${request.subscriberId}`)} className="mt-3 text-sm font-semibold text-indigo-600 hover:underline">
              Everything this subscriber has →
            </button>
          </div>
          <WebsiteSyncCard request={request} canRetry={canDo("ISSUE")} onRetried={load} />
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="mb-3 text-sm font-semibold text-slate-800">History</p>
            <RequestHistory history={request.history} />
          </div>
        </div>
      </div>

      {issuing && <IssueModal request={request} onClose={() => setIssuing(false)} onIssued={load} />}
      {asking === "decline" && (
        <ReasonModal
          title="Decline this request?"
          hint="Nothing has been given on it. The request ends here and the website is told the reason. If the subscriber still needs something, the website sends a new request."
          confirmLabel="Decline"
          onClose={() => setAsking(null)}
          onConfirm={async (reason) => {
            try { await declineRequest(request._id, reason); toast.success("Request declined"); load(); } catch (err) { toast.error(err.message); throw err; }
          }}
        />
      )}
      {asking === "short-close" && (
        <ReasonModal
          title="Short close this request?"
          hint="Every item still pending is closed. What was given stays with the subscriber; nothing more will be issued on this request. The website is told the reason."
          confirmLabel="Short Close"
          onClose={() => setAsking(null)}
          onConfirm={async (reason) => {
            try { await shortCloseRequest(request._id, reason); toast.success("Request short closed"); load(); } catch (err) { toast.error(err.message); throw err; }
          }}
        />
      )}
      {asking?.line && (
        <ReasonModal
          title={`Close “${asking.line.categoryPath}”?`}
          hint={`${lineQty(asking.line.remainingQty, asking.line)} still pending on this item will not be issued. The other items carry on.`}
          confirmLabel="Close item"
          onClose={() => setAsking(null)}
          onConfirm={async (reason) => {
            try { await closeRequestLine(request._id, asking.line._id, reason); toast.success("Item closed"); load(); } catch (err) { toast.error(err.message); throw err; }
          }}
        />
      )}
    </div>
  );
};

export default ItemRequestDetail;
