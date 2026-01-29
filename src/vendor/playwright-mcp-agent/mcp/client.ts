import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { MCPConfig } from '../types.js';
import { MCPConnectionError } from '../errors.js';
import { getMCPCommand } from './lifecycle.js';

/**
 * MCP client wrapper with cleanup functionality
 */
export interface MCPClientWrapper {
  /** The MCP client instance */
  client: Client;
  /** The stdio transport */
  transport: StdioClientTransport;
  /** Cleanup function to close the client and transport */
  close: () => Promise<void>;
}

/**
 * Create and connect an MCP client to the Playwright MCP server
 *
 * @param config - MCP configuration options
 * @param storageStatePath - Path to the storage state temp file
 * @returns Connected MCP client wrapper
 */
export async function createMCPClient(
  config: MCPConfig = {},
  storageStatePath?: string
): Promise<MCPClientWrapper> {
  const { command, args } = getMCPCommand(config, storageStatePath);

  let transport: StdioClientTransport | undefined;
  let client: Client | undefined;

  try {
    // Create stdio transport that spawns the MCP server
    transport = new StdioClientTransport({
      command,
      args,
    });

    // Create MCP client
    client = new Client({
      name: 'playwright-mcp-agent',
      version: '0.1.0',
    });

    // Connect to the server
    await client.connect(transport);

    const wrapper: MCPClientWrapper = {
      client,
      transport,
      close: async () => {
        try {
          await client?.close();
        } catch {
          // Ignore close errors
        }
        try {
          await transport?.close();
        } catch {
          // Ignore close errors
        }
      },
    };

    return wrapper;
  } catch (error) {
    // Cleanup on connection error
    if (client) {
      try {
        await client.close();
      } catch {
        // Ignore
      }
    }
    if (transport) {
      try {
        await transport.close();
      } catch {
        // Ignore
      }
    }

    throw new MCPConnectionError(
      `Failed to connect to Playwright MCP server: ${error instanceof Error ? error.message : String(error)}`,
      error instanceof Error ? error : undefined
    );
  }
}

/**
 * Convert MCP tools to AI SDK tool format
 */
export async function getMCPTools(client: Client): Promise<Record<string, unknown>> {
  const toolsResult = await client.listTools();

  const tools: Record<string, unknown> = {};

  for (const tool of toolsResult.tools) {
    tools[tool.name] = {
      description: tool.description,
      parameters: tool.inputSchema,
      execute: async (args: Record<string, unknown>) => {
        const result = await client.callTool({
          name: tool.name,
          arguments: args,
        });
        return result.content;
      },
    };
  }

  return tools;
}

