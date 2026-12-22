import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkChunks } from './tests/helpers/checkChunks.mjs';

// Both apps consume the pure policy modules under contracts/.
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  compiler: {
    // Check the compiler output before deployment adapters package static assets. Client JS is scanned across all of
    // static/: with immutable assets (enabled by the Vercel adapter) Turbopack writes it to static/immutable/, not
    // static/chunks/.
    async runAfterProductionCompile({ distDir }) {
      for (const [side, dir] of [['static', 'static'], ['server', path.join('server', 'chunks')]]) {
        const count = checkChunks(path.join(distDir, dir));
        console.log(`Bundle check passed for ${count} ${side} chunks`);
      }
    },
  },
  async headers() {
    return [{ source: '/auth/action', headers: [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Cache-Control', value: 'private, no-store' },
    ] }];
  },
  async redirects() {
    return ["/chat", "/history", "/text", "/voice", "/multimodal"].map(source => ({
      source, destination: "/talk", permanent: false,
    }));
  },
  pageExtensions: process.env.NODE_ENV === 'development'
    ? ['dev.tsx', 'tsx', 'ts', 'jsx', 'js']
    : ['tsx', 'ts', 'jsx', 'js'],
  // next/image is not used anywhere in the app. No remote hosts are allowed, so the /_next/image optimizer can never be
  // used as an open proxy for arbitrary HTTPS hosts (the previous `hostname: '**'` allowed exactly that). Add specific
  // hosts here if remote images are ever introduced.
  images: {
    formats: ['image/webp'],
    remotePatterns: [],
  },

  experimental: {
    optimizePackageImports: [
      '@radix-ui/react-icons',
      'lucide-react',
    ],
  },

  // Turbopack is the Next.js 16 default production bundler. The former custom webpack splitChunks block (vendor / React
  // chunk grouping) was a performance tweak only; Turbopack performs its own chunking.
  turbopack: {
    root: projectRoot,
    resolveAlias: process.env.NODE_ENV === 'production' ? {
      '@/lib/demoSession': './lib/productionOnly.ts',
      '@/components/auth/DemoButton': './lib/productionOnly.ts',
    } : {},
  },
  outputFileTracingRoot: projectRoot,
};

export default nextConfig;
