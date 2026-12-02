import express from "express";
import type { ErrorRequestHandler } from "express";
import { existsSync } from "node:fs";
import { createServer, type Server as HttpServer } from "http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDatabaseConfigured } from "@syncode/database";
import { pinoHttp } from "pino-http";
import { isOriginAllowed } from "./cors.js";
import { logger } from "./logger.js";
import { AuthError } from "./auth/errors.js";
import { createAuthRouter } from "./auth/router.js";
import roomRouter from "./rooms/router.js";
import { setupSocketHandlers } from "./rooms/socketHandler.js";
import { WebSocketServer } from "ws";
import { handleYjsConnection } from "./rooms/yjsServer.js";

export const app = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use((request, response, next) => {
  const origin = request.get("origin");
  if (
    origin &&
    isOriginAllowed(origin, {
      host: request.get("host"),
      forwardedHost: request.get("x-forwarded-host"),
    })
  ) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
    response.setHeader("Access-Control-Allow-Credentials", "true");
    response.setHeader(
      "Access-Control-Allow-Methods",
      "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    );
    response.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type,Authorization",
    );
  }
  if (request.method === "OPTIONS") {
    response.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true }));
app.use(
  pinoHttp({
    logger,
    serializers: {
      req: (request) => ({
        id: request.id,
        method: request.method,
        url: request.url,
      }),
    },
  }),
);

app.get("/api/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    database: isDatabaseConfigured ? "prisma" : "in-memory",
  });
});

app.use("/api/auth", createAuthRouter());
app.use("/api", roomRouter);

app.use("/api", (_request, response) => {
  response.status(404).json({ error: "Not found" });
});

const frontendDistCandidates = [
  fileURLToPath(new URL("../../frontend/dist", import.meta.url)),
  path.resolve(process.cwd(), "frontend/dist"),
  path.resolve(process.cwd(), "../frontend/dist"),
];
const frontendDistDir = frontendDistCandidates.find((dir) =>
  existsSync(path.join(dir, "index.html")),
);

if (frontendDistDir) {
  app.use(express.static(frontendDistDir));
  app.get("/{*splat}", (request, response, next) => {
    if (
      request.path.startsWith("/api") ||
      request.path.startsWith("/socket.io") ||
      request.path.startsWith("/yws")
    ) {
      next();
      return;
    }
    response.sendFile(path.join(frontendDistDir, "index.html"));
  });
}

const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  _next,
) => {
  void _next;
  if (error instanceof AuthError) {
    response.status(error.status).json({
      error: { code: error.code, message: error.message },
    });
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  ) {
    response.status(409).json({
      error: {
        code: "ALREADY_EXISTS",
        message: "An account with those details already exists.",
      },
    });
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.too.large"
  ) {
    response.status(413).json({
      error: {
        code: "REQUEST_TOO_LARGE",
        message: "Request body is too large.",
      },
    });
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.parse.failed"
  ) {
    response.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "Request body must be valid JSON.",
      },
    });
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2025"
  ) {
    response.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "The requested account data was not found.",
      },
    });
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2021"
  ) {
    logger.error({ errorCode: "P2021" }, "Database schema tables missing");
    response.status(503).json({
      error: {
        code: "DATABASE_SCHEMA_MISSING",
        message:
          "Database tables are not created yet. Run 'npm run db:deploy' first.",
      },
    });
    return;
  }

  const errorCode =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : undefined;
  const errorMessageText =
    error instanceof Error ? error.message : "";
  const isDbConnectionError =
    (errorCode &&
      [
        "ETIMEDOUT",
        "ECONNREFUSED",
        "ENOTFOUND",
        "EHOSTUNREACH",
        "ECONNRESET",
        "P1001",
        "P1002",
        "P1008",
      ].includes(errorCode)) ||
    /connection terminated due to connection timeout|timeout expired|can't reach database server/i.test(
      errorMessageText,
    );

  if (isDbConnectionError) {
    logger.error(
      { errorCode: errorCode ?? "CONNECTION_TIMEOUT" },
      "Database connection failed",
    );
    response.status(503).json({
      error: {
        code: "DATABASE_UNREACHABLE",
        message: `Cannot reach the PostgreSQL database (${errorCode ?? "CONNECTION_TIMEOUT"}). Check your DATABASE_URL, network/VPN, or firewall (port 5432).`,
      },
    });
    return;
  }

  logger.error(
    {
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorCode:
        typeof error === "object" && error !== null && "code" in error
          ? String(error.code)
          : undefined,
      errorMessage:
        error instanceof Error
          ? error.message
              .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "[REDACTED_URL]")
              .slice(0, 300)
          : undefined,
    },
    "API request failed",
  );
  response.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
};

app.use(errorHandler);

export function createHttpServer(): HttpServer {
  const server = createServer(app);

  // Socket.IO for real-time chat & room presence
  setupSocketHandlers(server);

  // Dedicated WebSocket server for Yjs collaborative editing
  const yjsWss = new WebSocketServer({ noServer: true });

  yjsWss.on("connection", (ws, req) => {
    try {
      const url = new URL(req.url || "", "http://localhost");
      const pathParts = url.pathname.split("/").filter(Boolean);
      const roomId = (pathParts[1] || "general").toLowerCase();
      handleYjsConnection(ws, roomId);
    } catch (err) {
      console.error("Error in Yjs connection upgrade:", err);
      ws.close();
    }
  });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url || "", "http://localhost");
    if (url.pathname.startsWith("/yws")) {
      yjsWss.handleUpgrade(request, socket, head, (ws) => {
        yjsWss.emit("connection", ws, request);
      });
    }
  });

  return server;
}
