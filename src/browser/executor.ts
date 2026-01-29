import { spawn, exec } from 'node:child_process';
import { promisify } from 'node:util';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import type { BrowserAction, ActionResult, ExecutionResult, SensitiveData, StorageState } from '../types.js';
import { loadState, saveState, createEmptyState } from './session.js';

const execAsync = promisify(exec);

/**
 * Check if agent-browser CLI is available
 */
export async function isAgentBrowserAvailable(): Promise<boolean> {
  try {
    await execAsync('which agent-browser');
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolve a sensitive data reference to its actual value
 * e.g., "credentials.password" -> actual password value
 */
export function resolveSensitiveRef(ref: string, sensitiveData: SensitiveData): string | undefined {
  const parts = ref.split('.');
  let current: unknown = sensitiveData;

  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }

  return typeof current === 'string' ? current : undefined;
}

/**
 * Execute actions using Playwright directly
 */
export async function executeWithPlaywright(
  actions: BrowserAction[],
  sensitiveData: SensitiveData,
  options: {
    statePath?: string;
    outputPath?: string;
    url?: string;
    headless?: boolean;
  }
): Promise<ExecutionResult> {
  const results: ActionResult[] = [];
  let browser: Browser | undefined;
  let context: BrowserContext | undefined;
  let page: Page | undefined;

  try {
    // Load existing state if provided
    let state: StorageState | null = null;
    if (options.statePath) {
      state = await loadState(options.statePath);
    }

    // Launch browser
    browser = await chromium.launch({
      headless: options.headless ?? false
    });

    // Create context with state
    context = await browser.newContext({
      storageState: state ?? undefined
    });

    page = await context.newPage();

    // Navigate to URL if provided
    if (options.url) {
      await page.goto(options.url, { waitUntil: 'domcontentloaded' });
    }

    // Execute each action
    for (const action of actions) {
      const result = await executePlaywrightAction(page, action, sensitiveData);
      results.push(result);

      if (!result.success) {
        // Stop on first failure
        break;
      }
    }

    // Save updated state
    const outputPath = options.outputPath ?? options.statePath;
    if (outputPath && context) {
      const newState = await context.storageState() as StorageState;
      await saveState(newState, outputPath);
    }

    const allSuccess = results.every(r => r.success);
    return {
      success: allSuccess,
      actionResults: results,
      finalUrl: page?.url()
    };
  } catch (error) {
    return {
      success: false,
      actionResults: results,
      error: String(error)
    };
  } finally {
    await page?.close();
    await context?.close();
    await browser?.close();
  }
}

/**
 * Execute a single action using Playwright
 */
async function executePlaywrightAction(
  page: Page,
  action: BrowserAction,
  sensitiveData: SensitiveData
): Promise<ActionResult> {
  try {
    // Resolve the value (either direct or from sensitive data)
    let value = action.value;
    if (action.sensitiveDataRef) {
      value = resolveSensitiveRef(action.sensitiveDataRef, sensitiveData);
      if (value === undefined) {
        return {
          success: false,
          action,
          error: `Could not resolve sensitive data reference: ${action.sensitiveDataRef}`
        };
      }
    }

    switch (action.type) {
      case 'click':
        if (!action.target) {
          return { success: false, action, error: 'Click action requires a target' };
        }
        await page.click(action.target);
        break;

      case 'fill':
        if (!action.target) {
          return { success: false, action, error: 'Fill action requires a target' };
        }
        if (value === undefined) {
          return { success: false, action, error: 'Fill action requires a value' };
        }
        await page.fill(action.target, value);
        break;

      case 'select':
        if (!action.target) {
          return { success: false, action, error: 'Select action requires a target' };
        }
        if (value === undefined) {
          return { success: false, action, error: 'Select action requires a value' };
        }
        await page.selectOption(action.target, value);
        break;

      case 'navigate':
        if (!value) {
          return { success: false, action, error: 'Navigate action requires a URL value' };
        }
        await page.goto(value, { waitUntil: 'domcontentloaded' });
        break;

      case 'wait':
        const waitTime = value ? parseInt(value, 10) : 1000;
        await page.waitForTimeout(waitTime);
        break;

      case 'snapshot':
        // No-op for Playwright, just capture current state
        break;

      default:
        return { success: false, action, error: `Unknown action type: ${action.type}` };
    }

    return { success: true, action };
  } catch (error) {
    return {
      success: false,
      action,
      error: String(error)
    };
  }
}

/**
 * Execute actions using agent-browser CLI
 */
export async function executeWithAgentBrowser(
  actions: BrowserAction[],
  sensitiveData: SensitiveData,
  options: {
    statePath?: string;
    outputPath?: string;
    url?: string;
    headless?: boolean;
    sessionName?: string;
  }
): Promise<ExecutionResult> {
  const results: ActionResult[] = [];
  const sessionName = options.sessionName ?? `sensitive-browser-${Date.now()}`;

  try {
    // Load state if provided
    if (options.statePath) {
      await runAgentBrowser(['--session', sessionName, 'state', 'load', options.statePath]);
    }

    // Navigate to URL if provided
    if (options.url) {
      await runAgentBrowser(['--session', sessionName, 'open', options.url]);
    }

    // Execute each action
    for (const action of actions) {
      const result = await executeAgentBrowserAction(sessionName, action, sensitiveData);
      results.push(result);

      if (!result.success) {
        break;
      }
    }

    // Save updated state
    const outputPath = options.outputPath ?? options.statePath;
    if (outputPath) {
      await runAgentBrowser(['--session', sessionName, 'state', 'save', outputPath]);
    }

    // Get final URL
    let finalUrl: string | undefined;
    try {
      const urlResult = await runAgentBrowser(['--session', sessionName, 'get', 'url']);
      finalUrl = urlResult.trim();
    } catch {
      // Ignore URL fetch errors
    }

    const allSuccess = results.every(r => r.success);
    return {
      success: allSuccess,
      actionResults: results,
      finalUrl
    };
  } catch (error) {
    return {
      success: false,
      actionResults: results,
      error: String(error)
    };
  }
}

/**
 * Execute a single action using agent-browser
 */
async function executeAgentBrowserAction(
  sessionName: string,
  action: BrowserAction,
  sensitiveData: SensitiveData
): Promise<ActionResult> {
  try {
    // Resolve the value
    let value = action.value;
    if (action.sensitiveDataRef) {
      value = resolveSensitiveRef(action.sensitiveDataRef, sensitiveData);
      if (value === undefined) {
        return {
          success: false,
          action,
          error: `Could not resolve sensitive data reference: ${action.sensitiveDataRef}`
        };
      }
    }

    const baseArgs = ['--session', sessionName];

    switch (action.type) {
      case 'click':
        if (!action.target) {
          return { success: false, action, error: 'Click action requires a target' };
        }
        await runAgentBrowser([...baseArgs, 'click', action.target]);
        break;

      case 'fill':
        if (!action.target) {
          return { success: false, action, error: 'Fill action requires a target' };
        }
        if (value === undefined) {
          return { success: false, action, error: 'Fill action requires a value' };
        }
        await runAgentBrowser([...baseArgs, 'fill', action.target, value]);
        break;

      case 'select':
        if (!action.target) {
          return { success: false, action, error: 'Select action requires a target' };
        }
        if (value === undefined) {
          return { success: false, action, error: 'Select action requires a value' };
        }
        await runAgentBrowser([...baseArgs, 'select', action.target, value]);
        break;

      case 'navigate':
        if (!value) {
          return { success: false, action, error: 'Navigate action requires a URL value' };
        }
        await runAgentBrowser([...baseArgs, 'open', value]);
        break;

      case 'wait':
        const waitTime = value ? parseInt(value, 10) : 1000;
        await new Promise(resolve => setTimeout(resolve, waitTime));
        break;

      case 'snapshot':
        const output = await runAgentBrowser([...baseArgs, 'snapshot']);
        return { success: true, action, output };

      default:
        return { success: false, action, error: `Unknown action type: ${action.type}` };
    }

    return { success: true, action };
  } catch (error) {
    return {
      success: false,
      action,
      error: String(error)
    };
  }
}

/**
 * Run agent-browser CLI command
 */
async function runAgentBrowser(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn('agent-browser', args, {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(`agent-browser exited with code ${code}: ${stderr}`));
      }
    });

    proc.on('error', (error) => {
      reject(error);
    });
  });
}

/**
 * Get page snapshot using agent-browser
 */
export async function getSnapshot(sessionName: string): Promise<string> {
  const available = await isAgentBrowserAvailable();
  if (!available) {
    throw new Error('agent-browser is not available');
  }
  return runAgentBrowser(['--session', sessionName, 'snapshot']);
}
