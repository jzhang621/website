/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [{ source: "/basis-vectors", destination: "/linear-transformations", permanent: true }];
  },
  async rewrites() {
    return [
      { source: "/sliding-window", destination: "/sliding-window.html" },
      { source: "/linear-transformations", destination: "/linear-transformations.html" },
      { source: "/svd", destination: "/svd.html" },
      { source: "/svd-2", destination: "/svd-2.html" },
    ];
  },
};

export default nextConfig;
