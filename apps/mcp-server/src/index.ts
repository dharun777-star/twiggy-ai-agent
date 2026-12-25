import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createMcpApp } from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const PORT = Number(process.env.PORT ?? process.env.MCP_PORT ?? 4001);
const app = createMcpApp();

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Twiggy Genie MCP Server listening on http://localhost:${PORT}/mcp`);
});
