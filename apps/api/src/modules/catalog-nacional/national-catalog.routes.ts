import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb } from "../../db/client.js";
import { searchNationalServices, searchNbs } from "./national-catalog.service.js";

const catalogQuerySchema = z.object({
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export async function nationalCatalogRoutes(app: FastifyInstance): Promise<void> {
  const auth = { preHandler: [app.authenticate] };

  app.get("/v1/catalog/national-services", auth, async (request) => {
    const query = catalogQuerySchema.parse(request.query);
    const items = await searchNationalServices(getDb(), query.q, query.limit);
    return { items };
  });

  app.get("/v1/catalog/nbs", auth, async (request) => {
    const query = catalogQuerySchema.parse(request.query);
    const items = await searchNbs(getDb(), query.q, query.limit);
    return { items };
  });
}
