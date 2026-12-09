'use client';

import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Plus, Ban, KeyRound, X, Pencil } from 'lucide-react';
import Pagination from '@/shared/ui/pagination/Pagination';
import { Modal, inputCls } from '@/modules/stock/shared/StockSharedUI';
import { EmptyRow, RowMenu, ReasonDialog, PrimaryButton, th } from '@/modules/stock/inventoryTransfer/shared';
import { updateClient, revokeKey, renameKey, fetchUsage, fetchLogs } from './apiAccessApi';
import { SectionCard, KeyStateBadge, EnvBadge, fmtDate, fmtRelative, labelCls } from './apiAccessUi';
import GenerateKeyModal from './GenerateKeyModal';
import LogsTable from './LogsTable';

/* The four tabs of an API client: Keys, Permissions, Restrictions, Usage. */

const SaveBar = ({ dirty, busy, onSave, onReset }) => (
  <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
    {dirty && <span className="mr-auto text-xs font-medium text-amber-600">Unsaved changes</span>}
    {dirty && (
      <button type="button" onClick={onReset} disabled={busy} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">
        Discard
      </button>
    )}
    <PrimaryButton disabled={!dirty || busy} onClick={onSave}>{busy ? 'Saving…' : 'Save'}</PrimaryButton>
  </div>
);

/* ── Keys ────────────────────────────────────────────────────────────────── */

