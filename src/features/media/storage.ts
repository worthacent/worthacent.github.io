import "server-only";
import { GridFSBucket, type Db } from "mongodb";

/**
 * Where media bytes are kept (decision A, D-080). The rest of the app talks
 * only to this interface, so moving to a dedicated image provider later means
 * one new implementation and a copy job, not changes across the app.
 *
 * Keys are random and never derived from file names or user input.
 */
export interface MediaStorage {
  readonly provider: "gridfs";
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  /** The whole file (processed images are at most 1 MB), or null when it does not exist. */
  get(key: string): Promise<{ data: Buffer; contentType: string } | null>;
  /** Removes every stored copy of the key. Removing a missing key is not an error. */
  remove(key: string): Promise<void>;
}

export const MEDIA_BUCKET = "media_files";

/** MongoDB GridFS in the existing database: backed up with it, no new account or paid service. */
export class GridFsMediaStorage implements MediaStorage {
  readonly provider = "gridfs" as const;
  private readonly bucket: GridFSBucket;

  constructor(db: Db) {
    this.bucket = new GridFSBucket(db, { bucketName: MEDIA_BUCKET });
  }

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const upload = this.bucket.openUploadStream(key, { metadata: { contentType } });
      upload.once("finish", () => resolve());
      upload.once("error", reject);
      upload.end(data);
    });
  }

  async get(key: string): Promise<{ data: Buffer; contentType: string } | null> {
    const [file] = await this.bucket.find({ filename: key }).sort({ uploadDate: -1 }).limit(1).toArray();
    if (!file) return null;
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const stream = this.bucket.openDownloadStream(file._id);
      stream.on("data", (c: Buffer) => chunks.push(c));
      stream.once("end", () => resolve());
      stream.once("error", reject);
    });
    const contentType = typeof file.metadata?.contentType === "string" ? file.metadata.contentType : "application/octet-stream";
    return { data: Buffer.concat(chunks), contentType };
  }

  async remove(key: string): Promise<void> {
    const files = await this.bucket.find({ filename: key }, { projection: { _id: 1 } }).toArray();
    for (const f of files) {
      try {
        await this.bucket.delete(f._id);
      } catch {
        // Already removed by a concurrent call.
      }
    }
  }
}

export function getMediaStorage(db: Db): MediaStorage {
  return new GridFsMediaStorage(db);
}

export function variantKey(key: string, variant: "full" | "thumb"): string {
  return `${key}/${variant}.webp`;
}
