export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `Request failed (${status})`);
    this.status = status;
    this.body = body;
  }
}

async function request(method, url, body) {
  const init = { method, credentials: 'same-origin', headers: {} };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError(0, { error: 'Network error. Check your connection and try again.' });
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  me: () => request('GET', '/api/auth/me'),
  login: (email, password) => request('POST', '/api/auth/login', { email, password }),
  logout: () => request('POST', '/api/auth/logout'),
  users: () => request('GET', '/api/users'),
  listDocuments: () => request('GET', '/api/documents'),
  createDocument: (data = {}) => request('POST', '/api/documents', data),
  importDocument: (file) => {
    const form = new FormData();
    form.append('file', file);
    return request('POST', '/api/documents/import', form);
  },
  getDocument: (id) => request('GET', `/api/documents/${id}`),
  updateDocument: (id, data) => request('PATCH', `/api/documents/${id}`, data),
  deleteDocument: (id) => request('DELETE', `/api/documents/${id}`),
  share: (id, email, role) => request('POST', `/api/documents/${id}/shares`, { email, role }),
  unshare: (id, userId) => request('DELETE', `/api/documents/${id}/shares/${userId}`),
};
