/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    // Static export: `npm run build` writes plain HTML/JS to ./out, which the
    // Express API serves in production (one service, same origin, no CORS).
    output: 'export',
    images: { unoptimized: true },
    // Emit folder/index.html so /equipment and /equipment/<id> don't collide
    trailingSlash: true,
};

module.exports = nextConfig;
