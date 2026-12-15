import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin();

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Vercel handles its own tracing; standalone is for the Docker deployment.
  output: process.env.VERCEL ? undefined : 'standalone',
};

export default withNextIntl(nextConfig);
