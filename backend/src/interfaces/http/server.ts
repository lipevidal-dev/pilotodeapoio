import Fastify from "fastify";
import cors from "@fastify/cors";
import compress from "@fastify/compress";
import { registerRoutes } from "./routes/index.js";
import { registerRealtimeGateway } from "../websocket/realtime.gateway.js";

export async function createHttpServer() {
  const app = Fastify({
    logger: process.env.NODE_ENV !== "test",
  });

  const origins = process.env.CORS_ORIGINS?.split(",").map((s) => s.trim()) ?? [
    "http://localhost:4200",
    "http://localhost:4201",
  ];

  await app.register(cors, {
    origin: origins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });

  // Gzip/Brotli no backend — o nginx do VPS faz proxy direto para :3333 sem gzip_proxied.
  await app.register(compress, {
    global: true,
    threshold: 1024,
    encodings: ["br", "gzip"],
  });

  await registerRoutes(app);
  await registerRealtimeGateway(app);

  return app;
}
