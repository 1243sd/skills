export type ErrorCode =
  | "CONFIG_ERROR"
  | "APIFOX_CLI_NOT_FOUND"
  | "APIFOX_NOT_AUTHENTICATED"
  | "APIFOX_PERMISSION_DENIED"
  | "PROJECT_NOT_FOUND"
  | "ENDPOINT_NOT_FOUND"
  | "VALIDATION_ERROR"
  | "CONFIRMATION_REQUIRED"
  | "COMMAND_TIMEOUT"
  | "COMMAND_FAILED"
  | "INVALID_CLI_OUTPUT"
  | "INTERNAL_ERROR";

export interface McpErrorResponse {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
  };
}

export class McpToolError extends Error {
  public readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "McpToolError";
    this.code = code;
  }

  toResponse(): McpErrorResponse {
    return {
      success: false,
      error: {
        code: this.code,
        message: this.message,
      },
    };
  }
}

export class ConfigError extends McpToolError {
  constructor(code: ErrorCode, message: string) {
    super(code, message);
    this.name = "ConfigError";
  }
}

export class CliError extends McpToolError {
  constructor(code: ErrorCode, message: string) {
    super(code, message);
    this.name = "CliError";
  }
}

export function sanitizeErrorMessage(message: string): string {
  // Remove any potential token or sensitive data from error messages
  return message
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer [REDACTED]")
    .replace(/token[=:\s]+[A-Za-z0-9._\-]+/gi, "token=[REDACTED]")
    .replace(/--with-token\s+[A-Za-z0-9._\-]+/gi, "--with-token [REDACTED]")
    .replace(/cookie[=:\s]+[^\s;]+/gi, "cookie=[REDACTED]");
}

export function toErrorResponse(err: unknown): McpErrorResponse {
  if (err instanceof McpToolError) {
    return err.toResponse();
  }
  const message = err instanceof Error ? err.message : String(err);
  return {
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: sanitizeErrorMessage(message),
    },
  };
}
