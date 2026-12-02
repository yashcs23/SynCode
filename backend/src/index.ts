import { isDatabaseConfigured } from "@syncode/database";
import { createHttpServer } from "./app.js";
import { environment } from "./env.js";
import { logger } from "./logger.js";

const host = "0.0.0.0";

const server = createHttpServer();

server.listen(environment.PORT, host, () => {
  logger.info(
    {
      host,
      port: environment.PORT,
      database: isDatabaseConfigured ? "prisma" : "in-memory",
    },
    "API server listening",
  );
});

server.on("error", (error: NodeJS.ErrnoException) => {
  logger.error({ code: error.code }, "API server failed to start");
  process.exitCode = 1;
});
