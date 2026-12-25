import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createApiApp } from './app.js';
import { startOrderSimulator } from './simulator/order-simulator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const PORT = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);
const app = createApiApp();
const stopSimulator = startOrderSimulator();

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Twiggy Commerce API listening on http://localhost:${PORT}`);
});

const shutdown = () => {
  stopSimulator();
  server.close(() => process.exit(0));
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
