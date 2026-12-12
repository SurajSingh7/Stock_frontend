'use client';

import React from 'react';
import { API_BACKEND_URL } from '@/config/getEnvVariables';

/* Words, colours and small pieces shared by the API Access pages. */

export const TYPE_LABEL = { EXTERNAL: 'External', INTERNAL: 'Internal' };
export const ENV_LABEL = { LIVE: 'Live', TEST: 'Test' };

// Where partners read the API's documentation (no key needed to open it).
export const PUBLIC_API_BASE = `${String(API_BACKEND_URL || '').replace(/\/api\/v1\/?$/, '')}/api/public/v1`;
export const PUBLIC_API_DOCS = `${PUBLIC_API_BASE}/docs`;

const TONE = {
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-700',
  rose: 'border-rose-200 bg-rose-50 text-rose-700',
  slate: 'border-slate-200 bg-slate-50 text-slate-600',
  indigo: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  sky: 'border-sky-200 bg-sky-50 text-sky-700',
  violet: 'border-violet-200 bg-violet-50 text-violet-700',
};

export const Badge = ({ tone = 'slate', dot = false, children, title }) => (
  <span title={title} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${TONE[tone]}`}>
    {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
    {children}
  </span>
);

export const ClientStatusBadge = ({ status }) =>
  status === 'SUSPENDED' ? <Badge tone="amber" dot>Suspended</Badge> : <Badge tone="emerald" dot>Active</Badge>;

export const TypeBadge = ({ type }) => <Badge tone={type === 'INTERNAL' ? 'violet' : 'sky'}>{TYPE_LABEL[type] || type}</Badge>;

export const KeyStateBadge = ({ state }) =>
  state === 'REVOKED' ? <Badge tone="rose">Revoked</Badge> : state === 'EXPIRED' ? <Badge tone="slate">Expired</Badge> : <Badge tone="emerald" dot>Active</Badge>;

export const EnvBadge = ({ env }) => (env === 'TEST' ? <Badge tone="amber" title="Reads only, cannot write">Test</Badge> : <Badge tone="indigo">Live</Badge>);

export const StatusCodeBadge = ({ code }) => {
  const tone = code >= 500 ? 'rose' : code >= 400 ? 'amber' : 'emerald';
  return <span className={`inline-flex rounded-md border px-1.5 py-0.5 font-mono text-xs font-bold ${TONE[tone]}`}>{code}</span>;
};

export const MethodTag = ({ method }) => {
  const tone = { GET: 'text-sky-700', POST: 'text-emerald-700', PUT: 'text-amber-700', PATCH: 'text-amber-700', DELETE: 'text-rose-700' }[method] || 'text-slate-600';
  return <span className={`font-mono text-xs font-bold ${tone}`}>{method}</span>;
};

// Status tabs, the Purchase Order Approval style: All indigo, the rest in their own colour.
const CHIP = {
  '': ['border-indigo-600 bg-indigo-600 text-white', 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100', 'bg-indigo-500 text-indigo-50', 'bg-indigo-100 text-indigo-700'],
  ACTIVE: ['border-emerald-600 bg-emerald-600 text-white', 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100', 'bg-emerald-500 text-emerald-50', 'bg-emerald-100 text-emerald-700'],
  SUSPENDED: ['border-amber-600 bg-amber-600 text-white', 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100', 'bg-amber-500 text-amber-50', 'bg-amber-100 text-amber-700'],
};
export const StatusChips = ({ options, counts, value, onChange }) => (
  <div className="flex flex-wrap gap-2">
    {options.map((o) => {
      const active = value === o.key;
      const [on, off, pillOn, pillOff] = CHIP[o.key] || CHIP[''];
      return (
        <button
          key={o.key || 'all'} type="button" onClick={() => onChange(o.key)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold shadow-sm transition ${active ? on : off}`}
        >
          {o.label}
          <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? pillOn : pillOff}`}>{counts?.[o.key || 'ALL'] ?? 0}</span>
        </button>
      );
    })}
  </div>
);

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : '—';

export const fmtRelative = (d) => {
  if (!d) return 'never';
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} days ago`;
  return fmtDate(d);
};

export const labelCls = 'mb-1.5 block text-xs font-bold text-slate-700';

export const SectionCard = ({ title, hint, children, actions }) => (
  <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
    {(title || actions) && (
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div>
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
        </div>
        {actions}
      </div>
    )}
    <div className="p-5">{children}</div>
  </div>
);
