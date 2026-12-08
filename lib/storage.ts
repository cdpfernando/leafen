import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { type StorageConfig, storageConfig } from "./r2-env.ts";

/** Upload and read URLs live one hour (AC 32, AC 45). */
export const SIGNED_URL_SECONDS = 3600;

/** A refusal or failure of the bucket; the caller keeps its rows (AC 19, AC 34). */
export class StorageError extends Error {}

/**
 * The storage boundary: the only module that talks to R2, or to the substitute of the gates
 * through the same S3 client (doors 1, 4, 5).
 */
export type Storage = {
  signUpload(key: string, contentType: string): Promise<string>;
  signRead(key: string): Promise<string>;
  /** The object's size, or undefined when there is no object at `key`. */
  size(key: string): Promise<number | undefined>;
  read(key: string): Promise<Uint8Array | undefined>;
  write(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** Deletes the keys; throws `StorageError` when any one is not deleted. */
  remove(keys: string[]): Promise<void>;
  /** Deletes every object under `prefix`; throws `StorageError` when any one is not deleted. */
  removePrefix(prefix: string): Promise<void>;
};

const PAGE = 1000;

function statusOf(error: unknown): number | undefined {
  return (error as { $metadata?: { httpStatusCode?: number } }).$metadata
    ?.httpStatusCode;
}

export function s3Client(config: StorageConfig): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    // A checksum in a presigned URL would be the empty body's: the browser's PUT would fail it.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

export function s3Storage(config: StorageConfig): Storage {
  const client = s3Client(config);
  const Bucket = config.bucket;

  async function remove(keys: string[]): Promise<void> {
    for (let start = 0; start < keys.length; start += PAGE) {
      const slice = keys.slice(start, start + PAGE);
      let result: { Errors?: unknown[] };
      try {
        result = await client.send(
          new DeleteObjectsCommand({
            Bucket,
            Delete: { Objects: slice.map((Key) => ({ Key })), Quiet: true },
          }),
        );
      } catch (error) {
        throw new StorageError("delete failed", { cause: error });
      }
      if (result.Errors && result.Errors.length > 0)
        throw new StorageError(`${result.Errors.length} objects not deleted`);
    }
  }

  return {
    signUpload: (key, contentType) =>
      getSignedUrl(
        client,
        new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }),
        // The presigner leaves Content-Type out of the signature unless told: without it a PUT of
        // any type would pass (AC 7).
        {
          expiresIn: SIGNED_URL_SECONDS,
          signableHeaders: new Set(["content-type"]),
        },
      ),
    signRead: (key) =>
      getSignedUrl(client, new GetObjectCommand({ Bucket, Key: key }), {
        expiresIn: SIGNED_URL_SECONDS,
      }),
    async size(key) {
      try {
        const head = await client.send(
          new HeadObjectCommand({ Bucket, Key: key }),
        );
        return head.ContentLength ?? 0;
      } catch (error) {
        if (statusOf(error) === 404) return undefined;
        throw error;
      }
    },
    async read(key) {
      try {
        const object = await client.send(
          new GetObjectCommand({ Bucket, Key: key }),
        );
        return object.Body
          ? await object.Body.transformToByteArray()
          : new Uint8Array();
      } catch (error) {
        if (statusOf(error) === 404) return undefined;
        throw error;
      }
    },
    async write(key, bytes, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key: key,
          Body: bytes,
          ContentType: contentType,
        }),
      );
    },
    remove,
    async removePrefix(prefix) {
      const keys: string[] = [];
      let ContinuationToken: string | undefined;
      try {
        do {
          const page = await client.send(
            new ListObjectsV2Command({
              Bucket,
              Prefix: prefix,
              ContinuationToken,
            }),
          );
          for (const object of page.Contents ?? [])
            if (object.Key) keys.push(object.Key);
          ContinuationToken = page.IsTruncated
            ? page.NextContinuationToken
            : undefined;
        } while (ContinuationToken);
      } catch (error) {
        throw new StorageError("list failed", { cause: error });
      }
      await remove(keys);
    },
  };
}

type Shared = { storage?: Storage };
const shared = globalThis as typeof globalThis & { __leafenStorage?: Shared };

/** The app's storage, from the R2 variables of the environment. */
export function getStorage(): Storage {
  shared.__leafenStorage ??= {};
  const holder = shared.__leafenStorage;
  holder.storage ??= s3Storage(storageConfig(process.env));
  return holder.storage;
}

/** Door 2: everything of a job lives under its prefix, and no key carries a name or an e-mail. */
export function jobPrefix(photographerId: string, jobId: string): string {
  return `photographers/${photographerId}/jobs/${jobId}/`;
}

export function originalKey(
  photographerId: string,
  jobId: string,
  photoId: string,
): string {
  return `${jobPrefix(photographerId, jobId)}photos/${photoId}/original`;
}

export function previewKey(
  photographerId: string,
  jobId: string,
  photoId: string,
): string {
  return `${jobPrefix(photographerId, jobId)}photos/${photoId}/preview.jpg`;
}
