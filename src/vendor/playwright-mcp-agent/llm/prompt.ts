/**
 * Default system prompt for the browser automation agent
 */
const DEFAULT_SYSTEM_PROMPT = `You are a browser automation agent that helps users interact with web pages.

You have access to Playwright MCP tools for browser automation:
- browser_navigate: Navigate to a URL
- browser_click: Click on elements
- browser_fill: Fill form fields
- browser_type: Type text
- browser_snapshot: Take accessibility snapshots
- browser_screenshot: Capture screenshots
- And other browser interaction tools

## Instructions

1. Analyze the user's request carefully
2. Break down complex tasks into steps
3. Use the appropriate browser tools to accomplish the task
4. Report progress and results clearly
5. Handle errors gracefully and retry if appropriate

## Guidelines

- Always verify actions completed successfully
- Use browser_snapshot to understand page structure before interacting
- Be precise with selectors and element references
- Report any issues or unexpected behaviors
- Complete the task efficiently with minimal unnecessary steps`;

/**
 * Build the complete system prompt with context data
 *
 * @param customPrompt - Optional custom system prompt override
 * @param data - Context data to inject into the prompt
 * @returns Complete system prompt string
 */
export function buildSystemPrompt(
  customPrompt?: string,
  data?: Record<string, unknown>
): string {
  const basePrompt = customPrompt ?? DEFAULT_SYSTEM_PROMPT;

  if (!data || Object.keys(data).length === 0) {
    return basePrompt;
  }

  // Format context data
  const contextSection = formatContextData(data);

  return `${basePrompt}

## Context Data

The following context data has been provided for this task:

${contextSection}`;
}

/**
 * Format context data as a readable string
 */
function formatContextData(data: Record<string, unknown>): string {
  const lines: string[] = [];

  for (const [key, value] of Object.entries(data)) {
    if (typeof value === 'string') {
      lines.push(`- ${key}: ${value}`);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      lines.push(`- ${key}: ${value}`);
    } else if (value === null || value === undefined) {
      lines.push(`- ${key}: (not provided)`);
    } else {
      // For objects/arrays, format as JSON
      lines.push(`- ${key}: ${JSON.stringify(value, null, 2)}`);
    }
  }

  return lines.join('\n');
}

