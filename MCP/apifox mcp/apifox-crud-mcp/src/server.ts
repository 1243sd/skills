import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerTools } from "./tools.js";

const SERVER_NAME = "apifox-crud-mcp";
const SERVER_VERSION = "0.1.0";

const SERVER_INSTRUCTIONS = `该服务器用于读取和管理 Apifox HTTP API 接口文档。
list_api_endpoints 和 get_api_endpoint 是只读操作。
create_api_endpoint、update_api_endpoint 和 delete_api_endpoint 会修改真实 Apifox 项目。
执行删除前必须获得用户明确确认，并传入 confirm=true。
不要把接口文档修改理解为调用真实业务 API。`;

export function createMcpServer(defaultProjectId?: string): McpServer {
  const server = new McpServer(
    {
      name: SERVER_NAME,
      version: SERVER_VERSION,
    },
    {
      instructions: SERVER_INSTRUCTIONS,
    }
  );

  registerTools(server, defaultProjectId);

  return server;
}

export { SERVER_NAME, SERVER_VERSION };
