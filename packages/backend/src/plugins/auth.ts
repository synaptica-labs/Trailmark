import fp from "fastify-plugin";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { AppConfig } from "../config.js";

async function authPlugin(
  app: FastifyInstance,
  opts: { apiToken: string },
) {
  app.addHook(
    "onRequest",
    async (request: FastifyRequest, reply: FastifyReply) => {
      if (request.method === "OPTIONS") return;
      if (request.url.startsWith("/health")) return;

      const token = request.headers["x-jobintel-token"];
      if (token !== opts.apiToken) {
        // Returning the reply is what Fastify documents for async hooks; it
        // stops the lifecycle rather than relying on the internal sent check.
        return reply.status(401).send({ error: "Unauthorized" });
      }
    },
  );
}

export async function registerCors(app: FastifyInstance, _config: AppConfig) {
  return app.register(import("@fastify/cors"), {
    origin: [
      "https://www.linkedin.com",
      "https://linkedin.com",
      "https://www.upwork.com",
      "https://upwork.com",
      "http://127.0.0.1:3000",
      "http://localhost:3000",
    ],
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "x-jobintel-token"],
  });
}

export default fp(authPlugin);
