import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './lib/logger';
import prisma from './lib/prisma';
import { requestId } from './middleware/request-id';
import { errorHandler, notFound } from './middleware/error';
import registerRoutes from './routes/index';
import webhookRoutes from './routes/webhook.routes';
import setupSwagger from './swagger/swagger';

const app = express();

app.use(requestId);
app.use(
  pinoHttp({
    logger,
    genReqId: (req) => req.id,
  }),
);
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);
app.use(
  cors({
    origin: [env.FRONTEND_URL],
    credentials: true,
  }),
);
app.use(cookieParser());

app.use('/api/webhooks/paypal', express.raw({ type: '*/*' }), webhookRoutes);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

app.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ok', db: 'up' });
  } catch {
    res.status(503).json({ status: 'ok', db: 'down' });
  }
});

registerRoutes(app);
setupSwagger(app);

// Error handling middleware
app.use(notFound);
app.use(errorHandler);

export { app };
export default app;
