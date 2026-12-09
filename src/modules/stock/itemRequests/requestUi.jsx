"use client";

/* Read-outs for the store's Item Requests screens (and the return-state
   fields Employee Items reuses). */

import { unitLabel, inputCls } from "@/modules/stock/shared/StockSharedUI";

// Current process (2026-12) first; the rest are older rows' statuses, shown as they were.
export const REQUEST_STATUS = {
  PENDING: { label: "Pending", cls: "bg-amber-50 text-amber-700 ring-amber-200" },
  CLOSED: { label: "Closed", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  SHORT_CLOSED: { label: "Short Closed", cls: "bg-slate-100 text-slate-700 ring-slate-300" },
  DECLINED: { label: "Declined", cls: "bg-rose-50 text-rose-700 ring-rose-200" },
  // legacy
  PARTIAL: { label: "Pending", cls: "bg-amber-50 text-amber-700 ring-amber-200" },
  COMPLETED: { label: "Closed", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  PARTIALLY_CLOSED: { label: "Short Closed", cls: "bg-slate-100 text-slate-700 ring-slate-300" },
  REJECTED: { label: "Rejected (old)", cls: "bg-rose-50 text-rose-700 ring-rose-200" },
  WITHDRAWN: { label: "Withdrawn (old)", cls: "bg-zinc-100 text-zinc-600 ring-zinc-300" },
};

export const REQUEST_STATUS_TABS = ["PENDING", "CLOSED", "SHORT_CLOSED", "DECLINED"];

export const RequestStatusBadge = ({ status }) => {
  const s = REQUEST_STATUS[status] || { label: status, cls: "bg-slate-50 text-slate-600 ring-slate-200" };
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${s.cls}`}>{s.label}</span>;
};

export const fmtQty = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000));

// One line of a request (see ITEM_REQUEST_LINE_STATUS on the server).
export const LINE_STATUS = {
  PENDING: { label: "Pending", cls: "bg-amber-50 text-amber-700 ring-amber-200" },
  PARTIAL: { label: "Part given", cls: "bg-sky-50 text-sky-700 ring-sky-200" },
  DONE: { label: "Done", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  CLOSED: { label: "Closed", cls: "bg-slate-100 text-slate-600 ring-slate-300" },
};

export const LineStatusBadge = ({ status }) => {
  const s = LINE_STATUS[status] || LINE_STATUS.PENDING;
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${s.cls}`}>{s.label}</span>;
};

/* ============================================================= */
/* How a unit came back, as the store checks it: the same two    */
/* choices as Opening Stock, Condition and Working State.        */
/* Used by Employee Items.                                       */
/* value: { itemCondition: NEW|USED, workingState, note }        */
/* ============================================================= */
// A dead unit comes back as Faulty, then is written off on Dead Items (approval).
export const WORKING_STATES = { WORKING: "Working", FAULTY: "Faulty (Repairable)" };
export const emptyReturnState = () => ({ itemCondition: "USED", workingState: "WORKING", note: "" });
export const returnStateOk = (s) => s.workingState === "WORKING" || !!s.note.trim();
export const returnStateBody = (s) => ({ itemCondition: s.itemCondition, workingState: s.workingState, note: s.note.trim() });

export const ReturnStateFields = ({ value, onChange, compact = false }) => {
  const set = (patch) => onChange({ ...value, ...patch });
  const lbl = "mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500";
  return (
    <div className={compact ? "flex flex-wrap items-start gap-2" : ""}>
      <div className={compact ? "flex flex-wrap gap-2" : "grid grid-cols-2 gap-3"}>
        <label className={compact ? "w-32" : ""}>
          {!compact && <span className={lbl}>Condition</span>}
          <select value={value.itemCondition} onChange={(e) => set({ itemCondition: e.target.value })} className={inputCls} title="Condition">
            <option value="USED">Used</option>
            <option value="NEW">New (unused)</option>
          </select>
        </label>
        <label className={compact ? "w-48" : ""}>
          {!compact && <span className={lbl}>Working State</span>}
          <select
            value={value.workingState}
            onChange={(e) => set({ workingState: e.target.value })}
            title="Working State"
            className={`${inputCls} ${value.workingState === "FAULTY" ? "border-amber-300 bg-amber-50" : value.workingState === "BEYOND_REPAIR" ? "border-rose-300 bg-rose-50" : ""}`}
          >
            {Object.entries(WORKING_STATES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      <div className={compact ? "min-w-40 flex-1" : "mt-2"}>
        <input
          value={value.note}
          onChange={(e) => set({ note: e.target.value })}
          placeholder={value.workingState === "WORKING" ? "Note (optional)" : "Fault / reason *"}
          className={`${inputCls} ${!returnStateOk(value) ? "border-rose-300" : ""}`}
        />
        {value.workingState === "FAULTY" && <p className="mt-0.5 text-[11px] font-medium text-amber-700">Goes to Repair &amp; Warranty (dead? write it off on Dead Items)</p>}
        {value.workingState === "WORKING" && !compact && <p className="mt-0.5 text-[11px] text-slate-500">Back on the shelf as {value.itemCondition === "NEW" ? "New" : "Used"}</p>}
      </div>
    </div>
  );
};

// "3" for units, "50 Meter" for a batch line.
export const lineQty = (n, line) => `${fmtQty(n || 0)}${line?.trackingMethod === "quantity" ? ` ${unitLabel(line.unit)}` : ""}`;

// The one-line "what is this request" for lists.
export const requestSummary = (r) => (r.lines || []).map((l) => `${l.categoryPath} ×${lineQty(l.requestedQty, l)}`).join(", ");

// "2 / 5" with a bar: how much of a request has been handed over.
export const IssuedProgress = ({ issued, requested }) => {
  const pct = requested > 0 ? Math.min(100, Math.round((issued / requested) * 100)) : 0;
  return (
    <div className="min-w-24">
      <p className="text-sm tabular-nums text-slate-800">
        <span className="font-semibold">{fmtQty(issued || 0)}</span>
        <span className="text-slate-400"> / {fmtQty(requested || 0)}</span>
      </p>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-indigo-500"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

export const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

const HISTORY_LABEL = {
  CREATED: "Request raised",
  ISSUED: "Items issued",
  LINE_CLOSED: "Item closed",
  CLOSED: "Closed: everything given",
  SHORT_CLOSED: "Short closed",
  DECLINED: "Declined",
  // older rows
  COMPLETED: "Completed",
  RECEIVED: "Items received back",
  REPLACED: "Item replaced",
  REJECTED: "Rejected",
  RESENT: "Edited and sent again",
  WITHDRAWN: "Withdrawn by the requester",
};
const HISTORY_DOT = {
  DECLINED: "bg-rose-500 ring-rose-50",
  REJECTED: "bg-rose-500 ring-rose-50",
  CLOSED: "bg-emerald-500 ring-emerald-50",
  COMPLETED: "bg-emerald-500 ring-emerald-50",
};

export const RequestHistory = ({ history = [] }) => (
  <ol className="relative ml-2 space-y-3 border-l border-slate-200 pl-5">
    {history.map((h, i) => (
      <li key={i} className="relative">
        <span className={`absolute -left-6.75 top-1 h-3 w-3 rounded-full ring-4 ${HISTORY_DOT[h.action] || "bg-indigo-500 ring-indigo-50"}`} />
        <p className="text-xs text-slate-400">
          {fmtDateTime(h.at)}
          {h.byName ? ` · ${h.byName}` : ""}
        </p>
        <p className="text-sm font-medium text-slate-800">{HISTORY_LABEL[h.action] || h.action}</p>
        {h.note && <p className="text-xs text-slate-500">{h.note}</p>}
      </li>
    ))}
  </ol>
);

/* Did the requesting website hear about the latest change? (its webhook)
   webhook: { status: PENDING | DELIVERED | FAILED, lastError, attempts } | null */
export const WEBHOOK_SYNC = {
  DELIVERED: { label: "Synced", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  PENDING: { label: "Sending…", cls: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  FAILED: { label: "Sync failed", cls: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
};

export const WebhookSyncBadge = ({ webhook }) => {
  if (!webhook) return <span className="text-xs text-slate-300">—</span>;
  const s = WEBHOOK_SYNC[webhook.status] || WEBHOOK_SYNC.PENDING;
  const retrying = webhook.status === "PENDING" && webhook.attempts > 0;
  return (
    <span
      title={webhook.lastError ? `Last try: ${webhook.lastError}` : ""}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${s.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {retrying ? `Retrying (${webhook.attempts})` : s.label}
    </span>
  );
};
