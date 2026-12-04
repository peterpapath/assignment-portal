# Student & Teacher Assignment Portal

A full-stack assignment submission, grading, and community forum platform with separate Student and Teacher workspaces, a shared public backend, and a **VPN-protected Hidden Admin Backend**.

## Workspaces

- **`portal-home/`** (`http://localhost:3000`): Main landing page where users choose Student or Teacher and are redirected to the corresponding workspace port (`5173` or `5174`).
- **`student-frontend/`** (`http://localhost:5173`): Student registration & login, view assignments, upload/resubmit files, view grades/feedback, and participate in the **Community Forum**.
- **`teacher-frontend/`** (`http://localhost:5174`): Teacher registration (invite code `TEACH-2026`) & login, create/delete assignments, download student uploads, grade submissions, and participate in the **Community Forum**.
- **`backend/`** (`http://localhost:4000`): Public REST API (Auth, Assignments, Submissions, Forums) with SQLite persistence (`node:sqlite`).
- **Hidden Admin Backend (`backend/src/adminServer.js`)** (`http://127.0.0.1:4099`): Separate internal server bound to loopback/VPN interface (`ADMIN_HOST`, default `127.0.0.1`) requiring both an allowed VPN/loopback IP (`ADMIN_ALLOWED_IPS`, e.g. `127.0.0.1,::1,10.8.0.0/24`) and `X-VPN-Tunnel-Key` (`ADMIN_VPN_KEY`, default `vpn-tunnel-secret-2026`). See [wireguard-vpn.conf.example](file:///home/petros/test2/backend/wireguard-vpn.conf.example).
- **`admin-frontend/`** (`http://127.0.0.1:5175`): Internal Admin Console to edit/suspend/delete accounts, moderate/delete forum posts, and manage assignments.

## Setup & Run

```bash
npm install
npm run install:all

# Start Student + Teacher + Public Backend
npm run dev

# Start Hidden Admin Backend + Admin Console (in a separate terminal / over VPN)
npm run dev:admin
```

Default Admin Credentials (override in `backend/.env`):
- **Email**: `admin@portal.internal`
- **Password**: `AdminPass123!`
- **VPN Tunnel Key**: `vpn-tunnel-secret-2026`

## Tests & Builds

```bash
npm run test:backend
npm run build:frontends
```
