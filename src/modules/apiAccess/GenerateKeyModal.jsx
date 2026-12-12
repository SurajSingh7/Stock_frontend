'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Copy, Check, AlertTriangle, ShieldCheck } from 'lucide-react';
import { Modal, inputCls } from '@/modules/stock/shared/StockSharedUI';
import { generateKey } from './apiAccessApi';
import { labelCls } from './apiAccessUi';

const EXPIRY_LABEL = { 30: '30 days', 90: '90 days', 180: '6 months', 365: '1 year' };

/*
  Generate Key, then the one and only look at it.

  The second step cannot be closed by Escape or a click outside, and Done
  needs the "I have copied it" tick: a key closed by accident is a key that
  has to be revoked and made again.
*/
const GenerateKeyModal = ({ client, expiryChoices = [30, 90, 180, 365], onGenerated, onClose }) => {
  const [form, setForm] = useState({ name: '', env: 'LIVE', expiresInDays: '365' });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { key, record }
  const [copied, setCopied] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error('Key name is required');
    setBusy(true);
    try {
      const res = await generateKey(client._id, {
        name: form.name.trim(),
        env: form.env,
        expiresInDays: form.expiresInDays === 'never' ? null : Number(form.expiresInDays),
      });
      setResult(res);
      onGenerated?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result.key);
      setCopied(true);
      toast.success('Key copied');
    } catch {
      toast.error('Could not copy. Select the key and copy it by hand.');
    }
  };

  if (result) {
    return (
      // No title prop: Modal would draw a ✕ that could not close anything here.
      <Modal onClose={() => {}} maxWidth="max-w-xl">
        <p className="mb-3 text-base font-semibold text-gray-900">Key generated: copy it now</p>
        <div className="flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>This key will <b>not be shown again</b>. Copy it now and send it to {client.name} through a safe channel, not in a group chat.</p>
        </div>

        <div className="mt-4 flex items-stretch gap-2">
          <code className="min-w-0 flex-1 select-all break-all rounded-lg border border-slate-200 bg-slate-900 px-3 py-2.5 font-mono text-sm text-emerald-300">
            {result.key}
          </code>
          <button
            type="button" onClick={copy}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-white shadow-sm transition ${copied ? 'bg-emerald-600' : 'bg-indigo-600 hover:bg-indigo-500'}`}
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Send it as the header <code className="rounded bg-slate-100 px-1 font-mono">Authorization: Bearer &lt;key&gt;</code>.
          {result.record.env === 'TEST' && ' This is a test key: it can read, but not create, update or delete.'}
        </p>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
            I have copied the key
          </label>
          <button
            type="button" disabled={!confirmed} onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Done
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Generate API Key" onClose={() => !busy && onClose()} maxWidth="max-w-md">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className={labelCls}>Key Name <span className="text-rose-500">*</span></label>
          <input
            value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className={inputCls} placeholder="e.g. Production server" autoFocus maxLength={60}
          />
        </div>

        <div>
          <label className={labelCls}>Environment</label>
          <div className="grid grid-cols-2 gap-2">
            {[
              ['LIVE', 'Live', 'Can do everything the client is allowed'],
              ['TEST', 'Test', 'Read only, for building the integration'],
            ].map(([value, label, hint]) => (
              <label
                key={value}
                className={`cursor-pointer rounded-lg border px-3 py-2.5 transition ${
                  form.env === value ? 'border-indigo-400 bg-indigo-50 ring-2 ring-indigo-100' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input type="radio" name="env" value={value} checked={form.env === value} onChange={() => setForm((f) => ({ ...f, env: value }))} className="sr-only" />
                <p className="text-sm font-semibold text-slate-900">{label}</p>
                <p className="text-xs text-slate-500">{hint}</p>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className={labelCls}>Expires</label>
          <select value={form.expiresInDays} onChange={(e) => setForm((f) => ({ ...f, expiresInDays: e.target.value }))} className={inputCls}>
            {expiryChoices.map((d) => <option key={d} value={String(d)}>{EXPIRY_LABEL[d] || `${d} days`}</option>)}
            <option value="never">Never</option>
          </select>
        </div>

        <p className="flex gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 ring-1 ring-inset ring-slate-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-slate-400" />
          The key is shown once, on the next screen. We only keep a fingerprint of it, so nobody can look it up later, admins included.
        </p>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50">
            {busy ? 'Generating…' : 'Generate'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default GenerateKeyModal;
