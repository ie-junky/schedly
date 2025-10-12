/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Cloudflare Pages configuration
  output: 'export', // Static export for Cloudflare Pages

  // Image optimization not supported on Cloudflare Pages
  images: {
    unoptimized: true,
  },

  // Environment variables that will be inlined at build time
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  },

  // Disable API routes (we're using Workers)
  // All API calls go to the Workers API

  // Build-time configuration
  typescript: {
    // Don't fail production builds on type errors
    // (we'll catch these in CI)
    ignoreBuildErrors: false,
  },

  eslint: {
    // Run ESLint on these directories during `next build`
    dirs: ['app', 'components', 'lib', 'hooks'],
  },
};

export default nextConfig;
