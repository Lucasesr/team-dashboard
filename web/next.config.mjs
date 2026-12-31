/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  basePath: '/demos/team-dashboard',
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};
export default nextConfig;
