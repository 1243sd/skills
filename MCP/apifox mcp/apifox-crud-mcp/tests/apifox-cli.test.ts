import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";

// ── Mocks ─────────────────────────────────────────────────────────────────

const mockSpawn = vi.fn();
vi.mock("node:child_process", () => ({
  spawn: (...args: unknown[]) => mockSpawn(...args),
}));

const mockMkdtemp = vi.fn().mockResolvedValue("/tmp/apifox-mcp-test");
const mockWriteFile = vi.fn().mockResolvedValue(undefined);
const mockUnlink = vi.fn().mockResolvedValue(undefined);
const mockRmdir = vi.fn().mockResolvedValue(undefined);

vi.mock("node:fs/promises", () => ({
  writeFile: (...args: unknown[]) => mockWriteFile(...args),
  unlink: (...args: unknown[]) => mockUnlink(...args),
  mkdtemp: (...args: unknown[]) => mockMkdtemp(...args),
  rmdir: (...args: unknown[]) => mockRmdir(...args),
}));

// ── Helpers ───────────────────────────────────────────────────────────────

/**
 * Creates a mock ChildProcess that resolves with stdout/stderr/exitCode.
 * Uses PassThrough streams for proper streaming behavior.
 */
function createMockProcess(stdout: string, stderr: string, exitCode: number): ChildProcess {
  const proc = new EventEmitter() as ChildProcess;
  const stdoutStream = new PassThrough();
  const stderrStream = new PassThrough();
  const stdinStream = new PassThrough();

  (proc as Record<string, unknown>).stdout = stdoutStream;
  (proc as Record<string, unknown>).stderr = stderrStream;
  (proc as Record<string, unknown>).stdin = stdinStream;
  proc.kill = vi.fn().mockReturnValue(true);

  // Write data synchronously then end streams — listeners are attached by runCli before we return
  setImmediate(() => {
    if (stdout) stdoutStream.write(Buffer.from(stdout));
    stdoutStream.end();
    if (stderr) stderrStream.write(Buffer.from(stderr));
    stderrStream.end();
    proc.emit("close", exitCode);
  });

  return proc;
}

function createErrorProcess(errorCode: string): ChildProcess {
  const proc = new EventEmitter() as ChildProcess;
  const stdoutStream = new PassThrough();
  const stderrStream = new PassThrough();

  (proc as Record<string, unknown>).stdout = stdoutStream;
  (proc as Record<string, unknown>).stderr = stderrStream;
  (proc as Record<string, unknown>).stdin = new PassThrough();
  proc.kill = vi.fn().mockReturnValue(true);

  setImmediate(() => {
    const err = new Error("spawn apifox ENOENT") as NodeJS.ErrnoException;
    err.code = errorCode;
    proc.emit("error", err);
  });

  return proc;
}

// ── Static imports ────────────────────────────────────────────────────────

import {
  checkAuthentication,
  listEndpoints,
  getEndpoint,
  createEndpoint,
  updateEndpoint,
  deleteEndpoint,
} from "../src/apifox-cli.js";

// ── Tests ─────────────────────────────────────────────────────────────────

