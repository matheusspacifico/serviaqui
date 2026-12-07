import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A Vercel tem o próprio empacotamento; o standalone é da imagem Docker.
  output: process.env.VERCEL ? undefined : "standalone",
  // Os argumentos das server actions incluem a localização do cliente (busca):
  // não podem ir para o log, nem em desenvolvimento.
  logging: { serverFunctions: false },
};

export default nextConfig;
