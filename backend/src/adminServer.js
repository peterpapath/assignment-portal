import { createAdminApp } from './adminApp.js';

const { app, config } = createAdminApp();

app.listen(config.adminPort, config.adminHost, () => {
  console.log(
    `Hidden Admin Backend listening on http://${config.adminHost}:${config.adminPort} (VPN-protected)`,
  );
});
