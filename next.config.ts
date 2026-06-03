import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Long-running Node server (Railway) so detached extraction jobs survive the
  // response. "standalone" produces a self-contained server.js for deploy.
  output: "standalone",
  serverExternalPackages: ["@prisma/client", "bcryptjs", "pdf-lib"],
  experimental: {
    // file uploads can exceed the default 1mb action body limit
    serverActions: { bodySizeLimit: "25mb" },
  },
};

export default nextConfig;
