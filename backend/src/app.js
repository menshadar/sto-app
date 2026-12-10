import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter, specializationRouter, userRouter } from './modules/users/user.routes.js';
import { bookingRouter, serviceRouter } from './modules/booking/booking.routes.js';
import { orderRouter } from './modules/orders/order.routes.js';
import { warehouseRouter } from './modules/warehouse/warehouse.routes.js';

export const app = express();

app.use(helmet());
app.use(cors({ origin: env.frontendUrl, exposedHeaders: ['X-New-Token'] }));
app.use(express.json({ limit: '100kb' }));

// Захист від перебору паролів: обмеження кількості запитів до /auth з однієї IP-адреси
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: true, legacyHeaders: false }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRouter);
app.use('/api/users', userRouter);
app.use('/api/specializations', specializationRouter);
app.use('/api/services', serviceRouter);
app.use('/api/bookings', bookingRouter);
app.use('/api/orders', orderRouter);
app.use('/api/warehouse', warehouseRouter);

app.use(notFoundHandler);
app.use(errorHandler);
