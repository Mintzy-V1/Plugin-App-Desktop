import axios from 'axios';
import { API_BASE } from './config';
import { clearToken, getToken, setToken } from './authToken';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/** One refresh at a time: concurrent 401s share the same call. */
let refreshing: Promise<string | null> | null = null;

function refreshToken(): Promise<string | null> {
  const current = getToken();
  if (!current) return Promise.resolve(null);
  refreshing ??= axios
    .post(`${API_BASE}/api/v1/users/refresh`, {}, { headers: { Authorization: `Bearer ${current}` } })
    .then(res => (typeof res.data?.jwt === 'string' ? res.data.jwt : null))
    .catch(() => null)
    .finally(() => { refreshing = null; });
  return refreshing;
}

api.interceptors.response.use(
  (res) => {
    const refreshedToken = res.headers['x-refreshed-jwt'];
    if (typeof refreshedToken === 'string' && refreshedToken) {
      setToken(refreshedToken);
    }
    return res;
  },
  async (error) => {
    const req = error.config;
    if (!req || error.response?.status !== 401 || req._retry) return Promise.reject(error);
    req._retry = true;
    const newToken = await refreshToken();
    if (newToken) {
      setToken(newToken);
      req.headers.Authorization = `Bearer ${newToken}`;
      return api(req);
    }
    clearToken();
    window.dispatchEvent(new CustomEvent('auth:expired'));
    return Promise.reject(error);
  }
);

export default api;
