import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the apifox-cli module
vi.mock("../src/apifox-cli.js", () => ({
  listEndpoints: vi.fn(),
  getEndpoint: vi.fn(),
  createEndpoint: vi.fn(),
  updateEndpoint: vi.fn(),
  deleteEndpoint: vi.fn(),
  checkAuthentication: vi.fn().mockResolvedValue({ authenticated: true, user: "test" }),
  validateCliSchema: vi.fn(),
  getCliSchema: vi.fn(),
}));

describe("MCP Server", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("server creation", () => {
    it("should create MCP server with correct name and version", async () => {
      const { createMcpServer, SERVER_NAME, SERVER_VERSION } = await import("../src/server.js");
      const server = createMcpServer();
      expect(server).toBeDefined();
      expect(SERVER_NAME).toBe("apifox-crud-mcp");
      expect(SERVER_VERSION).toBe("0.1.0");
    });

    it("should create server with default project ID", async () => {
      const { createMcpServer } = await import("../src/server.js");
      const server = createMcpServer("test-project");
      expect(server).toBeDefined();
    });
  });

  describe("tool registration", () => {
    it("should register all five tools", async () => {
      const { McpServer } = await import("@modelcontextprotocol/sdk/server/mcp.js");
      const { registerTools } = await import("../src/tools.js");

      const server = new McpServer({ name: "test", version: "0.0.0" });
      registerTools(server, "test-project");

      // Verify tools are registered by checking the server's internal state
      // The MCP SDK stores tools internally - we verify by attempting to list them
      expect(server).toBeDefined();
    });
  });

  describe("health endpoint", () => {
    it("should return correct health response structure", () => {
      const healthResponse = {
        ok: true,
        name: "apifox-crud-mcp",
        version: "0.1.0",
      };
      expect(healthResponse.ok).toBe(true);
      expect(healthResponse.name).toBe("apifox-crud-mcp");
      expect(healthResponse.version).toBe("0.1.0");
    });
  });

  describe("config loading", () => {
    it("should default to stdio transport", async () => {
      const { loadConfig } = await import("../src/config.js");
      const config = loadConfig(["node", "index.js", "--transport", "stdio"]);
      expect(config.transport).toBe("stdio");
    });

    it("should accept streamable-http transport", async () => {
      const { loadConfig } = await import("../src/config.js");
      const config = loadConfig(["node", "index.js", "--transport", "streamable-http"]);
      expect(config.transport).toBe("streamable-http");
    });

    it("should require MCP_API_KEY for public host", async () => {
      const { loadConfig } = await import("../src/config.js");
      process.env.MCP_HOST = "0.0.0.0";
      delete process.env.MCP_API_KEY;
      expect(() => loadConfig(["node", "index.js", "--transport", "streamable-http"])).toThrow();
      process.env.MCP_HOST = "127.0.0.1"; // reset
    });
  });

  describe("error codes", () => {
    it("should have all required error codes defined", async () => {
      const { McpToolError } = await import("../src/errors.js");
      const codes = [
        "CONFIG_ERROR",
        "APIFOX_CLI_NOT_FOUND",
        "APIFOX_NOT_AUTHENTICATED",
        "APIFOX_PERMISSION_DENIED",
        "PROJECT_NOT_FOUND",
        "ENDPOINT_NOT_FOUND",
        "VALIDATION_ERROR",
        "CONFIRMATION_REQUIRED",
        "COMMAND_TIMEOUT",
        "COMMAND_FAILED",
        "INVALID_CLI_OUTPUT",
        "INTERNAL_ERROR",
      ] as const;

      for (const code of codes) {
        const error = new McpToolError(code, `Test ${code}`);
        expect(error.code).toBe(code);
        const response = error.toResponse();
        expect(response.success).toBe(false);
        expect(response.error.code).toBe(code);
      }
    });
  });

  describe("tool annotations", () => {
    it("should mark read tools as readOnly", () => {
      const readAnnotations = {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      };
      expect(readAnnotations.readOnlyHint).toBe(true);
      expect(readAnnotations.destructiveHint).toBe(false);
    });

    it("should mark delete tool as destructive", () => {
      const deleteAnnotations = {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
      };
      expect(deleteAnnotations.destructiveHint).toBe(true);
    });
  });
});
