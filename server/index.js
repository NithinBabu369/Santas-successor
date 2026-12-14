import cors from 'cors';
import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { attachSiegeRealtime } from './siegeRealtime.js';

const app = express();
const httpServer = createServer(app);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameRoot = path.resolve(__dirname, '..');
const wsUrl = (process.env.WS_URL || '').trim();
const wsHttpUrl = wsUrl.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
let configuredWsOrigin = '';
try {
  configuredWsOrigin = wsHttpUrl ? new URL(wsHttpUrl).origin : '';
} catch {
  throw new Error('WS_URL must be a valid ws://, wss://, http://, or https:// URL.');
}
const externalUrl = (process.env.RENDER_EXTERNAL_URL || '').trim();
const defaultClientUrls = process.env.NODE_ENV === 'production'
  ? (externalUrl ? [externalUrl] : [])
  : [
      'http://localhost:8000',
      'http://127.0.0.1:8000',
      'http://localhost:3001',
      'http://127.0.0.1:3001'
    ];
const clientUrls = [...new Set([...defaultClientUrls, configuredWsOrigin, ...(process.env.CLIENT_URL || '').split(',')]
  .map((url) => url.trim())
  .filter(Boolean))];

function isAllowedOrigin(origin, req) {
  if (!origin || clientUrls.includes(origin)) return true;
  if (req) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
      if (requestHost && originHost === requestHost) return true;
    } catch {}
  }
  if (process.env.NODE_ENV === 'production') return false;
  try {
    const url = new URL(origin);
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const privateAddress = host === 'localhost' || host === '127.0.0.1' || host === '::1' ||
      host.endsWith('.local') || /^10\./.test(host) || /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host);
    return privateAddress && ['3001', '8000'].includes(url.port);
  } catch {
    return false;
  }
}

app.use(cors((req, callback) => callback(null, { origin: isAllowedOrigin(req.headers.origin, req) })));
app.get('/siege/config.js', (req, res) => {
  res.type('application/javascript').send(`window.SANTA_SUCCESSOR_CONFIG=${JSON.stringify({ wsUrl })};`);
});
app.use('/siege', express.static(gameRoot));

const io = new Server(httpServer, {
  // Hosted servers can pause the event loop; don't declare a healthy socket
  // dead because a couple of heartbeats were late.
  pingInterval: 25000,
  pingTimeout: 60000,
  allowRequest: (req, callback) => callback(null, isAllowedOrigin(req.headers.origin, req)),
  cors: {
    origin: true,
    methods: ['GET', 'POST']
  }
});
const siegeRealtime = attachSiegeRealtime(io);

app.get('/', (req, res) => res.redirect('/siege/'));
app.get('/health', (req, res) => {
  res.json({ status: 'online', game: "Santa's Successor", siegeRooms: siegeRealtime.roomCount });
});

const port = Number(process.env.PORT || 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}
httpServer.listen(port, '0.0.0.0', () => {
  console.log(`Santa's Successor server running on port ${port}`);
});
