/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The glossary route reads its page files from disk, so the serverless bundle must include them.
  outputFileTracingIncludes: {
    "/glossary-547397ce": ["./public/glossary-547397ce/raw/**"],
    "/glossary-547397ce/[page]": ["./public/glossary-547397ce/raw/**"],
  },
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
