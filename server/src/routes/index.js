import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './auth.routes.js';
import ticketRoutes from './ticket.routes.js';
import userRoutes from './user.routes.js';
import analyticsRoutes from './analytics.routes.js';

const router = Router();

router.get('/health', (_req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({
    success: dbUp,
    data: {
      status: dbUp ? 'ok' : 'degraded',
      database: dbUp ? 'connected' : 'disconnected',
      uptime: process.uptime(),
    },
  });
});

router.use('/auth', authRoutes);
router.use('/tickets', ticketRoutes);
router.use('/users', userRoutes);
router.use('/analytics', analyticsRoutes);

export default router;
