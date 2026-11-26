import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './auth.routes.js';
import ticketRoutes from './ticket.routes.js';
import userRoutes from './user.routes.js';
import analyticsRoutes from './analytics.routes.js';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    success: true,
    data: {
      name: 'SupportIQ API',
      version: '1.0.0',
      status: 'running',
      health: '/api/health',
      documentation: 'https://github.com/rishabh24082002/AI-Ticket-Master#api-reference',
      endpoints: {
        auth: '/api/auth (register, login, refresh, logout, me, change-password)',
        tickets: '/api/tickets (list, create, stats, :id, assign, rating, messages, ai)',
        users: '/api/users (admin)',
        analytics: '/api/analytics/overview (admin)',
      },
    },
  });
});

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
