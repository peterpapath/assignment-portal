import crypto from 'node:crypto';

function normalizeIp(ip = '') {
  if (ip.startsWith('::ffff:')) {
    return ip.slice(7);
  }
  return ip;
}

function ipToInt(ip) {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    num = (num << 8) + n;
  }
  return num >>> 0;
}

function isIpAllowed(clientIp, allowedEntries) {
  const ip = normalizeIp(clientIp);
  for (const entry of allowedEntries) {
    if (entry.includes('/')) {
      const [subnet, prefixStr] = entry.split('/');
      const prefix = Number(prefixStr);
      const ipInt = ipToInt(ip);
      const subnetInt = ipToInt(subnet);
      if (ipInt !== null && subnetInt !== null && prefix >= 0 && prefix <= 32) {
        const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
        if ((ipInt & mask) === (subnetInt & mask)) {
          return true;
        }
      }
    } else if (ip === entry) {
      return true;
    }
  }
  return false;
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Enforces that requests arrive over an allowed VPN/loopback IP AND
 * present the configured X-VPN-Tunnel-Key header.
 */
export function createVpnMiddleware({ allowedIps, vpnKey }) {
  return function requireVpnAccess(req, res, next) {
    const clientIp = req.ip || req.socket?.remoteAddress || '';
    const providedKey = req.headers['x-vpn-tunnel-key'];

    if (!isIpAllowed(clientIp, allowedIps)) {
      return res.status(403).json({
        error: 'Access denied: source IP is not on an authorized VPN interface.',
      });
    }

    if (!safeEqual(providedKey, vpnKey)) {
      return res.status(403).json({
        error: 'Access denied: valid X-VPN-Tunnel-Key is required.',
      });
    }

    return next();
  };
}
