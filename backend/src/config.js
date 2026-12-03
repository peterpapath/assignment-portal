import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');

export function getConfig() {
  return {
    port: Number(process.env.PORT || 4000),
    jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
    teacherInviteCode: process.env.TEACHER_INVITE_CODE || 'TEACH-2026',
    dbPath: process.env.DB_PATH
      ? path.resolve(process.env.DB_PATH)
      : path.join(backendRoot, 'database.sqlite'),
    uploadDir: process.env.UPLOAD_DIR
      ? path.resolve(process.env.UPLOAD_DIR)
      : path.join(backendRoot, 'uploads'),
    // Hidden Admin Backend + VPN configuration
    adminHost: process.env.ADMIN_HOST || '127.0.0.1',
    adminPort: Number(process.env.ADMIN_PORT || 4099),
    adminJwtSecret: process.env.ADMIN_JWT_SECRET || 'admin-hidden-secret-change-me',
    adminVpnKey: process.env.ADMIN_VPN_KEY || 'vpn-tunnel-secret-2026',
    adminAllowedIps: (process.env.ADMIN_ALLOWED_IPS || '127.0.0.1,::1,10.8.0.0/24')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    adminEmail: (process.env.ADMIN_EMAIL || 'admin@portal.internal').toLowerCase(),
    adminPassword: process.env.ADMIN_PASSWORD || 'AdminPass123!',
    adminName: process.env.ADMIN_NAME || 'System Administrator',
  };
}
