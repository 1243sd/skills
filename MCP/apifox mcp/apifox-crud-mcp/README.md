# Apifox CRUD MCP

管理 Apifox HTTP API 接口文档的 MCP Server。

> **重要说明：** 本 MCP 修改的是 Apifox 接口文档，不会调用真实业务接口。

## MCP 工具

| 工具 | 说明 | 类型 |
|------|------|------|
| `list_api_endpoints` | 列出项目中的 HTTP API 接口 | 只读 |
| `get_api_endpoint` | 读取单个接口的完整文档 | 只读 |
| `create_api_endpoint` | 创建新的接口文档 | 写入 |
| `update_api_endpoint` | 修改现有接口文档 | 写入 |
| `delete_api_endpoint` | 删除接口文档（需确认） | 删除 |

## 前置要求

### Node.js

需要 Node.js 20 或以上版本：

```bash
node --version  # 应输出 v20.x.x 或更高
```

### Apifox CLI

安装 Apifox CLI：

```bash
npm install -g apifox-cli
```

### Apifox 登录

```bash
apifox login --with-token <YOUR_APIFOX_ACCESS_TOKEN>
```

登录后验证：

```bash
apifox whoami
```

### 获取项目 ID

在 Apifox 应用中打开项目，从 URL 或项目设置中获取项目 ID。

## 安装和构建

```bash
npm install
npm run build
```

## 启动方式

### stdio 模式

适用于 Claude Code 和 OpenAI Codex 本地连接：

```bash
npm run start:stdio
```

或直接：

```bash
node dist/index.js --transport stdio
```

> stdout 只输出 MCP 协议消息，日志写入 stderr。

### Streamable HTTP 模式

适用于 OpenAI Responses API、远程 Claude Code、远程 Codex：

```bash
npm run start:http
```

或直接：

```bash
node dist/index.js --transport streamable-http
```

默认地址：`http://127.0.0.1:8000/mcp`

健康检查：`GET http://127.0.0.1:8000/health`

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `APIFOX_PROJECT_ID` | 默认项目 ID | - |
| `MCP_TRANSPORT` | 传输方式 (`stdio` / `streamable-http`) | `stdio` |
| `MCP_HOST` | HTTP 监听地址 | `127.0.0.1` |
| `MCP_PORT` | HTTP 端口 | `8000` |
| `MCP_API_KEY` | 远程访问 Bearer Token | - |
| `LOG_LEVEL` | 日志级别 | `info` |

## 客户端配置

### Claude Code

#### stdio 模式

```bash
claude mcp add \
  --transport stdio \
  --env APIFOX_PROJECT_ID=123456 \
  apifox-crud \
  -- node /ABSOLUTE/PATH/apifox-crud-mcp/dist/index.js \
  --transport stdio
```

或在 Claude Code 配置文件中：

```json
{
  "mcpServers": {
    "apifox-crud": {
      "type": "stdio",
      "command": "node",
      "args": [
        "/ABSOLUTE/PATH/apifox-crud-mcp/dist/index.js",
        "--transport",
        "stdio"
      ],
      "env": {
        "APIFOX_PROJECT_ID": "123456"
      }
    }
  }
}
```

#### 远程 HTTP 模式

```bash
claude mcp add \
  --transport http \
  apifox-crud \
  https://your-domain.com/mcp \
  --header "Authorization: Bearer your-mcp-api-key"
```

### OpenAI Codex

#### stdio 模式

```bash
codex mcp add apifox-crud \
  --env APIFOX_PROJECT_ID=123456 \
  -- node /ABSOLUTE/PATH/apifox-crud-mcp/dist/index.js \
  --transport stdio
```

或在 `codex-config.toml` 中：

```toml
[mcp_servers.apifox_crud]
command = "node"
args = [
  "/ABSOLUTE/PATH/apifox-crud-mcp/dist/index.js",
  "--transport",
  "stdio"
]

[mcp_servers.apifox_crud.env]
APIFOX_PROJECT_ID = "123456"
```

验证：

```bash
codex mcp list
```

进入 Codex 后使用 `/mcp` 查看连接状态和工具。

#### 远程 HTTP 模式

```toml
[mcp_servers.apifox_crud_remote]
url = "https://your-domain.com/mcp"
bearer_token_env_var = "APIFOX_MCP_API_KEY"
startup_timeout_sec = 20
tool_timeout_sec = 60
```

### OpenAI Responses API

> **注意：** OpenAI Responses API 不能直接启动用户电脑上的本地 stdio MCP。必须使用可被 OpenAI 访问的 HTTPS MCP 地址。

本地开发可通过以下方式临时暴露服务：
- Cloudflare Tunnel
- ngrok
- 其他 HTTPS Tunnel

生产环境必须部署到正式 HTTPS 域名。

示例代码：

```typescript
import OpenAI from "openai";

const client = new OpenAI();

const response = await client.responses.create({
  model: "gpt-4o",
  input: "读取 Apifox 项目中的接口列表",
  tools: [
    {
      type: "mcp",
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
      require_approval: "always",
    },
  ],
});

console.log(response.output_text);
```

完整示例见 `examples/openai-responses.ts`。

## Docker 部署

### 构建

```bash
docker build -t apifox-crud-mcp .
```

### 运行

```bash
docker run --rm \
  -p 8000:8000 \
  -e APIFOX_ACCESS_TOKEN="$APIFOX_ACCESS_TOKEN" \
  -e APIFOX_PROJECT_ID="$APIFOX_PROJECT_ID" \
  -e MCP_API_KEY="$MCP_API_KEY" \
  -e MCP_TRANSPORT=streamable-http \
  apifox-crud-mcp
```

容器启动时会自动：
1. 使用 `APIFOX_ACCESS_TOKEN` 登录 Apifox CLI
2. 清除进程内 Token 变量
3. 验证登录状态
4. 启动 MCP HTTP Server

## 安全提示

- `create_api_endpoint`、`update_api_endpoint` 和 `delete_api_endpoint` 会修改真实的 Apifox 项目数据
- 删除接口必须传入 `confirm=true`
- 建议先在测试项目中验证，再在生产项目中使用
- Token 不会写入日志或返回结果

## 常见错误

| 错误码 | 说明 | 解决方法 |
|--------|------|----------|
| `APIFOX_CLI_NOT_FOUND` | Apifox CLI 未安装 | `npm install -g apifox-cli` |
| `APIFOX_NOT_AUTHENTICATED` | 未登录 | `apifox login --with-token` |
| `CONFIG_ERROR` | 缺少 projectId | 设置 `APIFOX_PROJECT_ID` 或在调用时传入 |
| `PROJECT_NOT_FOUND` | 项目不存在 | 检查项目 ID |
| `ENDPOINT_NOT_FOUND` | 接口不存在 | 检查接口 ID |
| `VALIDATION_ERROR` | 输入校验失败 | 检查输入参数 |
| `CONFIRMATION_REQUIRED` | 删除未确认 | 传入 `confirm=true` |
| `COMMAND_TIMEOUT` | CLI 命令超时 | 检查网络连接 |
| `COMMAND_FAILED` | CLI 执行失败 | 查看错误详情 |
| `APIFOX_PERMISSION_DENIED` | 权限不足 | 检查项目权限 |

## 测试

```bash
# 运行全部测试
npm test

# 类型检查
npm run typecheck

# E2E 测试（需要真实 Apifox 环境）
APIFOX_E2E=true npm test
```

## 许可证

MIT
