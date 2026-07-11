# OpenAI Codex CLI 整合 Apifox MCP 使用指南

本指南将详细介绍如何在 **OpenAI Codex** 中配置并使用 **apifox-crud-mcp** 服务，以通过自然语言管理你的 Apifox 接口文档。

---

## 1. 准备工作

在配置 Codex 之前，请确保以下步骤已完成：

1. **项目构建**：确认已在本项目的目录下执行过编译：
   ```bash
   cd "d:/project/skills/MCP/apifox mcp/apifox-crud-mcp"
   npm run build
   ```
   此步骤会生成 `dist/index.js` 启动文件。
2. **Apifox CLI 登录**：确保在本地命令行中已全局安装 `apifox-cli` 并完成登录：
   ```bash
   npm install -g apifox-cli
   apifox login --with-token <你的Apifox_AccessToken>
   ```

---

## 2. 配置文件位置

Codex 使用 `config.toml` 格式来管理其运行配置。你可以在 **全局级别** 或 **项目级别** 中进行配置。

### 选项 A：全局配置（推荐）
在用户的个人目录下找到或创建 `config.toml`：
- **Windows**: `C:\Users\<你的用户名>\.codex\config.toml`
- **macOS / Linux**: `~/.codex/config.toml`

### 选项 B：项目局部配置
直接在你当前需要工作的项目根目录下创建目录和文件：
- `.codex/config.toml`

> [!NOTE]
> 项目局部的配置只在当前命令行路径处于该项目目录内时生效，且该项目需要被 Codex 标记为 "trusted"。

---

## 3. 编辑配置内容

打开 `config.toml`，在其中添加 `[mcp_servers.apifox_crud]` 配置块：

```toml
# ── Codex 基础配置（如果已存在则无需重复） ──
model = "gpt-4o" # 或你正在使用的其他 Codex 模型

# ── Apifox MCP 配置 ──
[mcp_servers.apifox_crud]
command = "node"
args = [
  "d:/project/skills/MCP/apifox mcp/apifox-crud-mcp/dist/index.js",
  "--transport",
  "stdio"
]

[mcp_servers.apifox_crud.env]
# 在此处配置你的默认 Apifox 项目 ID（必须）
APIFOX_PROJECT_ID = "你的_Apifox_项目_ID"
```

### 💡 路径配置细节
- 请确认 `dist/index.js` 的绝对路径正确。
- 即使 Windows 路径中包含空格（如本项目的 `apifox mcp`），直接写在双引号中即可，无需额外反斜杠转义。
- 路径中建议使用正斜杠 `/`，或者双反斜杠 `\\`。

---

## 4. 运行与验证

配置完成后，打开终端，启动 Codex：

```bash
codex
```

启动后，Codex 会隐式建立 stdio 连接并加载你的 `apifox-crud-mcp` 插件。

### 验证工具是否加载成功
你可以向 Codex 发送类似以下询问：
> "你现在有哪些 MCP 工具可用？"

Codex 应当能够列出以下 5 个工具：
- `list_api_endpoints`
- `get_api_endpoint`
- `create_api_endpoint`
- `update_api_endpoint`
- `delete_api_endpoint`

---

## 5. 常用自然语言命令示例

你现在可以直接使用中文与 Codex 交互来修改 Apifox 文档。

### 查阅接口
- **查询接口列表**：
  > "帮我列出当前项目下的所有 API 接口"
- **查阅单个接口详情**（需要提供接口的 ID）：
  > "帮我查一下接口 ID 为 102432 的详细文档"

### 新增与更新
- **创建新接口**：
  > "帮我新建一个接口，路径是 `/api/v1/users/login`，方法是 `POST`，名称是 '用户登录'，需要包含 `username` 和 `password` 参数。"
- **修改已有接口**：
  > "把接口 ID 102432 的请求路径改成 `/api/v2/profile`，其余保持不变。"

### 删除接口
- **安全删除**：
  > "帮我删除接口 ID 102432，我已经确认需要将其删除。"
  *(注：删除工具需要传入 `confirm=true`，若你没有在对话中确认，MCP Server 会拒绝操作以保障安全。)*

---

## 6. 常见问题排查 (Troubleshooting)

1. **报错：`Apifox CLI 未安装`**
   - 原因：Codex 的执行环境找不到 `apifox` 命令。
   - 解决：请确保已全局安装 `npm install -g apifox-cli` 并且将其所在的 Node/npm 路径添加到了系统的 `PATH` 环境变量中。

2. **报错：`Apifox CLI 尚未登录`**
   - 原因：本地未保存有效的 Apifox 登录 Token。
   - 解决：在终端中运行 `apifox login --with-token <Token>` 重新授权。

3. **报错：`No valid project ID provided`**
   - 原因：未在 `[mcp_servers.apifox_crud.env]` 中提供 `APIFOX_PROJECT_ID` 环境变量，或调用工具时没有传参。
   - 解决：检查 `config.toml` 中的 `env` 配置段，或者在命令中明确指出项目 ID。
