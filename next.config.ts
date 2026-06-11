import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow base64 data URIs in next/image
  images: {
    dangerouslyAllowSVG: false,
    unoptimized: false,
  },
  // Prevent Turbopack from bundling native/CJS-only packages
  serverExternalPackages: ['pdf-parse', 'mammoth'],
  // Increase body size limit for large PPTX base64 payloads in API responses
  experimental: {
    serverActions: {
      bodySizeLimit: "50mb",
    },
    proxyClientMaxBodySize: "50mb",
  },
};

export default nextConfig;

