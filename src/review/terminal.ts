import { createInterface } from 'node:readline';
import type { ActionPlan, BrowserAction } from '../types.js';

/**
 * Format an action for display, hiding sensitive data values
 */
function formatAction(action: BrowserAction, index: number): string {
  const parts: string[] = [];
  parts.push(`  ${index + 1}. [${action.type.toUpperCase()}] ${action.description}`);

  if (action.target) {
    parts.push(`     Target: ${action.target}`);
  }

  if (action.sensitiveDataRef) {
    parts.push(`     Using: <${action.sensitiveDataRef}> (sensitive)`);
  } else if (action.value) {
    // Only show non-sensitive values
    parts.push(`     Value: ${action.value}`);
  }

  return parts.join('\n');
}

/**
 * Display the action plan for human review
 */
function displayPlan(plan: ActionPlan): void {
  console.log('\n' + '='.repeat(60));
  console.log('ACTION PLAN REVIEW');
  console.log('='.repeat(60));
  console.log(`\nSummary: ${plan.summary}\n`);

  if (plan.involvesSensitiveData) {
    console.log('⚠️  This plan involves SENSITIVE DATA:');
    for (const field of plan.sensitiveFieldsUsed) {
      console.log(`   - ${field}`);
    }
    console.log('');
  }

  console.log('Actions to execute:');
  console.log('-'.repeat(40));

  for (let i = 0; i < plan.actions.length; i++) {
    console.log(formatAction(plan.actions[i], i));
    if (i < plan.actions.length - 1) {
      console.log('');
    }
  }

  console.log('\n' + '='.repeat(60));
}

/**
 * Prompt the user for approval
 */
async function promptApproval(): Promise<boolean> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    rl.question('\nDo you approve this action plan? [y/N] ', (answer) => {
      rl.close();
      const normalized = answer.trim().toLowerCase();
      resolve(normalized === 'y' || normalized === 'yes');
    });
  });
}

/**
 * Request human review of an action plan
 * Returns true if approved, false if rejected
 */
export async function requestReview(plan: ActionPlan, autoApprove: boolean = false): Promise<boolean> {
  displayPlan(plan);

  if (autoApprove) {
    console.log('\n✓ Auto-approved (--approve flag set)\n');
    return true;
  }

  const approved = await promptApproval();

  if (approved) {
    console.log('\n✓ Plan approved. Executing...\n');
  } else {
    console.log('\n✗ Plan rejected. No actions will be taken.\n');
  }

  return approved;
}

/**
 * Display execution progress
 */
export function displayProgress(actionIndex: number, total: number, description: string): void {
  console.log(`[${actionIndex + 1}/${total}] ${description}`);
}

/**
 * Display execution result
 */
export function displayResult(success: boolean, message?: string): void {
  if (success) {
    console.log(`\n✓ Execution completed successfully`);
  } else {
    console.log(`\n✗ Execution failed`);
  }
  if (message) {
    console.log(`  ${message}`);
  }
}
