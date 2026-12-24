import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    const apiTarget = process.env.INTERNAL_API_URL ?? 'http://127.0.0.1:4000';
    const mcpTarget = process.env.INTERNAL_MCP_URL ?? 'http://127.0.0.1:4001';
    return [
      {
        source: '/api/:path*',
        destination: `${apiTarget}/api/:path*`,
      },
      {
        source: '/health',
        destination: `${apiTarget}/health`,
      },
      {
        source: '/mcp',
        destination: `${mcpTarget}/mcp`,
      },
    ];
  },
};

export default nextConfig;
