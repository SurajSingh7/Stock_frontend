'use client';

import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Send, RefreshCw, Webhook } from 'lucide-react';
import Pagination from '@/shared/ui/pagination/Pagination';
import { inputCls } from '@/modules/stock/shared/StockSharedUI';
import { EmptyRow, LoadingRows, RowButton, PrimaryButton, th } from '@/modules/stock/inventoryTransfer/shared';
import { updateClient, sendWebhookTest, fetchWebhookDeliveries, retryWebhookDelivery } from './apiAccessApi';
import { SectionCard, Badge, StatusCodeBadge, fmtDateTime, labelCls } from './apiAccessUi';

const DELIVERY_TONE = { DELIVERED: ['emerald', 'Delivered'], PENDING: ['sky', 'Waiting / retrying'], FAILED: ['rose', 'Failed'] };

const settingsOf = (c) => ({ url: c.webhook?.url || '', key: '', enabled: !!c.webhook?.enabled });

/*
  Webhook: where Stock tells this client about changes (an item request
  issued, closed, declined…). The client gives the URL and a key of its own;
  we send that key back as x-api-key and sign every body with it.
*/
const WebhookTab = ({ client, onSaved }) => {
  const [form, setForm] = useState(() => settingsOf(client));
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [lastTest, setLastTest] = useState(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(true);

  const hasKey = !!client.webhook?.keyLast4;
  const saved = settingsOf(client);
  const dirty = form.url !== saved.url || form.enabled !== saved.enabled || !!form.key;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWebhookDeliveries(client._id, { page, limit });
      setRows(res.rows);
      setTotal(res.total);
    } catch (e) { toast.error(e.message); } finally { setLoading(false); }
  }, [client._id, page, limit]);
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    setBusy(true);
    try {
      await updateClient(client._id, { webhook: { url: form.url.trim(), enabled: form.enabled, ...(form.key.trim() ? { key: form.key.trim() } : {}) } });
      toast.success('Webhook saved');
      onSaved();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const test = async () => {
    setTesting(true);
    try {
      const r = await sendWebhookTest(client._id);
      setLastTest(r);
      r.ok ? toast.success(`Delivered: HTTP ${r.statusCode} in ${r.durationMs} ms`) : toast.error(`Failed: ${r.error}`);
      load();
    } catch (e) { toast.error(e.message); } finally { setTesting(false); }
  };

  const retry = async (d) => {
    try {
      await retryWebhookDelivery(client._id, d._id);
      toast.success('Queued to send again');
      setTimeout(load, 2500);
    } catch (e) { toast.error(e.message); }
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="Webhook"
        hint="Stock calls this URL after every change to this client's item requests (issued, item closed, short closed, declined), so they never have to ask."
        actions={client.webhook?.enabled ? <Badge tone="emerald" dot>On</Badge> : <Badge tone="slate">Off</Badge>}
      >
        <div className="grid max-w-2xl gap-4">
          <div>
            <label className={labelCls}>Webhook URL</label>
            <input value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))} placeholder="https://noc.example.com/api/stock-updates" className={`${inputCls} font-mono`} />
          </div>
          <div>
            <label className={labelCls}>Their key</label>
            <input
              type="password" autoComplete="new-password"
              value={form.key} onChange={(e) => setForm((f) => ({ ...f, key: e.target.value }))}
              placeholder={hasKey ? `Saved (••••${client.webhook.keyLast4}). Type to replace it` : 'The key the client gave you'}
              className={`${inputCls} font-mono`}
            />
            <p className="mt-1.5 text-xs text-slate-400">Sent back to them as <span className="font-mono">x-api-key</span> and used to sign each call. Never shown again after saving.</p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.enabled} onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
            Webhook on
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="flex items-center gap-3">
            <button
              type="button" onClick={test} disabled={testing || dirty || !client.webhook?.url}
              title={dirty ? 'Save first' : ''}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <Send className="h-4 w-4" /> {testing ? 'Sending…' : 'Send test'}
            </button>
            {lastTest && (
              <span className={`text-sm ${lastTest.ok ? 'text-emerald-700' : 'text-rose-600'}`}>
                {lastTest.ok ? `✅ HTTP ${lastTest.statusCode} in ${lastTest.durationMs} ms` : `❌ ${lastTest.error}`}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {dirty && <span className="text-xs font-medium text-amber-600">Unsaved changes</span>}
            <PrimaryButton disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</PrimaryButton>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Recent deliveries"
        hint="Kept 90 days. A failed call is retried after 1 min, 5 min, 30 min and 2 h; after that it waits for Send again."
        actions={
          <button type="button" onClick={load} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        }
      >
        <div className="-mx-5 -mb-5 overflow-x-auto border-t border-slate-100">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className={th}>Time</th>
                <th className={th}>Event</th>
                <th className={th}>Request</th>
                <th className={th}>Status</th>
                <th className={th}>Tries</th>
                <th className={th}>Last answer</th>
                <th className={`${th} text-right!`}>Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <LoadingRows cols={7} rows={3} /> : rows.length === 0 ? (
                <EmptyRow colSpan={7} icon={Webhook} title="Nothing sent yet" hint="Deliveries show up here after the first change, or after Send test." />
              ) : rows.map((d) => {
                const [tone, label] = DELIVERY_TONE[d.status] || ['slate', d.status];
                return (
                  <tr key={d._id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-600">{fmtDateTime(d.createdAt)}</td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800">{d.event}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600">{d.refNumber || '—'}</td>
                    <td className="px-4 py-2.5"><Badge tone={tone}>{label}</Badge></td>
                    <td className="px-4 py-2.5 text-sm tabular-nums text-slate-600">{d.attempts?.length || 0}</td>
                    <td className="px-4 py-2.5">
                      {d.lastStatusCode ? <StatusCodeBadge code={d.lastStatusCode} /> : null}
                      {d.lastError && <p className="mt-0.5 max-w-sm break-words text-xs text-rose-600">{d.lastError}</p>}
                      {!d.lastStatusCode && !d.lastError && <span className="text-xs text-slate-400">—</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {d.status !== 'DELIVERED' && d.event !== 'TEST' && <RowButton icon={RefreshCw} onClick={() => retry(d)}>Send again</RowButton>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {total > 10 && (
        <Pagination currentPage={page} totalItems={total} itemsPerPage={limit} onPageChange={setPage} onItemsPerPageChange={(n) => { setLimit(n); setPage(1); }} />
      )}
    </div>
  );
};

export default WebhookTab;
