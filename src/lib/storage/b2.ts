import "server-only";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { checkUpload, KIND_RULES, type MediaKind } from "@/lib/storage/rules";

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variable d'environnement manquante: ${name}`);
  return v;
}

let client: S3Client | null = null;

export function b2Client(): S3Client {
  if (client) return client;
  const endpoint = requireEnv("B2_ENDPOINT");
  const region = process.env.B2_REGION || "us-west-004";
  const accessKeyId = requireEnv("B2_ACCESS_KEY_ID");
  const secretAccessKey = requireEnv("B2_SECRET_ACCESS_KEY");
  client = new S3Client({
    region,
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
  });
  return client;
}

export function b2Bucket(): string {
  return requireEnv("B2_BUCKET");
}

export class StorageError extends Error {}

export type UploadedObject = {
  key: string;
  size: number;
  contentType: string;
};

const CONTENT_TYPE: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
};

/**
 * Upload a file for a user to B2. Key is organized by tenant: tenants/{userId}/{kindFolder}/{random}.{ext}
 */
export async function uploadForUserB2(
  userId: string,
  kind: MediaKind,
  file: File,
): Promise<UploadedObject | { error: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(kind, file.name, file.type, bytes);
  if (!check.ok) return { error: check.error };

  const rules = KIND_RULES[kind];
  const ext = check.format === "jpg" ? "jpg" : check.format;
  const rand = crypto.randomUUID().replace(/-/g, "");
  const key = `tenants/${userId}/${rules.folder}/${rand}.${ext}`;

  try {
    await b2Client().send(
      new PutObjectCommand({
        Bucket: b2Bucket(),
        Key: key,
        Body: Buffer.from(bytes),
        ContentType: CONTENT_TYPE[check.format] || "application/octet-stream",
      }),
    );
  } catch (e) {
    console.error("[b2] upload failed", e);
    throw new StorageError("Échec de l'envoi du fichier.");
  }

  return { key, size: bytes.length, contentType: CONTENT_TYPE[check.format] || "application/octet-stream" };
}

export async function deleteObjectB2(key: string): Promise<void> {
  if (!key || key.includes("..")) return;
  try {
    await b2Client().send(new DeleteObjectCommand({ Bucket: b2Bucket(), Key: key }));
  } catch (e) {
    console.error("[b2] delete failed", e);
  }
}

export async function presignGetObjectB2(key: string, expiresInSeconds = 3600): Promise<string> {
  const cmd = new GetObjectCommand({ Bucket: b2Bucket(), Key: key });
  return getSignedUrl(b2Client(), cmd, { expiresIn: expiresInSeconds });
}
