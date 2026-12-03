import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // standalone 输出：build 脚本会拷贝 .next/static + public 进 standalone 目录，
  // start 脚本以 .next/standalone/server.js 启动
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
