import express from "express";
import { randomUUID } from "node:crypto";
import { createMcpServer, SERVER_NAME, SERVER_VERSION } from "./server.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import type { AppConfig } from "./config.js";

// Store transports by session ID
const transports: Record<string, StreamableHTTPServerTransport> = {};

export async function startHttpServer(config: AppConfig): Promise<void> {
  const app = express();
  app.use(express.json());

  // ── Health endpoint ────────────────────────────────────────────────────
  app.get("/health", (_req, res) => {
    res.json({
      ok: true,
      name: SERVER_NAME,
      version: SERVER_VERSION,
    });
  });

  // ── Bearer Token auth middleware for /mcp ──────────────────────────────
  if (config.mcpApiKey) {
    app.use("/mcp", (req, res, next) => {
      const authHeader = req.headers.authorization;
      // Do NOT log the auth header value
      if (!authHeader || authHeader !== `Bearer ${config.mcpApiKey}`) {
        res.status(401).json({
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "Invalid or missing Bearer token",
          },
        });
        return;
      }
      next();
    });
  }

  // ── MCP POST endpoint ──────────────────────────────────────────────────
  app.post("/mcp", async (req, res) => {
    try {
      const sessionId = req.headers["mcp-session-id"] as string | undefined;

      if (sessionId && transports[sessionId]) {
        // Reuse existing transport for this session
        const transport = transports[sessionId];
        await transport.handleRequest(req, res, req.body);
      } else if (!sessionId && isInitializeRequest(req.body)) {
        // New session: create transport + server, then handle
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (sid) => {
            // Store the transport only after session ID is confirmed
            transports[sid] = transport;
          },
        });

        transport.onclose = () => {
          const sid = transport.sessionId;
          if (sid && transports[sid]) {
            delete transports[sid];
          }
        };

        const server = createMcpServer(config.defaultProjectId);
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
      } else {
        // No valid session and not an initialize request
        res.status(400).json({
          jsonrpc: "2.0",
          error: {
            code: -32000,
            message: "Bad Request: No valid session ID provided or not an initialize request",
          },
          id: null,
        });
      }
    } catch (error) {
      console.error("MCP POST error:", error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    }
  });

  // ── Handle GET for SSE streams ─────────────────────────────────────────
  app.get("/mcp", async (req, res) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    if (!sessionId || !transports[sessionId]) {
      res.status(400).json({
        success: false,
        error: { code: "INVALID_SESSION", message: "Invalid or missing session ID" },
      });
      return;
    }
    await transports[sessionId].handleRequest(req, res);
  });

  // ── Handle DELETE for session termination ──────────────────────────────
  app.delete("/mcp", async (req, res) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    if (!sessionId || !transports[sessionId]) {
      res.status(400).json({
        success: false,
        error: { code: "INVALID_SESSION", message: "Invalid or missing session ID" },
      });
      return;
    }
    await transports[sessionId].handleRequest(req, res);
  });

  // ── Start listening ────────────────────────────────────────────────────
  return new Promise((resolve) => {
    app.listen(config.port, config.host, () => {
      console.error(`MCP HTTP Server listening on http://${config.host}:${config.port}`);
      console.error(`  MCP endpoint: http://${config.host}:${config.port}/mcp`);
      console.error(`  Health check: http://${config.host}:${config.port}/health`);
      if (config.mcpApiKey) {
        console.error("  Bearer token authentication: enabled");
      } else {
        console.error("  Bearer token authentication: disabled (localhost only)");
      }
      resolve();
    });
  });
}
