import { writeFile, unlink, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PlaywrightStorageState } from '../types.js';
import { SessionStateError } from '../errors.js';

/**
 * Result of preparing session state
 */
export interface SessionStateResult {
  /** Path to the temporary storage state file (undefined if no session state) */
  filePath?: string;
  /** Cleanup function to delete the temp file */
  cleanup: () => Promise<void>;
}

/**
 * Writes Playwright storage state to a temporary file for the --storage-state flag
 *
 * @param sessionState - The Playwright storage state to write
 * @returns Path to the temp file and cleanup function
 */
export async function prepareSessionState(
  sessionState?: PlaywrightStorageState
): Promise<SessionStateResult> {
  if (!sessionState) {
    return {
      filePath: undefined,
      cleanup: async () => {},
    };
  }

  let tempDir: string | undefined;
  let filePath: string | undefined;

  try {
    // Create a unique temp directory
    tempDir = await mkdtemp(join(tmpdir(), 'playwright-mcp-'));
    filePath = join(tempDir, 'storage-state.json');

    // Write the storage state
    await writeFile(filePath, JSON.stringify(sessionState, null, 2), 'utf-8');

    return {
      filePath,
      cleanup: async () => {
        if (filePath) {
          try {
            await unlink(filePath);
          } catch {
            // Ignore errors during cleanup
          }
        }
        if (tempDir) {
          try {
            const { rm } = await import('node:fs/promises');
            await rm(tempDir, { recursive: true, force: true });
          } catch {
            // Ignore errors during cleanup
          }
        }
      },
    };
  } catch (error) {
    // Cleanup on error
    if (filePath) {
      try {
        await unlink(filePath);
      } catch {
        // Ignore
      }
    }
    throw new SessionStateError(
      'Failed to write session state to temp file',
      error instanceof Error ? error : undefined
    );
  }
}

