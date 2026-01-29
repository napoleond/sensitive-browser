/**
 * Base error class for all agent-related errors
 */
export class AgentError extends Error {
  constructor(message: string, public readonly cause?: Error) {
    super(message);
    this.name = 'AgentError';
    if (cause) {
      this.stack = `${this.stack}\nCaused by: ${cause.stack}`;
    }
  }
}

/**
 * Error thrown when MCP server connection fails
 */
export class MCPConnectionError extends AgentError {
  constructor(message: string, cause?: Error) {
    super(message, cause);
    this.name = 'MCPConnectionError';
  }
}

/**
 * Error thrown when LLM provider fails
 */
export class LLMError extends AgentError {
  constructor(message: string, cause?: Error) {
    super(message, cause);
    this.name = 'LLMError';
  }
}

/**
 * Error thrown when session state handling fails
 */
export class SessionStateError extends AgentError {
  constructor(message: string, cause?: Error) {
    super(message, cause);
    this.name = 'SessionStateError';
  }
}

/**
 * Error thrown when agent execution times out
 */
export class AgentTimeoutError extends AgentError {
  constructor(message: string, cause?: Error) {
    super(message, cause);
    this.name = 'AgentTimeoutError';
  }
}

