import Anthropic from '@anthropic-ai/sdk';
import type { ActionPlan, SensitiveData } from '../types.js';
import { SYSTEM_PROMPT, buildUserPrompt, extractAvailableFields } from './prompts.js';

const DEFAULT_MODEL = 'claude-sonnet-4-20250514';

export interface PlannerOptions {
  apiKey?: string;
  model?: string;
}

export class TaskPlanner {
  private client: Anthropic;
  private model: string;

  constructor(options: PlannerOptions = {}) {
    this.client = new Anthropic({
      apiKey: options.apiKey
    });
    this.model = options.model ?? DEFAULT_MODEL;
  }

  /**
   * Generate an action plan for the given task
   */
  async plan(
    task: string,
    pageState: string,
    sensitiveData: SensitiveData
  ): Promise<ActionPlan> {
    const availableFields = extractAvailableFields(sensitiveData);
    const userPrompt = buildUserPrompt(task, pageState, availableFields);

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: userPrompt
        }
      ]
    });

    // Extract text content from response
    const textContent = response.content.find(block => block.type === 'text');
    if (!textContent || textContent.type !== 'text') {
      throw new Error('No text response from Claude');
    }

    // Parse the JSON response
    const planJson = this.extractJson(textContent.text);
    const plan = JSON.parse(planJson) as ActionPlan;

    // Validate the plan
    this.validatePlan(plan, availableFields);

    return plan;
  }

  /**
   * Extract JSON from potentially wrapped response
   */
  private extractJson(text: string): string {
    // Try to find JSON object in the response
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return jsonMatch[0];
    }
    throw new Error('No valid JSON found in response');
  }

  /**
   * Validate that the plan is well-formed
   */
  private validatePlan(plan: ActionPlan, availableFields: string[]): void {
    if (!plan.summary || typeof plan.summary !== 'string') {
      throw new Error('Plan must have a summary');
    }

    if (!Array.isArray(plan.actions)) {
      throw new Error('Plan must have an actions array');
    }

    const validTypes = ['click', 'fill', 'select', 'navigate', 'wait', 'snapshot'];

    for (const action of plan.actions) {
      if (!validTypes.includes(action.type)) {
        throw new Error(`Invalid action type: ${action.type}`);
      }

      if (!action.description || typeof action.description !== 'string') {
        throw new Error('Each action must have a description');
      }

      // Validate sensitive data references exist
      if (action.sensitiveDataRef) {
        if (!availableFields.includes(action.sensitiveDataRef)) {
          throw new Error(`Sensitive data reference "${action.sensitiveDataRef}" not found in available fields`);
        }
      }
    }

    // Validate sensitiveFieldsUsed
    if (plan.involvesSensitiveData && (!plan.sensitiveFieldsUsed || plan.sensitiveFieldsUsed.length === 0)) {
      // Auto-populate from actions
      plan.sensitiveFieldsUsed = plan.actions
        .filter(a => a.sensitiveDataRef)
        .map(a => a.sensitiveDataRef!);
    }
  }
}

/**
 * Create a simple page state description when no snapshot is available
 */
export function createInitialPageState(url: string): string {
  return `Page URL: ${url}

No snapshot available yet. The browser will navigate to this URL first.
Please create a plan assuming a typical page structure for this type of site.`;
}
