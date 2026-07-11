import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import * as cli from "./apifox-cli.js";
import { resolveProjectId } from "./config.js";
import { McpToolError, toErrorResponse } from "./errors.js";

const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;

export function registerTools(server: McpServer, defaultProjectId?: string): void {
  // ── list_api_endpoints ─────────────────────────────────────────────
  server.tool(
    "list_api_endpoints",
    "列出 Apifox 项目中的 HTTP API 接口文档列表。这是只读操作，不会修改任何数据。",
    {
      projectId: z.string().optional().describe("Apifox 项目 ID，不传则使用默认配置"),
      branch: z.string().optional().describe("分支名称，可选"),
    },
    {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
    },
    async ({ projectId, branch }) => {
      try {
        const pid = resolveProjectId(projectId, defaultProjectId);
        const result = await cli.listEndpoints({ projectId: pid, branch });
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify({ success: true, data: result }, null, 2),
            },
          ],
        };
      } catch (err) {
        const errorResp = toErrorResponse(err);
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(errorResp, null, 2),
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ── get_api_endpoint ───────────────────────────────────────────────
  server.tool(
    "get_api_endpoint",
    "读取一个 Apifox 接口的完整文档，包括请求参数、请求体、响应结构等完整信息。这是只读操作。",
    {
      endpointId: z.string().describe("接口 ID（必填）"),
      projectId: z.string().optional().describe("Apifox 项目 ID，不传则使用默认配置"),
      branch: z.string().optional().describe("分支名称，可选"),
    },
    {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
    },
    async ({ endpointId, projectId, branch }) => {
      try {
        const pid = resolveProjectId(projectId, defaultProjectId);
        const result = await cli.getEndpoint({ endpointId, projectId: pid, branch });
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify({ success: true, data: result }, null, 2),
            },
          ],
        };
      } catch (err) {
        const errorResp = toErrorResponse(err);
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(errorResp, null, 2),
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ── create_api_endpoint ────────────────────────────────────────────
  server.tool(
    "create_api_endpoint",
    "在 Apifox 中创建真实的接口文档。该操作会在项目中新增一个 HTTP API 接口定义。",
    {
      projectId: z.string().optional().describe("Apifox 项目 ID，不传则使用默认配置"),
      branch: z.string().optional().describe("分支名称，可选"),
      endpoint: z.object({
        name: z.string().describe("接口名称（必填）"),
        method: z.enum(HTTP_METHODS).describe("HTTP 方法（必填）"),
        path: z.string().startsWith("/").describe("请求路径，必须以 / 开头（必填）"),
        description: z.string().optional().describe("接口描述"),
        status: z.string().optional().describe("接口状态"),
        folderId: z.string().optional().describe("所属目录 ID"),
        tags: z.array(z.string()).optional().describe("标签"),
        parameters: z.record(z.unknown()).optional().describe("请求参数"),
        requestBody: z.record(z.unknown()).optional().describe("请求体定义"),
        responses: z.array(z.record(z.unknown())).optional().describe("响应定义"),
      }).describe("接口文档定义"),
    },
    {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    },
    async ({ projectId, branch, endpoint }) => {
      try {
        const pid = resolveProjectId(projectId, defaultProjectId);

        // Normalize method to uppercase
        const endpointData = {
          ...endpoint,
          method: endpoint.method.toUpperCase(),
        };

        const result = await cli.createEndpoint({
          projectId: pid,
          branch,
          data: endpointData,
        });

        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify({ success: true, data: result }, null, 2),
            },
          ],
        };
      } catch (err) {
        const errorResp = toErrorResponse(err);
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(errorResp, null, 2),
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ── update_api_endpoint ────────────────────────────────────────────
  server.tool(
    "update_api_endpoint",
    "修改 Apifox 中现有的接口文档。该操作会更新接口定义，未修改的字段会保留原值。",
    {
      endpointId: z.string().describe("接口 ID（必填）"),
      projectId: z.string().optional().describe("Apifox 项目 ID，不传则使用默认配置"),
      branch: z.string().optional().describe("分支名称，可选"),
      changes: z.object({
        name: z.string().optional().describe("接口名称"),
        method: z.enum(HTTP_METHODS).optional().describe("HTTP 方法"),
        path: z.string().startsWith("/").optional().describe("请求路径，必须以 / 开头"),
        description: z.string().optional().describe("接口描述"),
        status: z.string().optional().describe("接口状态"),
        folderId: z.string().optional().describe("所属目录 ID"),
        tags: z.array(z.string()).optional().describe("标签"),
        parameters: z.record(z.unknown()).optional().describe("请求参数"),
        requestBody: z.record(z.unknown()).optional().describe("请求体定义"),
        responses: z.array(z.record(z.unknown())).optional().describe("响应定义"),
      }).describe("要修改的字段"),
    },
    {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
    },
    async ({ endpointId, projectId, branch, changes }) => {
      try {
        const pid = resolveProjectId(projectId, defaultProjectId);

        // Step 1: Get current endpoint data
        const current = await cli.getEndpoint({ endpointId, projectId: pid, branch });

        // Step 2: Merge changes into current, only overriding defined fields
        const currentData = (typeof current === "object" && current !== null) ? current as Record<string, unknown> : {};
        const mergedData: Record<string, unknown> = { ...currentData };

        for (const [key, value] of Object.entries(changes)) {
          if (value !== undefined) {
            if (key === "method" && typeof value === "string") {
              mergedData[key] = value.toUpperCase();
            } else {
              mergedData[key] = value;
            }
          }
        }

        // Step 3: Update via CLI
        await cli.updateEndpoint({
          endpointId,
          projectId: pid,
          branch,
          data: mergedData,
        });

        // Step 4: Fetch and return updated endpoint
        const updated = await cli.getEndpoint({ endpointId, projectId: pid, branch });

        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify({ success: true, data: updated }, null, 2),
            },
          ],
        };
      } catch (err) {
        const errorResp = toErrorResponse(err);
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(errorResp, null, 2),
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ── delete_api_endpoint ────────────────────────────────────────────
  server.tool(
    "delete_api_endpoint",
    "永久删除 Apifox 中的接口文档。删除前必须传入 confirm=true 进行确认，否则拒绝执行。",
    {
      endpointId: z.string().describe("接口 ID（必填）"),
      projectId: z.string().optional().describe("Apifox 项目 ID，不传则使用默认配置"),
      branch: z.string().optional().describe("分支名称，可选"),
      confirm: z.boolean().describe("必须传入 true 确认删除"),
    },
    {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
    },
    async ({ endpointId, projectId, branch, confirm }) => {
      try {
        // Must confirm
        if (confirm !== true) {
          throw new McpToolError("CONFIRMATION_REQUIRED", "删除接口必须传入 confirm=true");
        }

        const pid = resolveProjectId(projectId, defaultProjectId);

        // Step 1: Get endpoint details before deletion
        const endpoint = await cli.getEndpoint({ endpointId, projectId: pid, branch });
        const endpointData = (typeof endpoint === "object" && endpoint !== null) ? endpoint as Record<string, unknown> : {};

        const deletedInfo = {
          id: endpointId,
          name: endpointData.name ?? "unknown",
          method: endpointData.method ?? "unknown",
          path: endpointData.path ?? "unknown",
        };

        // Step 2: Execute deletion
        await cli.deleteEndpoint({ endpointId, projectId: pid, branch });

        // Step 3: Return deleted info
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify({
                success: true,
                data: { deleted: deletedInfo },
              }, null, 2),
            },
          ],
        };
      } catch (err) {
        const errorResp = toErrorResponse(err);
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(errorResp, null, 2),
            },
          ],
          isError: true,
        };
      }
    }
  );
}
