const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const { Server } = require('socket.io');
const db = require('./config/db');
const { verifySmtp } = require('./services/emailService');

// Load env first
dotenv.config();

const authRoutes = require('./routes/authRoutes');
const meetingRoutes = require('./routes/meetingRoutes');
const momRoutes = require('./routes/momRoutes');
const templateRoutes = require('./routes/templateRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const adminRoutes = require('./routes/adminRoutes');
const billingRoutes = require('./routes/billingRoutes');
const exportRoutes = require('./routes/exportRoutes');
const zoomRoutes = require('./routes/zoomRoutes');
const { swaggerSpec } = require('./config/swagger');
const { initSockets } = require('./sockets/meetingSocket');

const app = express();
const PORT = process.env.PORT || 5001;

// ─── CORS configuration for local development ─────────────────────────────────
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:5176',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:5175',
  'http://127.0.0.1:5176'
];

const corsOriginCheck = (origin, callback) => {
  if (!origin) return callback(null, true);
  if (
    allowedOrigins.includes(origin) ||
    /^https?:\/\/localhost(:\d+)?$/.test(origin) ||
    /^https?:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)
  ) {
    return callback(null, true);
  }
  return callback(new Error('Not allowed by CORS'));
};

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({ origin: corsOriginCheck, credentials: true }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ─── HTTP Server + Socket.IO ──────────────────────────────────────────────────
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: corsOriginCheck,
    methods: ['GET', 'POST'],
    credentials: true
  },
  maxHttpBufferSize: 1e7, // 10 MB for audio chunks
});

// Make io accessible to routes
app.set('io', io);

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/meetings', meetingRoutes);
app.use('/api/meeting', meetingRoutes);
app.use('/api/mom', momRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/export', exportRoutes);
app.use('/api/zoom', zoomRoutes);

const { protect } = require('./middleware/authMiddleware');
const exportController = require('./controllers/exportController');

// Legacy route (keep for backward compatibility)
app.post('/api/send-mom-email', protect, exportController.sendMomEmail);

// New canonical route: POST /api/mom/:meetingId/send-email
app.post('/api/mom/:meetingId/send-email', protect, exportController.sendMomEmailByMeetingId);

// Swagger
app.get('/api/docs/swagger.json', (req, res) => res.json(swaggerSpec));
app.get('/api/docs', (req, res) => {
  res.send(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>MCC VEMS & MoM API Docs</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.11.0/swagger-ui.css"/>
    <style>body{margin:0;background:#fafafa;}.swagger-ui .topbar{background:#1e3a8a!important;}</style></head>
    <body><div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5.11.0/swagger-ui-bundle.js"></script>
    <script>window.onload=()=>{window.ui=SwaggerUIBundle({url:'/api/docs/swagger.json',dom_id:'#swagger-ui',deepLinking:true,presets:[SwaggerUIBundle.presets.apis]});}</script>
    </body></html>`);
});

app.get('/', (req, res) => res.json({ message: 'MCC VEMS & MoM API', status: 'online' }));
app.use((req, res) => res.status(404).json({ message: 'Endpoint not found.' }));
app.use((err, req, res, next) => {
  console.error('Server Error:', err.stack);
  res.status(500).json({ message: 'Internal server error', error: err.message });
});

// ─── Socket.IO Meeting Rooms ──────────────────────────────────────────────────
initSockets(io);

// ─── Start Server ─────────────────────────────────────────────────────────────
const startServer = async () => {
  await db.initDb();
  server.listen(PORT, async () => {
    console.log(`✅ Server running on port ${PORT}`);
    console.log(`🔌 Socket.IO ready for real-time connections`);
    // Verify SMTP connection at startup
    await verifySmtp();
  });
};

startServer();
