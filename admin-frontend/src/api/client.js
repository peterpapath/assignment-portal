const TOKEN_KEY = 'admin_portal_token';
const VPN_KEY = 'admin_vpn_tunnel_key';

export function getAdminToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setAdminToken(token) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

export function getVpnKey() {
  return sessionStorage.getItem(VPN_KEY) || '';
}

export function setVpnKey(key) {
  if (key) sessionStorage.setItem(VPN_KEY, key);
  else sessionStorage.removeItem(VPN_KEY);
}

export async function adminRequest(path, options = {}) {
  const token = getAdminToken();
  const vpnKey = options.vpnKey ?? getVpnKey();
  const headers = new Headers(options.headers || {});

  if (vpnKey) headers.set('X-VPN-Tunnel-Key', vpnKey);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error || `Admin request failed (${response.status})`);
  }
  return data;
}
