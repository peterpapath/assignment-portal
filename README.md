# Student & Teacher Assignment Portal

A full-stack assignment submission, grading, and community forum platform with separate Student and Teacher workspaces, a main workspace selector page, a shared public backend, and a **VPN-protected Hidden Admin Backend**.

## Workspaces & Ports

| Service | Folder | URL | Description |
| :--- | :--- | :--- | :--- |
| **Portal Home** | `portal-home/` | `http://localhost:3000` | Main landing page to choose Student or Teacher and redirect to the right port |
| **Student Workspace** | `student-frontend/` | `http://localhost:5173` | Student auth, view assignments, upload/resubmit files, view grades/feedback, Community Forum |
| **Teacher Workspace** | `teacher-frontend/` | `http://localhost:5174` | Teacher auth (invite code `TEACH-2026`), create/delete assignments, download & grade uploads, Community Forum |
| **Public Backend** | `backend/` | `http://localhost:4000` | REST API (Auth, Assignments, Submissions, Forums) with SQLite (`node:sqlite`) |
| **Hidden Admin Backend** | `backend/src/adminServer.js` | `http://127.0.0.1:4099` | Separate internal server requiring allowed VPN/loopback IP (`ADMIN_ALLOWED_IPS`) + `X-VPN-Tunnel-Key` |
| **Admin Console** | `admin-frontend/` | `http://127.0.0.1:5175` | Internal Admin UI to edit/suspend/delete accounts, delete forum posts, and manage assignments |

## Setup & Run

```bash
# Install dependencies for root and all workspaces
npm install
npm run install:all

# Start Portal Home (:3000) + Public Backend (:4000) + Student (:5173) + Teacher (:5174)
npm run dev

# Start Hidden Admin Backend (:4099) + Admin Console (:5175)
npm run dev:admin
```

Open **`http://localhost:3000`** in your browser to choose between the Student and Teacher workspaces.

## Configuration

Copy `backend/.env.example` to `backend/.env` to customize ports, secrets, and VPN settings. See [backend/wireguard-vpn.conf.example](backend/wireguard-vpn.conf.example) for WireGuard VPN setup.

Default Admin Credentials (override in `backend/.env`):
- **Email**: `admin@portal.internal`
- **Password**: `AdminPass123!`
- **VPN Tunnel Key**: `vpn-tunnel-secret-2026`

## Tests & Builds

```bash
# Run backend API integration tests
npm run test:backend

# Build all 3 React frontends (student, teacher, admin)
npm run build:frontends
```
