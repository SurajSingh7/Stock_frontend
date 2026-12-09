'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { PauseCircle, PlayCircle, Pencil, KeyRound, ShieldCheck, SlidersHorizontal, Activity, Webhook } from 'lucide-react';
import { BackHeader, ReasonDialog, ConfirmDialog } from '@/modules/stock/inventoryTransfer/shared';
import { fetchClient, fetchCatalog, setClientStatus } from './apiAccessApi';
import { ClientStatusBadge, TypeBadge, fmtDate } from './apiAccessUi';
import ClientFormModal from './ClientFormModal';
import { KeysTab, PermissionsTab, RestrictionsTab, UsageTab } from './ClientTabs';
import WebhookTab from './WebhookTab';

const TABS = [
  { key: 'keys', label: 'Keys', icon: KeyRound },
  { key: 'permissions', label: 'Permissions', icon: ShieldCheck },
  { key: 'restrictions', label: 'Restrictions', icon: SlidersHorizontal },
  { key: 'webhook', label: 'Webhook', icon: Webhook },
  { key: 'usage', label: 'Usage', icon: Activity },
];

/* Administration → API Access → API Clients → one client. */
const ApiClientDetail = ({ clientId }) => {
  const router = useRouter();
  const [client, setClient] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [tab, setTab] = useState('keys');
  const [popup, setPopup] = useState(null); // 'edit' | 'suspend' | 'activate'
  const [busy, setBusy] = useState(false);
  // Bumped after a save so the tab forms restart from the saved values.
  const [version, setVersion] = useState(0);

  const load = useCallback(async () => {
    try {
      setClient(await fetchClient(clientId));
      setVersion((v) => v + 1);
    } catch (e) {
      toast.error(e.message);
    }
  }, [clientId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { fetchCatalog().then(setCatalog).catch((e) => toast.error(e.message)); }, []);

  if (!client) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;
  }

  const suspended = client.status === 'SUSPENDED';
  const activeKeys = client.keys.filter((k) => k.state === 'ACTIVE').length;
  const contact = [client.contactName, client.contactEmail, client.contactPhone].filter(Boolean).join(' · ');

  const changeStatus = async (status, reason) => {
    setBusy(true);
    try {
      await setClientStatus(client._id, status, reason);
      toast.success(status === 'SUSPENDED' ? 'Client suspended: every key is refused' : 'Client activated');
      setPopup(null);
      load();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-slate-50/60 p-6">
      <BackHeader
        onBack={() => router.push('/stock/admin/api-access/clients')}
        title={client.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <TypeBadge type={client.type} />
            <ClientStatusBadge status={client.status} />
            <span>{activeKeys} active key{activeKeys === 1 ? '' : 's'}</span>
            {contact && <span className="text-slate-400">· {contact}</span>}
          </span>
        }
      >
        <div className="flex gap-2">
          <button
            type="button" onClick={() => setPopup('edit')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
          >
            <Pencil className="h-4 w-4" /> Edit
          </button>
          {suspended ? (
            <button type="button" onClick={() => setPopup('activate')} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700">
              <PlayCircle className="h-4 w-4" /> Activate
            </button>
          ) : (
            <button type="button" onClick={() => setPopup('suspend')} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700 shadow-sm transition hover:bg-amber-100">
              <PauseCircle className="h-4 w-4" /> Suspend
            </button>
          )}
        </div>
      </BackHeader>

      {suspended && (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Suspended: every request from this client is refused. Its keys are kept and work again once you activate it.
        </p>
      )}
      {client.notes && <p className="mt-3 text-sm text-slate-500">{client.notes}</p>}

      <nav className="mb-4 mt-5 flex flex-wrap gap-1 border-b border-slate-200">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key} type="button" onClick={() => setTab(key)}
            className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              tab === key ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </nav>

      {tab === 'keys' && <KeysTab client={client} catalog={catalog} onChanged={load} />}
      {tab === 'permissions' && <PermissionsTab key={version} client={client} catalog={catalog} onSaved={load} />}
      {tab === 'restrictions' && <RestrictionsTab key={version} client={client} catalog={catalog} onSaved={load} />}
      {tab === 'webhook' && <WebhookTab key={version} client={client} onSaved={load} />}
      {tab === 'usage' && <UsageTab client={client} catalog={catalog} />}

      <p className="mt-6 text-xs text-slate-400">
        Created {fmtDate(client.createdAt)}{client.createdBy?.name ? ` by ${client.createdBy.name}` : ''}. Every change here is recorded in the Audit Log.
      </p>

      {popup === 'edit' && <ClientFormModal client={client} onClose={() => setPopup(null)} onSaved={() => { setPopup(null); load(); }} />}
      {popup === 'suspend' && (
        <ReasonDialog
          title={`Suspend ${client.name}`} confirmLabel="Suspend" tone="rose" required={false} placeholder="e.g. unusual traffic, contract paused"
          message={<>Suspend <b>{client.name}</b>? All of its keys stop working right away, until you activate it again.</>}
          onSubmit={(reason) => changeStatus('SUSPENDED', reason)}
          onClose={() => setPopup(null)}
        />
      )}
      {popup === 'activate' && (
        <ConfirmDialog
          title={`Activate ${client.name}`} tone="emerald" confirmLabel="Activate" busy={busy}
          message={<>Activate <b>{client.name}</b>? Its active keys will work again straight away.</>}
          onConfirm={() => changeStatus('ACTIVE')}
          onClose={() => setPopup(null)}
        />
      )}
    </div>
  );
};

export default ApiClientDetail;
