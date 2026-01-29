import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LLMConfig } from '../types.js';
import { LLMError } from '../errors.js';

/**
 * Default ATXP LLM Gateway base URL
 */
const DEFAULT_BASE_URL = 'https://llm.atxp.ai/v1';

/**
 * Default model to use
 */
const DEFAULT_MODEL = 'grok-4';

/**
 * Create an ATXP LLM provider using the OpenAI-compatible interface
 *
 * @param config - LLM configuration options
 * @returns Configured model instance
 */
export function createATXPProvider(config: LLMConfig = {}) {
  const apiKey = config.apiKey ?? process.env.ATXP_CONNECTION;

  if (!apiKey) {
    throw new LLMError(
      'ATXP API key is required. Set ATXP_CONNECTION environment variable or pass llm.apiKey option.'
    );
  }

  const baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
  const modelId = config.model ?? DEFAULT_MODEL;

  const provider = createOpenAICompatible({
    name: 'atxp',
    baseURL: baseUrl,
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });

  return provider.chatModel(modelId);
}

/**
 * Get the model ID being used
 */
export function getModelId(config: LLMConfig = {}): string {
  return config.model ?? DEFAULT_MODEL;
}

