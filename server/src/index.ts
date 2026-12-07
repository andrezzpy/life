import { loadConfig } from './config.js';
import { openDb, closeDb } from './db.js';
import { initEncryptionKey } from './crypto.js';
import { createApp } from './app.js';
import { startScheduler, stopScheduler } from './scheduler.js';

const config = loadConfig();
const db = openDb({ dbPath: config.dbPath });
initEncryptionKey(config.dbPath, config.encryptionKey);

const app = createApp(db, config);
const server = app.listen(config.port, config.host, () => {
  console.log(`[life] dashboard: http://${config.host}:${config.port}`);
  console.log(`[life] timezone: ${config.timezone} · summary ${String(config.summaryHour).padStart(2, '0')}:${String(config.summaryMinute).padStart(2, '0')}`);
});

const stop = startScheduler(db, config);

function shutdown(signal: string): void {
  console.log(`[life] ${signal}: shutting down`);
  stop();
  stopScheduler();
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
