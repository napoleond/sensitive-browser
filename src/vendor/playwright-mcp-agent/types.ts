import type { CoreMessage, ToolCallPart, ToolResultPart } from 'ai';

/**
 * Playwright storage state format for session persistence
 * @see https://playwright.dev/docs/api/class-browsercontext#browser-context-storage-state
 */
export interface PlaywrightStorageState {
  cookies?: Array<{
    name: string;
    value: string;
    domain: string;
    path: string;
    expires: number;
    httpOnly: boolean;
    secure: boolean;
    sameSite: 'Strict' | 'Lax' | 'None';
  }>;
  origins?: Array<{
    origin: string;
    localStorage: Array<{
      name: string;
      value: string;
    }>;
  }>;
}

/**
 * LLM configuration options
 */
export interface LLMConfig {
  /** Model ID to use (default: 'grok-4') */
  model?: string;
  /** ATXP API key (default: process.env.ATXP_CONNECTION) */
  apiKey?: string;
  /** Base URL for the LLM provider (default: 'https://llm.atxp.ai/v1') */
  baseUrl?: string;
}

/**
 * MCP server configuration options
 */
export interface MCPConfig {
  /** Browser type to use (default: 'chromium') */
  browser?: 'chromium' | 'firefox' | 'webkit';
  /** Run browser in headless mode (default: false) */
  headless?: boolean;
  /** Additional CLI arguments for the Playwright MCP server */
  additionalArgs?: string[];
}

/**
 * A single step in the agent execution
 */
export interface AgentStep {
  /** Tool calls made in this step */
  toolCalls: ToolCallPart[];
  /** Tool results from this step */
  toolResults: ToolResultPart[];
  /** Text response if any */
  text?: string;
}

/**
 * Result of agent execution
 */
export interface ExecuteAgentResult {
  /** Whether the execution completed successfully */
  success: boolean;
  /** Final text response from the agent */
  text: string;
  /** All steps taken during execution */
  steps: AgentStep[];
  /** Token usage statistics */
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  /** Error message if execution failed */
  error?: string;
}

/**
 * Callback for step completion
 */
export type OnStepFinishCallback = (step: AgentStep, stepIndex: number) => void | Promise<void>;

/**
 * Options for executeAgent
 */
export interface ExecuteAgentOptions {
  /** The task prompt for the agent to execute */
  prompt: string;
  /** Context data to inject into the system prompt */
  data?: Record<string, unknown>;
  /** Playwright storage state for session persistence */
  sessionState?: PlaywrightStorageState;
  /** LLM configuration */
  llm?: LLMConfig;
  /** MCP server configuration */
  mcp?: MCPConfig;
  /** Maximum number of tool call iterations (default: 25) */
  maxSteps?: number;
  /** Callback invoked after each step completes */
  onStepFinish?: OnStepFinishCallback;
  /** System prompt override (optional, uses default if not provided) */
  systemPrompt?: string;
}

