import { env } from "@/lib/env";
import { LocalStorageProvider } from "./local";
import type { StorageProvider } from "./types";

let _provider: StorageProvider | null = null;

export function getStorage(): StorageProvider {
  if (!_provider) {
    if (env.STORAGE_PROVIDER === "local") {
      _provider = new LocalStorageProvider();
    } else {
      // S3StorageProvider is Phase 2; surface a clear error if misconfigured
      throw new Error(
        `Storage provider "${env.STORAGE_PROVIDER}" is not implemented yet. ` +
          `Set STORAGE_PROVIDER=local for Phase 1.`,
      );
    }
  }
  return _provider;
}

export type { StorageProvider };
