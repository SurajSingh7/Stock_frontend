'use client';

import React from 'react';
import { ScrollText } from 'lucide-react';
import { EmptyRow, LoadingRows, th } from '@/modules/stock/inventoryTransfer/shared';
import { StatusCodeBadge, MethodTag, fmtDateTime } from './apiAccessUi';

/* Request log rows: the client's Usage tab and the API Logs page. */
const LogsTable = ({ rows, loading, showClient = false }) => {
  const cols = showClient ? 8 : 7;
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              <th className={th}>Time</th>
              {showClient && <th className={th}>Client</th>}
              <th className={th}>Key</th>
              <th className={th}>Method</th>
              <th className={th}>Endpoint</th>
              <th className={th}>Status</th>
              <th className={`${th} text-right!`}>ms</th>
              <th className={th}>IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? <LoadingRows cols={cols} /> : rows.length === 0 ? (
              <EmptyRow colSpan={cols} icon={ScrollText} title="No requests match" hint="Calls show up here as soon as a key is used." />
            ) : rows.map((l) => (
              <tr key={l._id} className="align-top transition hover:bg-slate-50/60">
                <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-600">{fmtDateTime(l.createdAt)}</td>
                {showClient && (
                  <td className="px-4 py-2.5 text-sm">
                    {l.clientId ? <span className="font-medium text-slate-800">{l.clientId.name}</span> : <span className="italic text-rose-600">Unknown key</span>}
                  </td>
                )}
                <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-500">{l.keyLabel || '—'}</td>
                <td className="px-4 py-2.5"><MethodTag method={l.method} /></td>
                <td className="px-4 py-2.5">
                  <p className="font-mono text-xs text-slate-800">{l.path}</p>
                  {l.error && <p className="mt-0.5 max-w-md text-xs text-rose-600">{l.error}</p>}
                </td>
                <td className="px-4 py-2.5"><StatusCodeBadge code={l.statusCode} /></td>
                <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-500">{l.durationMs}</td>
                <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-500">{l.ip || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default LogsTable;
