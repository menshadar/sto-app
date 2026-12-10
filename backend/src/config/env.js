import 'dotenv/config';

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export const env = {
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/sto',
  jwtSecret: process.env.JWT_SECRET,
  sessionMinutes: Number(process.env.SESSION_MINUTES || 15),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  timezone: process.env.TIMEZONE || 'Europe/Kyiv',
  workStart: toMinutes(process.env.WORK_START || '09:00'),
  workEnd: toMinutes(process.env.WORK_END || '18:00'),
  slotStep: Number(process.env.SLOT_STEP_MIN || 30),
  workDays: (process.env.WORK_DAYS || '1,2,3,4,5,6').split(',').map(Number),
  bookingHorizonDays: Number(process.env.BOOKING_HORIZON_DAYS || 60),
  // Gmail API (OAuth2)
  gmail: {
    clientId: process.env.GMAIL_CLIENT_ID || '',
    clientSecret: process.env.GMAIL_CLIENT_SECRET || '',
    refreshToken: process.env.GMAIL_REFRESH_TOKEN || '',
    sender: process.env.GMAIL_SENDER || '',
  },
};

if (!env.jwtSecret) {
  throw new Error('Не задано JWT_SECRET. Скопіюйте .env.example у .env та вкажіть секрет.');
}
