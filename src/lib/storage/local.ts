import fs from "fs/promises";
import path from "path";
import { env } from "@/lib/env";
import type { StorageProvider } from "./types";

export class LocalStorageProvider implements StorageProvider {
  private root: string;

  constructor() {
    // Resolve relative to the process CWD so it stays outside /public
    this.root = path.resolve(process.cwd(), env.STORAGE_LOCAL_PATH);
  }

  private async ensureDir(): Promise<void> {
    await fs.mkdir(this.root, { recursive: true });
  }

  async put(key: string, buffer: Buffer, _mimeType: string): Promise<string> {
    await this.ensureDir();
    const filePath = path.join(this.root, key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer);
    return key;
  }

  async get(storagePath: string): Promise<Buffer> {
    const filePath = path.join(this.root, storagePath);
    // Guard against path traversal
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(path.resolve(this.root))) {
      throw new Error("Invalid storage path");
    }
    return fs.readFile(resolved);
  }

  async delete(storagePath: string): Promise<void> {
    const filePath = path.join(this.root, storagePath);
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(path.resolve(this.root))) {
      throw new Error("Invalid storage path");
    }
    await fs.unlink(resolved).catch(() => {});
  }
}
