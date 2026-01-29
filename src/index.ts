#!/usr/bin/env node

import { Command } from 'commander';
import { readFile, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { TaskPlanner, createInitialPageState } from './llm/planner.js';
import { executeWithPlaywright, executeWithAgentBrowser, isAgentBrowserAvailable } from './browser/executor.js';
import { requestReview, displayProgress, displayResult } from './review/terminal.js';
import type { CLIOptions, SensitiveData } from './types.js';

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
  .option('--headless', 'Run browser in headless mode', false)
  .option('--approve', 'Auto-approve without human review', false)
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

  // Determine page state for planning
  let pageState: string;
  if (options.url) {
    pageState = createInitialPageState(options.url);
  } else if (options.state) {
    // Try to extract URL from state or use a generic message
    pageState = 'Using existing browser session from state file. Plan based on the task description.';
  } else {
    throw new Error('Either --url or --state is required');
  }

  console.log('Planning actions...');

  // Generate action plan using Claude
  const planner = new TaskPlanner();
  const plan = await planner.plan(task, pageState, sensitiveData);

  // Request human review
  const approved = await requestReview(plan, options.approve);
  if (!approved) {
    process.exit(0);
  }

  // Check which browser executor to use
  const useAgentBrowser = await isAgentBrowserAvailable();

  console.log(`Executing with ${useAgentBrowser ? 'agent-browser' : 'Playwright'}...`);

  // Display progress for each action
  for (let i = 0; i < plan.actions.length; i++) {
    displayProgress(i, plan.actions.length, plan.actions[i].description);
  }

  // Execute the plan
  const executorOptions = {
    statePath: options.state,
    outputPath: options.output ?? options.state,
    url: options.url,
    headless: options.headless
  };

  const result = useAgentBrowser
    ? await executeWithAgentBrowser(plan.actions, sensitiveData, executorOptions)
    : await executeWithPlaywright(plan.actions, sensitiveData, executorOptions);

  // Display result
  displayResult(result.success, result.error);

  if (result.finalUrl) {
    console.log(`Final URL: ${result.finalUrl}`);
  }

  if (executorOptions.outputPath) {
    console.log(`State saved to: ${executorOptions.outputPath}`);
  }

  if (!result.success) {
    // Show which action failed
    const failedResult = result.actionResults.find(r => !r.success);
    if (failedResult) {
      console.error(`Failed action: ${failedResult.action.description}`);
      if (failedResult.error) {
        console.error(`Error: ${failedResult.error}`);
      }
    }
    process.exit(1);
  }
}

program.parse();
