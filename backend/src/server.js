const http = require('http');
const env = require('./config/env');
const logger = require('./utils/logger');
const { captureException } = require('./config/sentry');
const { connectDB, disconnectDB } = require('./config/db');
const realtime = require('./realtime');
const taskReminders = require('./services/taskReminderService');
const app = require('./app');

async function start() {
  await connectDB();

  const server = http.createServer(app);
  realtime.init(server);
  taskReminders.start();
  server.listen(env.PORT, () => logger.info(`Tracleads API listening on port ${env.PORT} (${env.NODE_ENV})`));

  async function shutdown(signal) {
    logger.info(`${signal} received, shutting down`);
    setTimeout(() => process.exit(1), 10000).unref();
    await realtime.close();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', { reason: reason instanceof Error ? reason.stack : String(reason) });
  captureException(reason instanceof Error ? reason : new Error(String(reason)));
});

start().catch((err) => {
  logger.error('Failed to start server', { error: err.stack || err.message });
  process.exit(1);
});
