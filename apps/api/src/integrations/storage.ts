import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env, isProduction } from '../config/env.js';
import { logger } from '../config/logger.js';

export interface StoredObjectResult {
  provider: 'r2' | 's3' | 'local_dev';
  storageKey: string;
}

class StorageService {
  private s3Client: S3Client | null = null;
  private provider: 'r2' | 's3' | 'local_dev' = 'local_dev';

  constructor() {
    const hasS3Creds = Boolean(
      env.OBJECT_STORAGE_ACCESS_KEY &&
        env.OBJECT_STORAGE_SECRET_KEY &&
        env.OBJECT_STORAGE_BUCKET,
    );

    if (env.OBJECT_STORAGE_PROVIDER === 'local') {
      this.provider = 'local_dev';
      return;
    }

    if (hasS3Creds && (env.OBJECT_STORAGE_PROVIDER === 'auto' || env.OBJECT_STORAGE_PROVIDER === 'r2' || env.OBJECT_STORAGE_PROVIDER === 's3')) {
      this.provider = env.OBJECT_STORAGE_PROVIDER === 'r2' || env.OBJECT_STORAGE_ENDPOINT.includes('r2.cloudflarestorage.com') ? 'r2' : 's3';
      this.s3Client = new S3Client({
        region: env.OBJECT_STORAGE_REGION || 'auto',
        endpoint: env.OBJECT_STORAGE_ENDPOINT || undefined,
        credentials: {
          accessKeyId: env.OBJECT_STORAGE_ACCESS_KEY,
          secretAccessKey: env.OBJECT_STORAGE_SECRET_KEY,
        },
        forcePathStyle: Boolean(env.OBJECT_STORAGE_ENDPOINT && !env.OBJECT_STORAGE_ENDPOINT.includes('amazonaws.com')),
      });
      logger.info('Configured private S3-compatible object storage', { provider: this.provider });
    } else {
      if (isProduction) {
        logger.warn('S3/R2 object storage credentials missing in production; falling back to local ephemeral storage.');
      }
      this.provider = 'local_dev';
    }
  }

  private buildKey(userId: string, originalFilename: string): string {
    const safeExt = originalFilename.toLowerCase().endsWith('.pdf') ? '.pdf' : '.bin';
    const randomId = crypto.randomUUID();
    return `users/${userId}/reports/${randomId}${safeExt}`;
  }

  private getLocalPath(storageKey: string): string {
    const base = path.resolve(env.LOCAL_STORAGE_DIR);
    const resolved = path.resolve(base, storageKey);
    if (!resolved.startsWith(base)) {
      throw new Error('Invalid storage key path traversal attempt');
    }
    return resolved;
  }

  async putPrivatePdf(userId: string, buffer: Buffer, originalFilename: string): Promise<StoredObjectResult> {
    const storageKey = this.buildKey(userId, originalFilename);

    if (this.s3Client) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: env.OBJECT_STORAGE_BUCKET,
          Key: storageKey,
          Body: buffer,
          ContentType: 'application/pdf',
          ServerSideEncryption: this.provider === 's3' ? 'AES256' : undefined,
        }),
      );
      return { provider: this.provider, storageKey };
    }

    const filePath = this.getLocalPath(storageKey);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer, { mode: 0o600 });
    return { provider: 'local_dev', storageKey };
  }

  async getBuffer(storageProvider: string, storageKey: string): Promise<Buffer> {
    if (this.s3Client && (storageProvider === 's3' || storageProvider === 'r2')) {
      const result = await this.s3Client.send(
        new GetObjectCommand({
          Bucket: env.OBJECT_STORAGE_BUCKET,
          Key: storageKey,
        }),
      );
      if (!result.Body) {
        throw new Error('Empty storage object body');
      }
      const chunks: Uint8Array[] = [];
      for await (const chunk of result.Body as AsyncIterable<Uint8Array>) {
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    }

    const filePath = this.getLocalPath(storageKey);
    return fs.readFile(filePath);
  }

  async getSignedDownloadUrl(storageProvider: string, storageKey: string): Promise<string | null> {
    if (this.s3Client && (storageProvider === 's3' || storageProvider === 'r2')) {
      return getSignedUrl(
        this.s3Client,
        new GetObjectCommand({
          Bucket: env.OBJECT_STORAGE_BUCKET,
          Key: storageKey,
        }),
        { expiresIn: env.OBJECT_STORAGE_SIGNED_URL_TTL_SECONDS },
      );
    }
    return null;
  }

  async deleteObject(storageProvider: string, storageKey: string): Promise<void> {
    if (storageProvider === 'synthetic_seed') return;
    if (this.s3Client && (storageProvider === 's3' || storageProvider === 'r2')) {
      await this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: env.OBJECT_STORAGE_BUCKET,
          Key: storageKey,
        }),
      );
      return;
    }

    try {
      const filePath = this.getLocalPath(storageKey);
      await fs.unlink(filePath);
    } catch {
      // Ignore missing local file during cleanup
    }
  }
}

export const storageService = new StorageService();
