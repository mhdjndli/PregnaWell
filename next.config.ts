import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  async redirects() {
    return [
      // Canonical host: www serves a full duplicate of the site otherwise.
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.pregnawell.com" }],
        destination: "https://pregnawell.com/:path*",
        permanent: true,
      },
      // Legacy unprefixed paths → English locale
      { source: "/story", destination: "/en/story", permanent: true },
      // Old-site paths Google still shows (www.pregnawell.com/our-story ranked
      // #1 for brand queries and 404ed after the host redirect).
      { source: "/our-story", destination: "/en/story", permanent: true },
      { source: "/:locale(en|ar)/our-story", destination: "/:locale/story", permanent: true },
      // Old-site service pages that still get visits. Programs now live in a
      // section of the homepage rather than on their own pages.
      { source: "/services/crash-courses", destination: "/en#programs", permanent: true },
      { source: "/services/green-placenta", destination: "/en#programs", permanent: true },
      { source: "/testimonials", destination: "/en/testimonials", permanent: true },
      { source: "/blog", destination: "/en/blog", permanent: true },
      { source: "/blog/:slug", destination: "/en/blog/:slug", permanent: true },
    ];
  },
};

export default nextConfig;