// Renames the label only. The key itself stays the same, so nothing changes on
// the client's server.
const RenameKeyModal = ({ clientId, apiKey, onSaved, onClose }) => {
  const [name, setName] = useState(apiKey.name);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Key name is required');
    setBusy(true);
    try {
      await renameKey(clientId, apiKey._id, name.trim());
      toast.success('Key renamed');
      onSaved();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal title="Edit Key" onClose={() => !busy && onClose()} maxWidth="max-w-md">
      <form onSubmit={save} className="space-y-4">
        <div>
          <label className={labelCls}>Key Name <span className="text-rose-500">*</span></label>
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} autoFocus maxLength={60} />
          <p className="mt-1.5 text-xs text-slate-500">
            Only the name changes. The key <span className="font-mono">{apiKey.masked}</span> stays the same, so nothing needs to change on the client&apos;s side.
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">Cancel</button>
          <button type="submit" disabled={busy || !name.trim() || name.trim() === apiKey.name} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50">
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export const KeysTab = ({ client, catalog, onChanged }) => {
  const [generating, setGenerating] = useState(false);
  const [revoking, setRevoking] = useState(null);
  const [editing, setEditing] = useState(null);
  // Active by default: the keys that work right now are what an admin opens
  // this tab for. Revoked ones are history; Expired show under All.
  const [show, setShow] = useState('ACTIVE');
  const maxKeys = catalog?.maxActiveKeys || 2;
  const activeCount = client.keys.filter((k) => k.state === 'ACTIVE').length;
  const atLimit = activeCount >= maxKeys;
  const keys = show ? client.keys.filter((k) => k.state === show) : client.keys;
  const cols = 8;

  return (
    <SectionCard
      title={`API Keys (${activeCount} of ${maxKeys} active)`}
      hint="Give each server its own key. To rotate: generate a new key, switch the client over, then revoke the old one."
      actions={
        <div className="flex items-center gap-2">
          <select value={show} onChange={(e) => setShow(e.target.value)} className={`${inputCls} w-36`}>
            <option value="ACTIVE">Active</option>
            <option value="REVOKED">Revoked</option>
            <option value="">All</option>
          </select>
          <span title={atLimit ? `At most ${maxKeys} active keys. Revoke one first.` : ''}>
            {/* Own button rather than the shared PrimaryButton, which can wrap its label in a tight header. */}
            <button
              type="button" disabled={atLimit} onClick={() => setGenerating(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> Generate Key
            </button>
          </span>
        </div>
      }
    >
      {atLimit && (
        <p className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
          This client already has {maxKeys} active keys. Revoke one before generating another.
        </p>
      )}
      {!client.permissions?.length && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          This client has no permissions yet, so its keys can&apos;t call anything. Set them on the Permissions tab.
        </p>
      )}
      <div className="-mx-5 -mb-5 overflow-x-auto border-t border-slate-100">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              <th className={th}>Name</th>
              <th className={th}>Key</th>
              <th className={th}>Env</th>
              <th className={th}>Created</th>
              <th className={th}>Expires</th>
              <th className={th}>Last Used</th>
              <th className={th}>Status</th>
              <th className={`${th} text-right!`}>Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {client.keys.length === 0 ? (
              <EmptyRow colSpan={cols} icon={KeyRound} title="No keys yet" hint="Generate a key to give this client access." />
            ) : keys.length === 0 ? (
              <EmptyRow
                colSpan={cols} icon={KeyRound}
                title={show === 'ACTIVE' ? 'No active keys' : 'No revoked keys'}
                hint={show === 'ACTIVE' ? 'Generate a key, or choose All to see old ones.' : null}
              />
            ) : keys.map((k) => (
              <tr key={k._id} className={k.state === 'ACTIVE' ? '' : 'bg-slate-50/50 text-slate-400'}>
                <td className="px-4 py-3 text-sm font-semibold text-slate-800">{k.name}</td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">{k.masked}</td>
                <td className="px-4 py-3"><EnvBadge env={k.env} /></td>
                <td className="px-4 py-3 text-sm text-slate-600">
                  {fmtDate(k.createdAt)}
                  {k.createdBy?.name && <p className="text-xs text-slate-400">by {k.createdBy.name}</p>}
                </td>
                <td className="px-4 py-3 text-sm text-slate-600">{k.expiresAt ? fmtDate(k.expiresAt) : 'Never'}</td>
                <td className="px-4 py-3 text-sm text-slate-600" title={k.lastUsedIp ? `from ${k.lastUsedIp}` : ''}>{fmtRelative(k.lastUsedAt)}</td>
                <td className="px-4 py-3">
                  <KeyStateBadge state={k.state} />
                  {k.state === 'REVOKED' && (
                    <p className="mt-1 text-xs text-slate-400">
                      {fmtDate(k.revokedAt)}{k.revokedBy?.name ? ` by ${k.revokedBy.name}` : ''}{k.revokeReason ? `: ${k.revokeReason}` : ''}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end">
                    {k.state !== 'REVOKED' && (
                      <RowMenu
                        items={[
                          { label: 'Edit', icon: Pencil, onClick: () => setEditing(k) },
                          { label: 'Revoke', icon: Ban, onClick: () => setRevoking(k) },
                        ]}
                      />
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {generating && (
        <GenerateKeyModal client={client} expiryChoices={catalog?.expiryChoices} onGenerated={onChanged} onClose={() => setGenerating(false)} />
      )}
      {editing && (
        <RenameKeyModal
          clientId={client._id} apiKey={editing}
          onSaved={() => { setEditing(null); onChanged(); }}
          onClose={() => setEditing(null)}
        />
      )}
      {revoking && (
        <ReasonDialog
          title={`Revoke ${revoking.name}`} confirmLabel="Revoke" required={false} placeholder="e.g. key leaked, server retired"
          message={<>Revoke <b>{revoking.masked}</b>? Every request with this key will be refused right away. This cannot be undone.</>}
          onSubmit={async (reason) => {
            try {
              await revokeKey(client._id, revoking._id, reason);
              toast.success('Key revoked');
              setRevoking(null);
              onChanged();
            } catch (e) { toast.error(e.message); }
          }}
          onClose={() => setRevoking(null)}
        />
      )}
    </SectionCard>
  );
};

/* ── Permissions ─────────────────────────────────────────────────────────── */

const toGrid = (permissions = []) => Object.fromEntries(permissions.map((p) => [p.module, [...p.actions]]));

export const PermissionsTab = ({ client, catalog, onSaved }) => {
  const [grid, setGrid] = useState(() => toGrid(client.permissions));
  const [busy, setBusy] = useState(false);
  const allActions = ['READ', 'CREATE', 'UPDATE', 'DELETE'];
  const original = JSON.stringify(toGrid(client.permissions));
  const normalised = Object.fromEntries(Object.entries(grid).filter(([, a]) => a.length));
  const dirty = JSON.stringify(normalised) !== original;

  const toggle = (mod, action) =>
    setGrid((g) => {
      const cur = new Set(g[mod] || []);
      if (cur.has(action)) {
        cur.delete(action);
        // Without READ the others make little sense, so dropping READ clears the row.
        if (action === 'READ') cur.clear();
      } else {
        cur.add(action);
        cur.add('READ');
      }
      return { ...g, [mod]: allActions.filter((a) => cur.has(a)) };
    });

  const save = async () => {
    setBusy(true);
    try {
      const permissions = Object.entries(normalised).map(([module, actions]) => ({ module, actions }));
      await updateClient(client._id, { permissions });
      toast.success('Permissions saved: they apply from the next request');
      onSaved();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <SectionCard title="Permissions" hint="What this client's keys can do. Applies to every key of the client. Test keys only ever read.">
      <div className="-mx-5 overflow-x-auto border-y border-slate-100">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              <th className={th}>Module</th>
              {allActions.map((a) => <th key={a} className={`${th} text-center!`}>{a[0] + a.slice(1).toLowerCase()}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(catalog?.modules || []).map((m) => (
              <tr key={m.key}>
                <td className="px-4 py-3">
                  <p className="text-sm font-semibold text-slate-800">{m.label}</p>
                  <p className="text-xs text-slate-400">{m.description}</p>
                </td>
                {allActions.map((a) => (
                  <td key={a} className="px-4 py-3 text-center">
                    {m.actions.includes(a) ? (
                      <input
                        type="checkbox" checked={(grid[m.key] || []).includes(a)} onChange={() => toggle(m.key, a)}
                        className="h-4 w-4 cursor-pointer rounded border-slate-300 text-indigo-600"
                      />
                    ) : <span className="text-slate-300" title="Not offered on the public API">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-400">More modules appear here as they are added to the public API.</p>
      <SaveBar dirty={dirty} busy={busy} onSave={save} onReset={() => setGrid(toGrid(client.permissions))} />
    </SectionCard>
  );
};

/* ── Restrictions ────────────────────────────────────────────────────────── */

const restrictionsOf = (c) => ({
  scope: c.branchAccess?.scope || 'ALL',
  branchIds: (c.branchAccess?.branchIds || []).map(String),
  ipAllowlist: c.ipAllowlist || [],
  rateLimitPerMin: c.rateLimitPerMin || 60,
});

export const RestrictionsTab = ({ client, catalog, onSaved }) => {
  const [form, setForm] = useState(() => restrictionsOf(client));
  const [ipDraft, setIpDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(restrictionsOf(client));

  const addIp = () => {
    const ip = ipDraft.trim();
    if (!ip) return;
    if (!/^[0-9a-fA-F:.]+$/.test(ip)) return toast.error('Enter a single IP address, e.g. 103.21.44.10');
    if (!form.ipAllowlist.includes(ip)) setForm((f) => ({ ...f, ipAllowlist: [...f.ipAllowlist, ip] }));
    setIpDraft('');
  };
  const toggleBranch = (id) =>
    setForm((f) => ({ ...f, branchIds: f.branchIds.includes(id) ? f.branchIds.filter((b) => b !== id) : [...f.branchIds, id] }));

  const save = async () => {
    setBusy(true);
    try {
      await updateClient(client._id, {
        branchAccess: { scope: form.scope, branchIds: form.scope === 'SELECTED' ? form.branchIds : [] },
        ipAllowlist: form.ipAllowlist,
        rateLimitPerMin: Number(form.rateLimitPerMin),
      });
      toast.success('Restrictions saved');
      onSaved();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <SectionCard title="Restrictions" hint="All optional. They narrow what the permissions allow; they never add to it.">
      <div className="space-y-6">
        <div>
          <label className={labelCls}>Branch Access</label>
          <div className="flex flex-wrap gap-4 text-sm text-slate-700">
            {[['ALL', 'All branches'], ['SELECTED', 'Only selected branches']].map(([v, l]) => (
              <label key={v} className="flex cursor-pointer items-center gap-2">
                <input type="radio" checked={form.scope === v} onChange={() => setForm((f) => ({ ...f, scope: v }))} className="h-4 w-4 text-indigo-600" /> {l}
              </label>
            ))}
          </div>
          {form.scope === 'SELECTED' && (
            <div className="mt-3 flex max-h-56 flex-wrap gap-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              {(catalog?.branches || []).map((b) => {
                const on = form.branchIds.includes(String(b._id));
                return (
                  <button
                    key={b._id} type="button" onClick={() => toggleBranch(String(b._id))}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${on ? 'border-indigo-500 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'}`}
                  >
                    {b.name} <span className={on ? 'text-indigo-200' : 'text-slate-400'}>{b.code}</span>
                  </button>
                );
              })}
            </div>
          )}
          <p className="mt-1.5 text-xs text-slate-400">Limits branch data (today: the Branches endpoints).</p>
        </div>

        <div>
          <label className={labelCls}>IP Allowlist</label>
          <div className="flex max-w-md gap-2">
            <input
              value={ipDraft} onChange={(e) => setIpDraft(e.target.value)} placeholder="e.g. 103.21.44.10"
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addIp(); } }}
              className={`${inputCls} font-mono`}
            />
            <button type="button" onClick={addIp} className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50">Add IP</button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {form.ipAllowlist.length === 0 ? (
              <span className="text-xs text-slate-400">Empty: requests are accepted from any IP.</span>
            ) : form.ipAllowlist.map((ip) => (
              <span key={ip} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white py-0.5 pl-2.5 pr-1 font-mono text-xs text-slate-700">
                {ip}
                <button type="button" onClick={() => setForm((f) => ({ ...f, ipAllowlist: f.ipAllowlist.filter((x) => x !== ip) }))} className="rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600">
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-slate-400">The client&apos;s server IPs. Exact addresses only.</p>
        </div>

        <div>
          <label className={labelCls}>Rate Limit</label>
          <div className="flex items-center gap-2">
            <input
              type="number" min={1} max={1000} value={form.rateLimitPerMin}
              onChange={(e) => setForm((f) => ({ ...f, rateLimitPerMin: e.target.value === '' ? '' : Number(e.target.value) }))}
              className={`${inputCls} w-28`}
            />
            <span className="text-sm text-slate-500">requests per minute, per key</span>
          </div>
        </div>
      </div>
      <SaveBar dirty={dirty} busy={busy} onSave={save} onReset={() => setForm(restrictionsOf(client))} />
    </SectionCard>
  );
};

/* ── Usage ───────────────────────────────────────────────────────────────── */

const Stat = ({ label, value, tone = 'text-slate-900', sub }) => (
  <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
    <p className={`mt-1 text-2xl font-bold tabular-nums ${tone}`}>{Number(value || 0).toLocaleString('en-IN')}</p>
    {sub && <p className="text-xs text-slate-400">{sub}</p>}
  </div>
);

export const UsageTab = ({ client, catalog }) => {
  const [usage, setUsage] = useState(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchUsage(client._id).then(setUsage).catch((e) => toast.error(e.message)); }, [client._id]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchLogs({ clientId: client._id, status, page, limit });
      setRows(res.rows);
      setTotal(res.total);
    } catch (e) { toast.error(e.message); } finally { setLoading(false); }
  }, [client._id, status, page, limit]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Requests today" value={usage?.today.total} />
        <Stat label="Errors today" value={usage?.today.errors} tone={usage?.today.errors ? 'text-rose-600' : 'text-slate-900'} />
        <Stat label="Last 7 days" value={usage?.week.total} />
        <Stat label="Errors, 7 days" value={usage?.week.errors} tone={usage?.week.errors ? 'text-rose-600' : 'text-slate-900'} />
      </div>

      {usage && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className={th}>Day</th>
                {usage.days.map((d) => (
                  <th key={d.date} className={`${th} text-right!`}>
                    {new Date(`${d.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit' })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-4 py-2 font-medium text-slate-600">Requests</td>
                {usage.days.map((d) => <td key={d.date} className="px-4 py-2 text-right tabular-nums text-slate-800">{d.total}</td>)}
              </tr>
              <tr>
                <td className="px-4 py-2 font-medium text-slate-600">Errors</td>
                {usage.days.map((d) => <td key={d.date} className={`px-4 py-2 text-right tabular-nums ${d.errors ? 'text-rose-600' : 'text-slate-400'}`}>{d.errors}</td>)}
              </tr>
              <tr>
                <td className="px-4 py-2 font-medium text-slate-600">Avg ms</td>
                {usage.days.map((d) => <td key={d.date} className="px-4 py-2 text-right tabular-nums text-slate-500">{d.total ? d.avgMs : '—'}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {[['', 'All'], ['2xx', 'Success'], ['4xx', 'Refused (4xx)'], ['5xx', 'Server errors (5xx)']].map(([v, l]) => (
          <button
            key={v || 'all'} type="button" onClick={() => { setStatus(v); setPage(1); }}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${status === v ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
          >
            {l}
          </button>
        ))}
        <span className="ml-auto text-xs text-slate-400">Logs are kept {catalog?.logRetentionDays || 90} days.</span>
      </div>

      <LogsTable rows={rows} loading={loading} />

      {total > 10 && (
        <Pagination currentPage={page} totalItems={total} itemsPerPage={limit} onPageChange={setPage} onItemsPerPageChange={(n) => { setLimit(n); setPage(1); }} />
      )}
    </div>
  );
};
