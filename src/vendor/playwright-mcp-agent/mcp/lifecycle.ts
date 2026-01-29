import type { MCPConfig } from '../types.js';

/**
 * Build CLI arguments for the Playwright MCP server
 *
 * @param config - MCP configuration options
 * @param storageStatePath - Path to the storage state temp file
 * @returns Array of CLI arguments
 */
export function buildMCPArgs(
  config: MCPConfig = {},
  storageStatePath?: string
): string[] {
  const args: string[] = [];

  // Add storage state path if provided
  if (storageStatePath) {
    args.push('--storage-state', storageStatePath);
  }

  // Add browser type (default: chromium)
  if (config.browser && config.browser !== 'chromium') {
    args.push('--browser', config.browser);
  }

  // Add headless flag if enabled
  if (config.headless) {
    args.push('--headless');
  }

  // Add any additional custom arguments
  if (config.additionalArgs?.length) {
    args.push(...config.additionalArgs);
  }

  return args;
}

/**
 * Get the MCP server command and arguments
 *
 * @param config - MCP configuration options
 * @param storageStatePath - Path to the storage state temp file
 * @returns Command and arguments for spawning the MCP server
 */
export function getMCPCommand(
  config: MCPConfig = {},
  storageStatePath?: string
): { command: string; args: string[] } {
  const mcpArgs = buildMCPArgs(config, storageStatePath);

  return {
    command: 'npx',
    args: ['@playwright/mcp@latest', ...mcpArgs],
  };
}

