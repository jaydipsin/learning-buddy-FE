// Production serves the API on the same HTTPS origin via a reverse proxy.
// Local development uses the registered Google OAuth callback port (also published by Docker).
export const BASE_BACKEND_URL = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  ? 'http://localhost:4000'
  : window.location.origin;
