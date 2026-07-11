/**
 * OpenAI Responses API + Apifox CRUD MCP 示例
 *
 * 注意：
 * - OpenAI Responses API 不能直接启动用户电脑上的本地 stdio MCP。
 * - 必须使用可被 OpenAI 访问的 HTTPS MCP 地址。
 * - 本地开发可通过 Cloudflare Tunnel / ngrok 等工具临时暴露服务。
 * - 生产环境必须部署到正式 HTTPS 域名。
 */

import OpenAI from "openai";

async function main() {
  const client = new OpenAI();

  const response = await client.responses.create({
    model: "gpt-4o",
    input: "读取 Apifox 项目中的接口列表",
    tools: [
      {
        type: "mcp" as const,
        server_label: "apifox_crud",
        server_url: "https://your-domain.com/mcp",
        headers: {
          Authorization: `Bearer ${process.env.APIFOX_MCP_API_KEY}`,
        },
        allowed_tools: [
          "list_api_endpoints",
          "get_api_endpoint",
          "create_api_endpoint",
          "update_api_endpoint",
          "delete_api_endpoint",
        ],
        require_approval: "always" as const,
      },
    ],
  });

  console.log(response.output_text);
}

main().catch(console.error);
