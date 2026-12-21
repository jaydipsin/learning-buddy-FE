// Production serves the API on the same HTTPS origin via a reverse proxy.
// Local development uses the backend's published port (including Docker).
export const BASE_BACKEND_URL = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  ? 'http://' + window.location.hostname + ':5000'
  : window.location.origin;
