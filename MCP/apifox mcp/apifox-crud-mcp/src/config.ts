import { z } from "zod";

const TransportSchema = z.enum(["stdio", "streamable-http"]);
export type Transport = z.infer<typeof TransportSchema>;

export interface AppConfig {
  transport: Transport;
  host: string;
  port: number;
  defaultProjectId?: string;
  mcpApiKey?: string;
  logLevel: string;
}

export function loadConfig(argv: string[]): AppConfig {
  const transportArg = argv.find((_, i, arr) => arr[i - 1] === "--transport");
  const transport = TransportSchema.parse(transportArg ?? process.env.MCP_TRANSPORT ?? "stdio");

  const host = process.env.MCP_HOST ?? "127.0.0.1";
  const port = parseInt(process.env.MCP_PORT ?? "8000", 10);
  const defaultProjectId = process.env.APIFOX_PROJECT_ID || undefined;
  const mcpApiKey = process.env.MCP_API_KEY || undefined;
  const logLevel = process.env.LOG_LEVEL ?? "info";

  // Security: if listening on non-localhost, MCP_API_KEY is required
  if (transport === "streamable-http" && host !== "127.0.0.1" && host !== "localhost" && !mcpApiKey) {
    throw new Error(
      "MCP_API_KEY must be set when listening on a public address. " +
      "Set MCP_API_KEY or change MCP_HOST to 127.0.0.1."
    );
  }

  return { transport, host, port, defaultProjectId, mcpApiKey, logLevel };
}

export function resolveProjectId(provided?: string, defaultId?: string): string {
  const projectId = provided ?? defaultId;
  if (!projectId) {
    throw new ConfigError(
      "CONFIG_ERROR",
      "未提供 projectId，且未设置 APIFOX_PROJECT_ID 环境变量"
    );
  }
  return projectId;
}

import { ConfigError } from "./errors.js";
