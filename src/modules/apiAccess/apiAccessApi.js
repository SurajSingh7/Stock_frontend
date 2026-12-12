import { api } from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants/api';

const EP = API_ENDPOINTS.admin.apiClients;

// Administration → API Access. Every call is admin-only on the backend.
export const fetchCatalog = () => api.get(EP.catalog).then((r) => r.data);

export const fetchClients = async (query) => {
  const r = await api.get(EP.list, { query });
  return { rows: r.data || [], total: r.pagination?.total ?? 0, counts: r.meta?.counts || {} };
};

export const fetchClient = (id) => api.get(EP.byId(id)).then((r) => r.data);
export const createClient = (body) => api.post(EP.list, body).then((r) => r.data);
export const updateClient = (id, body) => api.put(EP.byId(id), body).then((r) => r.data);
export const setClientStatus = (id, status, reason) => api.patch(EP.status(id), { status, reason }).then((r) => r.data);

// Resolves to { key, record }: `key` is the only time the full key exists.
export const generateKey = (id, body) => api.post(EP.keys(id), body).then((r) => r.data);
export const renameKey = (id, keyId, name) => api.patch(EP.key(id, keyId), { name }).then((r) => r.data);
export const revokeKey =(id, keyId, reason) => api.patch(EP.revokeKey(id, keyId), { reason }).then((r) => r.data);

// Webhook: Stock → the client. Saved through updateClient(id, { webhook: { url, key?, enabled } }).
export const sendWebhookTest = (id) => api.post(EP.webhookTest(id), {}).then((r) => r.data);
export const fetchWebhookDeliveries = async (id, query) => {
  const r = await api.get(EP.webhookDeliveries(id), { query });
  return { rows: r.data || [], total: r.pagination?.total ?? 0 };
};
export const retryWebhookDelivery = (id, deliveryId) => api.post(EP.webhookRetry(id, deliveryId), {}).then((r) => r.data);

export const fetchUsage =(id) => api.get(EP.usage(id)).then((r) => r.data);

export const fetchLogs = async (query) => {
  const r = await api.get(EP.logs, { query });
  return { rows: r.data || [], total: r.pagination?.total ?? 0 };
};
