/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      { source: "/sliding-window", destination: "/sliding-window.html" },
      { source: "/basis-vectors", destination: "/basis-vectors.html" },
      { source: "/linear-transformations", destination: "/linear-transformations.html" },
      { source: "/svd", destination: "/svd.html" },
      { source: "/svd-2", destination: "/svd-2.html" },
    ];
  },
};

export default nextConfig;
