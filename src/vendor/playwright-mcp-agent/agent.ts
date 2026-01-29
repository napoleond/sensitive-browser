import { generateText, type CoreTool, type ToolCallPart, type ToolResultPart } from 'ai';
import { jsonSchema } from 'ai';
import type {
  ExecuteAgentOptions,
  ExecuteAgentResult,
  AgentStep,
} from './types.js';
import { AgentError, LLMError } from './errors.js';
import { prepareSessionState } from './mcp/session-state.js';
import { createMCPClient, type MCPClientWrapper } from './mcp/client.js';
import { createATXPProvider } from './llm/provider.js';
import { buildSystemPrompt } from './llm/prompt.js';

/**
 * Default maximum number of tool call iterations
 */
const DEFAULT_MAX_STEPS = 25;

/**
 * Execute a browser automation task using the Playwright MCP server and LLM
 *
 * @param options - Execution options including prompt, config, and callbacks
 * @returns Result containing success status, text response, steps, and usage
 *
 * @example
 * ```typescript
 * const result = await executeAgent({
 *   prompt: 'Navigate to example.com and click the login button',
 *   mcp: { headless: true },
 * });
 * console.log(result.text);
 * ```
 */
export async function executeAgent(
  options: ExecuteAgentOptions
): Promise<ExecuteAgentResult> {
  const {
    prompt,
    data = {},
    sessionState,
    llm = {},
    mcp = {},
    maxSteps = DEFAULT_MAX_STEPS,
    onStepFinish,
    systemPrompt: customSystemPrompt,
  } = options;

  // Track resources for cleanup
  let mcpClient: MCPClientWrapper | undefined;
  let sessionCleanup: (() => Promise<void>) | undefined;

  // Track execution state
  const steps: AgentStep[] = [];
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;

  try {
    // 1. Prepare session state (write to temp file if provided)
    const sessionResult = await prepareSessionState(sessionState);
    sessionCleanup = sessionResult.cleanup;

    // 2. Create and connect MCP client
    mcpClient = await createMCPClient(mcp, sessionResult.filePath);

    // 3. Get tools from MCP server
    const toolsResult = await mcpClient.client.listTools();

    // 4. Convert MCP tools to AI SDK format
    const tools: Record<string, CoreTool> = {};

    for (const tool of toolsResult.tools) {
      tools[tool.name] = {
        description: tool.description ?? '',
        parameters: jsonSchema(tool.inputSchema as Parameters<typeof jsonSchema>[0]),
        execute: async (args: Record<string, unknown>) => {
          const result = await mcpClient!.client.callTool({
            name: tool.name,
            arguments: args,
          });

          // Extract text content from MCP result
          if (Array.isArray(result.content)) {
            const textContent = result.content
              .filter((c): c is { type: 'text'; text: string } => c.type === 'text')
              .map((c) => c.text)
              .join('\n');
            return textContent || JSON.stringify(result.content);
          }

          return JSON.stringify(result.content);
        },
      };
    }

    // 5. Create LLM provider
    const model = createATXPProvider(llm);

    // 6. Build system prompt with context data
    const systemPrompt = buildSystemPrompt(customSystemPrompt, data);

    // 7. Execute with generateText and tool loop
    const result = await generateText({
      model,
      system: systemPrompt,
      prompt,
      tools,
      maxSteps,
      onStepFinish: async ({ toolCalls, toolResults, text, usage }) => {
        const step: AgentStep = {
          toolCalls: (toolCalls ?? []) as ToolCallPart[],
          toolResults: (toolResults ?? []) as ToolResultPart[],
          text: text ?? undefined,
        };

        steps.push(step);

        // Track token usage
        if (usage) {
          totalPromptTokens += usage.promptTokens;
          totalCompletionTokens += usage.completionTokens;
        }

        // Call user's callback if provided
        if (onStepFinish) {
          await onStepFinish(step, steps.length - 1);
        }
      },
    });

    // 8. Return successful result
    return {
      success: true,
      text: result.text,
      steps,
      usage: {
        promptTokens: totalPromptTokens,
        completionTokens: totalCompletionTokens,
        totalTokens: totalPromptTokens + totalCompletionTokens,
      },
    };
  } catch (error) {
    // Determine error type and message
    let errorMessage: string;

    if (error instanceof AgentError) {
      errorMessage = error.message;
    } else if (error instanceof Error) {
      errorMessage = error.message;
    } else {
      errorMessage = String(error);
    }

    return {
      success: false,
      text: '',
      steps,
      usage: {
        promptTokens: totalPromptTokens,
        completionTokens: totalCompletionTokens,
        totalTokens: totalPromptTokens + totalCompletionTokens,
      },
      error: errorMessage,
    };
  } finally {
    // Cleanup resources
    if (mcpClient) {
      await mcpClient.close();
    }
    if (sessionCleanup) {
      await sessionCleanup();
    }
  }
}

