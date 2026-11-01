import type { NextConfig } from "next";

// Cache Components is off on purpose: public pages render per request so hidden content
// disappears immediately and missing or non-public pages return a real 404 status.
const nextConfig: NextConfig = {};

export default nextConfig;
