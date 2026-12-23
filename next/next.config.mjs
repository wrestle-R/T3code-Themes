/** @type {import('next').NextConfig} */
const config = {
  agentRules: false,
  poweredByHeader: false,
  outputFileTracingIncludes: { '/*': ['./app/preview-frame.css', './app/model-picker.css', './community/**/*', './public/downloads/*.json', './public/previews/*'] },
  devIndicators: false,
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'" },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(), payment=(), usb=()' },
      ],
    }];
  },
  async redirects() {
    return [
      { source: '/margin-notes', destination: '/', permanent: false },
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/koi-pond.html', destination: '/koi-pond', permanent: true },
      { source: '/dark-texture.html', destination: '/dark-texture', permanent: true },
      { source: '/downloads/dark-texture.zip', destination: '/downloads/dark-texture.json', permanent: true },
    ];
  },
};

export default config;
