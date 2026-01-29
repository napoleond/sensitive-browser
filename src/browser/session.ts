import { readFile, writeFile, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import type { StorageState } from '../types.js';

/**
 * Load Playwright storage state from a JSON file
 */
export async function loadState(filePath: string): Promise<StorageState | null> {
  try {
    await access(filePath, constants.R_OK);
    const content = await readFile(filePath, 'utf-8');
    const state = JSON.parse(content) as StorageState;

    // Validate basic structure
    if (!state.cookies) {
      state.cookies = [];
    }
    if (!state.origins) {
      state.origins = [];
    }

    return state;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      // File doesn't exist, return null for fresh session
      return null;
    }
    throw new Error(`Failed to load state from ${filePath}: ${error}`);
  }
}

/**
 * Save Playwright storage state to a JSON file
 */
export async function saveState(state: StorageState, filePath: string): Promise<void> {
  try {
    const content = JSON.stringify(state, null, 2);
    await writeFile(filePath, content, 'utf-8');
  } catch (error) {
    throw new Error(`Failed to save state to ${filePath}: ${error}`);
  }
}

/**
 * Create an empty storage state
 */
export function createEmptyState(): StorageState {
  return {
    cookies: [],
    origins: []
  };
}

/**
 * Merge two storage states (new state takes precedence)
 */
export function mergeStates(base: StorageState, update: StorageState): StorageState {
  const cookieMap = new Map<string, typeof base.cookies[0]>();

  // Add base cookies
  for (const cookie of base.cookies) {
    const key = `${cookie.domain}:${cookie.path}:${cookie.name}`;
    cookieMap.set(key, cookie);
  }

  // Override with update cookies
  for (const cookie of update.cookies) {
    const key = `${cookie.domain}:${cookie.path}:${cookie.name}`;
    cookieMap.set(key, cookie);
  }

  // Merge origins/localStorage
  const originMap = new Map<string, typeof base.origins[0]>();

  for (const origin of base.origins) {
    originMap.set(origin.origin, { ...origin });
  }

  for (const origin of update.origins) {
    const existing = originMap.get(origin.origin);
    if (existing) {
      // Merge localStorage entries
      const storageMap = new Map<string, string>();
      for (const entry of existing.localStorage) {
        storageMap.set(entry.name, entry.value);
      }
      for (const entry of origin.localStorage) {
        storageMap.set(entry.name, entry.value);
      }
      existing.localStorage = Array.from(storageMap.entries()).map(([name, value]) => ({ name, value }));
    } else {
      originMap.set(origin.origin, { ...origin });
    }
  }

  return {
    cookies: Array.from(cookieMap.values()),
    origins: Array.from(originMap.values())
  };
}
