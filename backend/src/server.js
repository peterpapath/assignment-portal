import { createApp } from './app.js';

const { app, config } = createApp();

app.listen(config.port, () => {
  console.log(`Assignment Portal backend running on http://localhost:${config.port}`);
});