describe("apifox-cli", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMkdtemp.mockResolvedValue("/tmp/apifox-mcp-test");
    mockWriteFile.mockResolvedValue(undefined);
    mockUnlink.mockResolvedValue(undefined);
    mockRmdir.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("checkAuthentication", () => {
    it("should return authenticated when whoami succeeds", async () => {
      mockSpawn.mockReturnValue(createMockProcess("user@example.com", "", 0));
      const result = await checkAuthentication();
      expect(result.authenticated).toBe(true);
      expect(result.user).toBe("user@example.com");
    });

    it("should return not authenticated when whoami fails", async () => {
      mockSpawn.mockReturnValue(createMockProcess("", "not logged in", 1));
      const result = await checkAuthentication();
      expect(result.authenticated).toBe(false);
    });
  });

  describe("listEndpoints", () => {
    it("should call CLI with correct arguments", async () => {
      const mockData = JSON.stringify([{ id: "1", name: "Test", method: "GET", path: "/test" }]);
      mockSpawn.mockReturnValue(createMockProcess(mockData, "", 0));
      const result = await listEndpoints({ projectId: "123" });
      expect(mockSpawn).toHaveBeenCalledWith(
        "apifox",
        ["endpoint", "list", "--project", "123"],
        expect.any(Object)
      );
      expect(result).toEqual([{ id: "1", name: "Test", method: "GET", path: "/test" }]);
    });

    it("should include branch when provided", async () => {
      mockSpawn.mockReturnValue(createMockProcess("[]", "", 0));
      await listEndpoints({ projectId: "123", branch: "main" });
      expect(mockSpawn).toHaveBeenCalledWith(
        "apifox",
        ["endpoint", "list", "--project", "123", "--branch", "main"],
        expect.any(Object)
      );
    });
  });

  describe("getEndpoint", () => {
    it("should call CLI with correct arguments", async () => {
      const mockData = JSON.stringify({ id: "10001", name: "Get User", method: "GET", path: "/users/{id}" });
      mockSpawn.mockReturnValue(createMockProcess(mockData, "", 0));
      const result = await getEndpoint({ endpointId: "10001", projectId: "123" });
      expect(mockSpawn).toHaveBeenCalledWith(
        "apifox",
        ["endpoint", "get", "10001", "--project", "123"],
        expect.any(Object)
      );
      expect(result).toEqual({ id: "10001", name: "Get User", method: "GET", path: "/users/{id}" });
    });
  });

  describe("createEndpoint", () => {
    it("should validate and create endpoint", async () => {
      mockSpawn
        .mockReturnValueOnce(createMockProcess("", "", 0))   // cli-schema validate
        .mockReturnValueOnce(createMockProcess(JSON.stringify({ id: "10002" }), "", 0)); // endpoint create
      const result = await createEndpoint({
        projectId: "123",
        data: { name: "New", method: "POST", path: "/new" },
      });
      expect(result).toEqual({ id: "10002" });
    });
  });

  describe("updateEndpoint", () => {
    it("should validate and update endpoint", async () => {
      mockSpawn
        .mockReturnValueOnce(createMockProcess("", "", 0))   // cli-schema validate
        .mockReturnValueOnce(createMockProcess(JSON.stringify({ id: "10001", name: "Updated" }), "", 0)); // endpoint update
      const result = await updateEndpoint({
        endpointId: "10001",
        projectId: "123",
        data: { name: "Updated" },
      });
      expect(result).toEqual({ id: "10001", name: "Updated" });
    });
  });

  describe("deleteEndpoint", () => {
    it("should call CLI with correct arguments", async () => {
      mockSpawn.mockReturnValue(createMockProcess("", "", 0));
      await deleteEndpoint({ endpointId: "10001", projectId: "123" });
      expect(mockSpawn).toHaveBeenCalledWith(
        "apifox",
        ["endpoint", "delete", "10001", "--project", "123"],
        expect.any(Object)
      );
    });
  });

  describe("error handling", () => {
    it("should throw APIFOX_CLI_NOT_FOUND when CLI is not installed", async () => {
      mockSpawn.mockReturnValue(createErrorProcess("ENOENT"));
      await expect(listEndpoints({ projectId: "123" })).rejects.toMatchObject({
        code: "APIFOX_CLI_NOT_FOUND",
      });
    });

    it("should throw APIFOX_NOT_AUTHENTICATED when not logged in", async () => {
      mockSpawn.mockReturnValue(createMockProcess("", "not logged in", 1));
      await expect(listEndpoints({ projectId: "123" })).rejects.toMatchObject({
        code: "APIFOX_NOT_AUTHENTICATED",
      });
    });

    it("should throw PROJECT_NOT_FOUND for missing project", async () => {
      mockSpawn.mockReturnValue(createMockProcess("", "project not found", 1));
      await expect(listEndpoints({ projectId: "999" })).rejects.toMatchObject({
        code: "PROJECT_NOT_FOUND",
      });
    });

    it("should throw ENDPOINT_NOT_FOUND for missing endpoint", async () => {
      mockSpawn.mockReturnValue(createMockProcess("", "endpoint not found", 1));
      await expect(getEndpoint({ endpointId: "999", projectId: "123" })).rejects.toMatchObject({
        code: "ENDPOINT_NOT_FOUND",
      });
    });

    it("should throw COMMAND_FAILED for generic errors", async () => {
      mockSpawn.mockReturnValue(createMockProcess("", "unknown error", 1));
      await expect(listEndpoints({ projectId: "123" })).rejects.toMatchObject({
        code: "COMMAND_FAILED",
      });
    });
  });
});
