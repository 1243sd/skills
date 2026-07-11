import { loadConfig } from "./config.js";
import { checkAuthentication } from "./apifox-cli.js";
import { createMcpServer } from "./server.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { startHttpServer } from "./http-server.js";

async function main(): Promise<void> {
  try {
    const config = loadConfig(process.argv);

    // Check Apifox authentication
    console.error("Checking Apifox CLI authentication...");
    try {
      const auth = await checkAuthentication();
      if (!auth.authenticated) {
        console.error(
          "WARNING: Apifox CLI 未登录。请运行: apifox login --with-token <TOKEN>"
        );
      } else {
        console.error(`Apifox CLI authenticated as: ${auth.user}`);
      }
    } catch (err) {
      console.error(
        "WARNING: 无法检查 Apifox CLI 状态:",
        err instanceof Error ? err.message : String(err)
      );
    }

    if (config.transport === "stdio") {
      // ── stdio mode ──────────────────────────────────────────────────
      console.error("Starting MCP Server in stdio mode...");
      const server = createMcpServer(config.defaultProjectId);
      const transport = new StdioServerTransport();
      await server.connect(transport);
      console.error("MCP Server running on stdio");
    } else {
      // ── Streamable HTTP mode ────────────────────────────────────────
      console.error("Starting MCP Server in HTTP mode...");
      await startHttpServer(config);
    }
  } catch (err) {
    console.error("Failed to start MCP Server:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}

main();
