export interface StorageProvider {
  put(key: string, buffer: Buffer, mimeType: string): Promise<string>;
  get(path: string): Promise<Buffer>;
  delete(path: string): Promise<void>;
}
