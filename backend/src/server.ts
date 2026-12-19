import 'dotenv/config';
import http from 'http';
import { env } from './config/env';
import { logger } from './lib/logger';
import { startOrderExpiryJob } from './services/orders';
import app from './app';

const server = http.createServer(app);

startOrderExpiryJob();

server.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, `Listening on http://localhost:${env.PORT}`);
});
