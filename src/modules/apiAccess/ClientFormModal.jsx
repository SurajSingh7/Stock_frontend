'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Modal, inputCls } from '@/modules/stock/shared/StockSharedUI';
import { createClient, updateClient } from './apiAccessApi';
import { labelCls } from './apiAccessUi';

/*
  New API Client / Edit details. Only the client's identity lives here;
  permissions and restrictions have their own tabs on the client page, so
  creating a client never hands out access by accident: it starts with none.
*/
const ClientFormModal = ({ client, onSaved, onClose }) => {
  const editing = !!client;
  const [form, setForm] = useState({
    name: client?.name || '',
    type: client?.type || 'EXTERNAL',
    contactName: client?.contactName || '',
    contactEmail: client?.contactEmail || '',
    contactPhone: client?.contactPhone || '',
    notes: client?.notes || '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error('Client name is required');
    setBusy(true);
    try {
      const saved = editing ? await updateClient(client._id, form) : await createClient(form);
      toast.success(editing ? 'Client updated' : 'Client created');
      onSaved(saved);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={editing ? 'Edit API Client' : 'New API Client'} onClose={() => !busy && onClose()} maxWidth="max-w-lg">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className={labelCls}>Client Name <span className="text-rose-500">*</span></label>
          <input value={form.name} onChange={set('name')} className={inputCls} placeholder="e.g. ABC Logistics" autoFocus maxLength={100} />
        </div>

        <div>
          <label className={labelCls}>Type <span className="text-rose-500">*</span></label>
          <div className="grid grid-cols-2 gap-2">
            {[
              ['EXTERNAL', 'External', 'Another company'],
              ['INTERNAL', 'Internal', 'One of our own systems'],
            ].map(([value, label, hint]) => (
              <label
                key={value}
                className={`cursor-pointer rounded-lg border px-3 py-2.5 transition ${
                  form.type === value ? 'border-indigo-400 bg-indigo-50 ring-2 ring-indigo-100' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input type="radio" name="type" value={value} checked={form.type === value} onChange={set('type')} className="sr-only" />
                <p className="text-sm font-semibold text-slate-900">{label}</p>
                <p className="text-xs text-slate-500">{hint}</p>
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Contact Person</label>
            <input value={form.contactName} onChange={set('contactName')} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Contact Phone</label>
            <input value={form.contactPhone} onChange={set('contactPhone')} className={inputCls} />
          </div>
        </div>
        <div>
          <label className={labelCls}>Contact Email</label>
          <input type="email" value={form.contactEmail} onChange={set('contactEmail')} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Notes</label>
          <textarea rows={2} value={form.notes} onChange={set('notes')} className={inputCls} placeholder="What they use the API for" />
        </div>

        {!editing && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 ring-1 ring-inset ring-slate-200">
            The client starts with no permissions and no keys. Set those up on the next screen.
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50">
            {busy ? 'Saving…' : editing ? 'Save' : 'Create Client'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default ClientFormModal;
