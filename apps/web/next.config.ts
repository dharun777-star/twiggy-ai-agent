import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    const isVercel = Boolean(process.env.VERCEL);
    const apiTarget =
      process.env.INTERNAL_API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      (isVercel ? '' : 'http://127.0.0.1:4000');
    const mcpTarget =
      process.env.INTERNAL_MCP_URL ||
      (isVercel ? '' : 'http://127.0.0.1:4001');

    const rules: Array<{ source: string; destination: string }> = [];
    if (apiTarget) {
      const cleanApi = apiTarget.replace(/\/$/, '');
      rules.push(
        { source: '/api/:path*', destination: `${cleanApi}/api/:path*` },
        { source: '/health', destination: `${cleanApi}/health` },
      );
    }
    if (mcpTarget) {
      const cleanMcp = mcpTarget.replace(/\/$/, '');
      rules.push({ source: '/mcp', destination: `${cleanMcp}/mcp` });
    }
    return rules;
  },
};

export default nextConfig;
