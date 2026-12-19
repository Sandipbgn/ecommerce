import type { NextConfig } from "next";

const remotePatterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [
  {
    protocol: "http",
    hostname: "localhost",
    port: "3030",
    pathname: "/storage/uploads/**",
  },
];

const apiUrl = process.env.NEXT_PUBLIC_API_URL;
if (apiUrl) {
  try {
    const parsed = new URL(apiUrl);
    const protocol = parsed.protocol.replace(":", "");
    if (protocol === "http" || protocol === "https") {
      remotePatterns.push({
        protocol,
        hostname: parsed.hostname,
        ...(parsed.port ? { port: parsed.port } : {}),
        pathname: "/storage/uploads/**",
      });
    }
  } catch {
    // Ignore invalid NEXT_PUBLIC_API_URL during config evaluation
  }
}

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    remotePatterns,
  },
};

export default nextConfig;
