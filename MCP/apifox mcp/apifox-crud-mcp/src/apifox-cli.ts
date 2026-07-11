import { spawn } from "node:child_process";
import { writeFile, unlink, mkdtemp, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { CliError, sanitizeErrorMessage } from "./errors.js";

function getCliTimeoutMs(): number {
  return parseInt(process.env.APIFOX_CLI_TIMEOUT_MS ?? "30000", 10);
}

interface SpawnResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

function runCli(args: string[], timeoutMs: number = getCliTimeoutMs()): Promise<SpawnResult> {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let killed = false;

    const child = spawn("apifox", args, {
      shell: false,
      stdio: ["pipe", "pipe", "pipe"],
      timeout: timeoutMs,
    });

    const timer = setTimeout(() => {
      killed = true;
      child.kill("SIGTERM");
      reject(new CliError("COMMAND_TIMEOUT", `Apifox CLI 命令超时 (${timeoutMs}ms): apifox ${args[0]}`));
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    child.on("error", (err: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      if (err.code === "ENOENT") {
        reject(new CliError("APIFOX_CLI_NOT_FOUND", "Apifox CLI 未安装，请先安装: npm install -g apifox-cli"));
      } else {
        reject(new CliError("COMMAND_FAILED", sanitizeErrorMessage(`CLI 执行错误: ${err.message}`)));
      }
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      if (killed) return;
      resolve({ stdout, stderr, exitCode: code ?? 1 });
    });
  });
}

function parseCliOutput(result: SpawnResult, operation: string): unknown {
  if (result.exitCode !== 0) {
    const errMsg = sanitizeErrorMessage(result.stderr || result.stdout);

    if (errMsg.includes("not logged in") || errMsg.includes("未登录") || errMsg.includes("authentication") || errMsg.includes("401")) {
      throw new CliError("APIFOX_NOT_AUTHENTICATED", "Apifox CLI 尚未登录，请先运行 apifox login --with-token");
    }
    if (errMsg.includes("permission") || errMsg.includes("权限") || errMsg.includes("403")) {
      throw new CliError("APIFOX_PERMISSION_DENIED", `权限不足: ${errMsg}`);
    }
    if (errMsg.includes("project not found") || errMsg.includes("项目不存在") || errMsg.includes("not find project")) {
      throw new CliError("PROJECT_NOT_FOUND", `项目不存在: ${errMsg}`);
    }
    if (errMsg.includes("endpoint not found") || errMsg.includes("接口不存在") || errMsg.includes("not find endpoint") || errMsg.includes("404")) {
      throw new CliError("ENDPOINT_NOT_FOUND", `未找到指定接口: ${errMsg}`);
    }

    throw new CliError("COMMAND_FAILED", `${operation} 失败: ${errMsg}`);
  }

  const output = result.stdout.trim();
  if (!output) {
    return null;
  }

  try {
    return JSON.parse(output);
  } catch {
    // CLI may return non-JSON text for some operations
    return output;
  }
}

export async function checkAuthentication(): Promise<{ authenticated: boolean; user?: string }> {
  const result = await runCli(["whoami"]);
  if (result.exitCode !== 0) {
    return { authenticated: false };
  }
  return { authenticated: true, user: result.stdout.trim() };
}

export interface ListEndpointsOptions {
  projectId: string;
  branch?: string;
}

export async function listEndpoints(options: ListEndpointsOptions): Promise<unknown> {
  const args = ["endpoint", "list", "--project", options.projectId];
  if (options.branch) {
    args.push("--branch", options.branch);
  }
  const result = await runCli(args);
  return parseCliOutput(result, "列出接口");
}

export interface GetEndpointOptions {
  endpointId: string;
  projectId: string;
  branch?: string;
}

export async function getEndpoint(options: GetEndpointOptions): Promise<unknown> {
  const args = ["endpoint", "get", options.endpointId, "--project", options.projectId];
  if (options.branch) {
    args.push("--branch", options.branch);
  }
  const result = await runCli(args);
  return parseCliOutput(result, "获取接口");
}

async function writeTempFile(data: unknown): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "apifox-mcp-"));
  const filePath = join(dir, "endpoint.json");
  await writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
  return filePath;
}

async function cleanupTempFile(filePath: string): Promise<void> {
  try {
    await unlink(filePath);
    // Also try to remove the temp directory
    await rmdir(dirname(filePath));
  } catch {
    // Best effort cleanup
  }
}

export async function getCliSchema(schemaName: string): Promise<unknown> {
  const result = await runCli(["cli-schema", "get", schemaName]);
  return parseCliOutput(result, `获取 CLI Schema: ${schemaName}`);
}

export async function validateCliSchema(schemaName: string, data: unknown): Promise<void> {
  const tempFile = await writeTempFile(data);
  try {
    const result = await runCli(["cli-schema", "validate", schemaName, "--file", tempFile]);
    if (result.exitCode !== 0) {
      const errMsg = sanitizeErrorMessage(result.stderr || result.stdout);
      throw new CliError("VALIDATION_ERROR", `Schema 校验失败: ${errMsg}`);
    }
  } finally {
    await cleanupTempFile(tempFile);
  }
}

export interface CreateEndpointOptions {
  projectId: string;
  branch?: string;
  data: unknown;
}

export async function createEndpoint(options: CreateEndpointOptions): Promise<unknown> {
  // Validate first
  await validateCliSchema("endpoint-create", options.data);

  // Write to temp file and create
  const tempFile = await writeTempFile(options.data);
  try {
    const args = ["endpoint", "create", "--project", options.projectId, "--file", tempFile];
    if (options.branch) {
      args.push("--branch", options.branch);
    }
    const result = await runCli(args);
    return parseCliOutput(result, "创建接口");
  } finally {
    await cleanupTempFile(tempFile);
  }
}

export interface UpdateEndpointOptions {
  endpointId: string;
  projectId: string;
  branch?: string;
  data: unknown;
}

export async function updateEndpoint(options: UpdateEndpointOptions): Promise<unknown> {
  // Validate first
  await validateCliSchema("endpoint-update", options.data);

  // Write to temp file and update
  const tempFile = await writeTempFile(options.data);
  try {
    const args = ["endpoint", "update", options.endpointId, "--project", options.projectId, "--file", tempFile];
    if (options.branch) {
      args.push("--branch", options.branch);
    }
    const result = await runCli(args);
    return parseCliOutput(result, "修改接口");
  } finally {
    await cleanupTempFile(tempFile);
  }
}

export interface DeleteEndpointOptions {
  endpointId: string;
  projectId: string;
  branch?: string;
}

export async function deleteEndpoint(options: DeleteEndpointOptions): Promise<unknown> {
  const args = ["endpoint", "delete", options.endpointId, "--project", options.projectId];
  if (options.branch) {
    args.push("--branch", options.branch);
  }
  const result = await runCli(args);
  return parseCliOutput(result, "删除接口");
}

// Export for testing
export { runCli as _runCli, writeTempFile as _writeTempFile, cleanupTempFile as _cleanupTempFile };
