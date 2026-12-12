'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { KeyRound, Plus, Settings2, BookOpen, ScrollText } from 'lucide-react';
import Pagination from '@/shared/ui/pagination/Pagination';
import { SearchableSelect } from '@/modules/stock/shared/StockSharedUI';
import { PageHeader, PrimaryButton, SearchBox, ResetButton, EmptyRow, LoadingRows, RowButton, th } from '@/modules/stock/inventoryTransfer/shared';
import { fetchClients } from './apiAccessApi';
import { StatusChips, ClientStatusBadge, TypeBadge, fmtRelative, PUBLIC_API_DOCS } from './apiAccessUi';
import ClientFormModal from './ClientFormModal';

const STATUS_OPTIONS = [
  { key: '', label: 'All' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'SUSPENDED', label: 'Suspended' },
];
const TYPE_OPTIONS = [
  { value: 'EXTERNAL', label: 'External' },
  { value: 'INTERNAL', label: 'Internal' },
];

const useDebounced = (value, ms = 300) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};

/* Administration → API Access → API Clients. */
const ApiClientsList = () => {
  const router = useRouter();
  const [status, setStatusRaw] = useState('');
  const [search, setSearchRaw] = useState('');
  const [type, setTypeRaw] = useState('');
  const q = useDebounced(search);
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchClients({ status, search: q, type, page, limit });
      setRows(res.rows);
      setTotal(res.total);
      setCounts(res.counts);
    } catch (e) {
      toast.error(e.message);
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [status, q, type, page, limit]);
  useEffect(() => { load(); }, [load]);
  // Every filter goes back to page 1, set in the handler (an effect would fetch twice).
  const resetting = (setter) => (v) => { setPage(1); setter(v); };
  const setStatus = resetting(setStatusRaw);
  const setSearch = resetting(setSearchRaw);
  const setType = resetting(setTypeRaw);

  const filtered = search || type;
  const cols = 7;

  return (
    <div className="min-h-screen bg-slate-50/60 p-6">
      <PageHeader icon={KeyRound} title="API Clients">
        <a
          href={PUBLIC_API_DOCS} target="_blank" rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
        >
          <BookOpen className="h-4 w-4" /> API Docs
        </a>
        <button
          type="button" onClick={() => router.push('/stock/admin/api-access/logs')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
        >
          <ScrollText className="h-4 w-4" /> API Logs
        </button>
        <PrimaryButton icon={Plus} onClick={() => setCreating(true)}>New Client</PrimaryButton>
      </PageHeader>

      <div className="mb-2.5 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="w-full sm:w-72"><SearchBox value={search} onChange={setSearch} placeholder="Search client…" /></div>
        <div className="w-full sm:w-52"><SearchableSelect value={type} onChange={setType} placeholder="All types" options={TYPE_OPTIONS} /></div>
        {filtered && <ResetButton onClick={() => { setSearch(''); setType(''); }} />}
      </div>
      <div className="mb-5">
        <StatusChips options={STATUS_OPTIONS} counts={counts} value={status} onChange={setStatus} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className={th}>Client</th>
                <th className={th}>Type</th>
                <th className={`${th} text-right!`}>Active Keys</th>
                <th className={th}>Permissions</th>
                <th className={th}>Last Used</th>
                <th className={th}>Status</th>
                <th className={`${th} text-right!`}>Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <LoadingRows cols={cols} /> : rows.length === 0 ? (
                <EmptyRow colSpan={cols} icon={KeyRound} title="No API clients yet" hint="Use New Client to give a company or one of our systems access to the API." />
              ) : rows.map((r) => (
                <tr key={r._id} className="transition hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <p className="text-sm font-semibold text-slate-900">{r.name}</p>
                    {r.contactName && <p className="text-xs text-slate-400">{r.contactName}</p>}
                  </td>
                  <td className="px-4 py-3"><TypeBadge type={r.type} /></td>
                  <td className="px-4 py-3 text-right text-sm tabular-nums text-slate-700">{r.activeKeys}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">
                    {r.moduleCount ? `${r.moduleCount} module${r.moduleCount === 1 ? '' : 's'}` : <span className="text-slate-400">None yet</span>}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600" title={r.lastUsedAt ? new Date(r.lastUsedAt).toLocaleString() : ''}>{fmtRelative(r.lastUsedAt)}</td>
                  <td className="px-4 py-3"><ClientStatusBadge status={r.status} /></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end">
                      {/* Labelled, unlike the 👁 on other lists: keys, permissions and restrictions are all set up inside, so it must read as somewhere to go and work. */}
                      <RowButton tone="indigo" icon={Settings2} title="Keys, permissions, restrictions and usage" onClick={() => router.push(`/stock/admin/api-access/clients/${r._id}`)}>Manage</RowButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {total > 10 && (
        <div className="mt-4">
          <Pagination currentPage={page} totalItems={total} itemsPerPage={limit} onPageChange={setPage} onItemsPerPageChange={(n) => { setLimit(n); setPage(1); }} />
        </div>
      )}

      {creating && (
        <ClientFormModal
          onClose={() => setCreating(false)}
          onSaved={(c) => { setCreating(false); router.push(`/stock/admin/api-access/clients/${c._id}`); }}
        />
      )}
    </div>
  );
};

export default ApiClientsList;
