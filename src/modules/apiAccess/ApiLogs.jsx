'use client';

import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { ScrollText, RefreshCw } from 'lucide-react';
import Pagination from '@/shared/ui/pagination/Pagination';
import { SearchableSelect } from '@/modules/stock/shared/StockSharedUI';
import DateRangeButton from '@/modules/stock/shared/DateRangeButton';
import { PageHeader, SearchBox, ResetButton } from '@/modules/stock/inventoryTransfer/shared';
import { fetchLogs, fetchClients } from './apiAccessApi';
import LogsTable from './LogsTable';

const STATUS_TABS = [
  { key: '', label: 'All' },
  { key: '2xx', label: 'Success' },
  { key: '4xx', label: 'Refused (4xx)' },
  { key: '5xx', label: 'Server errors (5xx)' },
];
const METHOD_OPTIONS = ['GET', 'POST', 'PUT', 'DELETE'].map((m) => ({ value: m, label: m }));

/* Administration → API Access → API Logs: every call, every client. */
const ApiLogs = () => {
  const [clients, setClients] = useState([]);
  const [clientId, setClientIdRaw] = useState('');
  const [status, setStatusRaw] = useState('');
  const [method, setMethodRaw] = useState('');
  const [search, setSearchRaw] = useState('');
  const [from, setFromRaw] = useState('');
  const [to, setToRaw] = useState('');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchClients({ limit: 100 }).then((r) => setClients(r.rows)).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchLogs({ clientId, status, method, search: search.trim(), from, to, page, limit });
      setRows(res.rows);
      setTotal(res.total);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [clientId, status, method, search, from, to, page, limit]);
  useEffect(() => {
    const t = setTimeout(load, 250); // the search box types straight into the query
    return () => clearTimeout(t);
  }, [load]);
  // Every filter goes back to page 1, set in the handler (an effect would fetch twice).
  const resetting = (setter) => (v) => { setPage(1); setter(v); };
  const setClientId = resetting(setClientIdRaw);
  const setStatus = resetting(setStatusRaw);
  const setMethod = resetting(setMethodRaw);
  const setSearch = resetting(setSearchRaw);
  const setFrom = resetting(setFromRaw);
  const setTo = resetting(setToRaw);

  const filtered = clientId || method || search || from || to;
  const clientOptions = [
    ...clients.map((c) => ({ value: c._id, label: c.name })),
    { value: 'unknown', label: 'Unknown key (refused)' },
  ];

  return (
    <div className="min-h-screen bg-slate-50/60 p-6">
      <PageHeader icon={ScrollText} title="API Logs">
        <button
          type="button" onClick={load} disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </PageHeader>

      <div className="mb-2.5 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="w-full sm:w-72"><SearchBox value={search} onChange={setSearch} placeholder="Search endpoint, e.g. /categories" /></div>
        <div className="w-full sm:w-52"><SearchableSelect value={clientId} onChange={setClientId} placeholder="All clients" options={clientOptions} /></div>
        <div className="w-full sm:w-40"><SearchableSelect value={method} onChange={setMethod} placeholder="All methods" options={METHOD_OPTIONS} /></div>
        <DateRangeButton from={from} to={to} onFrom={setFrom} onTo={setTo} hint="Requests made between these dates" />
        {filtered && <ResetButton onClick={() => { setClientId(''); setMethod(''); setSearch(''); setFrom(''); setTo(''); }} />}
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        {STATUS_TABS.map((t) => (
          <button
            key={t.key || 'all'} type="button" onClick={() => setStatus(t.key)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold shadow-sm transition ${
              status === t.key ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
        <span className="ml-auto self-center text-sm text-slate-500">{loading ? 'Loading…' : `${total.toLocaleString('en-IN')} request${total === 1 ? '' : 's'}`}</span>
      </div>

      <LogsTable rows={rows} loading={loading} showClient />

      {total > 10 && (
        <div className="mt-4">
          <Pagination currentPage={page} totalItems={total} itemsPerPage={limit} onPageChange={setPage} onItemsPerPageChange={(n) => { setLimit(n); setPage(1); }} />
        </div>
      )}
      <p className="mt-4 text-center text-xs text-slate-400">Each call is logged after it is answered. Logs are kept for 90 days.</p>
    </div>
  );
};

export default ApiLogs;
