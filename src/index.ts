#!/usr/bin/env node

import { Command } from 'commander';
import { readFile, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import type { CLIOptions, SensitiveData } from './types.js';
import { loadState } from './browser/session.js';
import { executeAgent } from './vendor/playwright-mcp-agent/index.js';

const program = new Command();

program
  .name('sensitive-browser')
  .description('CLI tool for executing sensitive browser actions with human review')
  .version('0.1.0')
  .argument('<task>', 'The task to perform (e.g., "log in with credentials")')
  .option('-s, --state <path>', 'Path to Playwright storage state JSON file')
  .option('-d, --sensitive-data <path>', 'Path to sensitive data JSON file')
  .option('-u, --url <url>', 'Target URL to navigate to')
  .option('-o, --output <path>', 'Output path for updated state (defaults to --state)')
  .action(async (task: string, options: CLIOptions) => {
    try {
      await run(task, options);
    } catch (error) {
      console.error('Error:', error instanceof Error ? error.message : error);
      process.exit(1);
    }
  });

async function run(task: string, options: CLIOptions): Promise<void> {
  // Validate inputs
  if (!options.sensitiveData) {
    throw new Error('--sensitive-data is required');
  }

  // Require ATXP_CONNECTION for LLM access
  if (!process.env.ATXP_CONNECTION) {
    throw new Error('ATXP_CONNECTION environment variable is required for LLM access');
  }

  // Check sensitive data file exists
  try {
    await access(options.sensitiveData, constants.R_OK);
  } catch {
    throw new Error(`Sensitive data file not found: ${options.sensitiveData}`);
  }

  // Load sensitive data
  const sensitiveDataContent = await readFile(options.sensitiveData, 'utf-8');
  let sensitiveData: SensitiveData;
  try {
    sensitiveData = JSON.parse(sensitiveDataContent);
  } catch {
    throw new Error('Invalid JSON in sensitive data file');
  }

  // Check if state file exists (optional)
  if (options.state) {
    try {
      await access(options.state, constants.R_OK);
    } catch {
      console.log(`Note: State file not found, will create fresh session`);
    }
  }

  // Execute the task using the local playwright-mcp-agent
  // - Loads existing Playwright session state if provided
  // - Passes user prompt and context data (url, sensitiveData) to the agent
  const sessionState = options.state ? await loadState(options.state) : undefined;
  const result = await executeAgent({
    prompt: task,
    data: {
      url: options.url ?? null,
      sensitiveData,
    },
    sessionState: sessionState ?? undefined,
    mcp: {
      headless: true,
    },
    // Reasonable cap; adjust if needed
    maxSteps: 25,
  });

  // Display minimal result summary
  if (result.success) {
    console.log('Success');
    if (result.text) {
      console.log(result.text);
    }
  } else {
    console.error('Failed');
    if (result.error) {
      console.error(result.error);
    }
    process.exit(1);
  }
}

program.parse();
