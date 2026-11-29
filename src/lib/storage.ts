import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { HttpError } from './http';

/**
 * Private file storage for photos and voice notes (never under /public).
 * STORAGE_DRIVER=local (default): files under STORAGE_DIR on the server's disk (fine for local development).
 * STORAGE_DRIVER=db: files stored in the database (Turso). No extra account; good for a small demo on a host whose disk is wiped.
 * STORAGE_DRIVER=s3: any S3-compatible bucket (Cloudflare R2, AWS S3, MinIO, Supabase Storage). Best for real volumes.
 */
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
const ROOT = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.STORAGE_DIR || 'storage');
const IMAGE = new Map([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/heic', 'heic'], ['image/heif', 'heif']]);
const AUDIO = new Map([['audio/webm', 'webm'], ['audio/ogg', 'ogg'], ['audio/mp4', 'm4a'], ['audio/mpeg', 'mp3'], ['audio/wav', 'wav'], ['audio/x-wav', 'wav'], ['audio/aac', 'aac'], ['audio/x-m4a', 'm4a']]);
const driver = () => (process.env.STORAGE_DRIVER || 'local').toLowerCase();
const useS3 = () => driver() === 's3';
const useDb = () => driver() === 'db';
const DB_MAX = () => Number(process.env.STORAGE_DB_MAX_MB || 8) * 1e6;

async function s3() {
  const { S3Client, PutObjectCommand, GetObjectCommand } = await import('@aws-sdk/client-s3');
  const client = new S3Client({
    region: process.env.S3_REGION || 'auto', endpoint: process.env.S3_ENDPOINT || undefined, forcePathStyle: !!process.env.S3_ENDPOINT,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID || '', secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '' }
  });
  return { client, PutObjectCommand, GetObjectCommand, bucket: process.env.S3_BUCKET || '' };
}

/** Pure validation, shared by both drivers (unit-tested). */
export function checkUpload(mimeRaw: string, size: number, kind: 'photos' | 'audio') {
  const mime = (mimeRaw || '').split(';')[0].toLowerCase();
  const ext = (kind === 'photos' ? IMAGE : AUDIO).get(mime);
  if (!ext) throw new HttpError(415, kind === 'photos' ? 'Use a JPG, PNG or WEBP photo.' : `Unsupported audio format (${mime || 'unknown'}).`);
  const max = kind === 'photos' ? 12e6 : 25e6;
  if (size > max) throw new HttpError(413, `File too large (max ${max / 1e6} MB).`);
  return { mime, ext };
}

export async function savePrivate(file: File, kind: 'photos' | 'audio') {
  const { mime, ext } = checkUpload(file.type, file.size, kind);
  const buf = Buffer.from(await file.arrayBuffer());
  const rel = path.posix.join(kind, new Date().toISOString().slice(0, 7), `${randomUUID()}.${ext}`);
  if (useDb()) {
    if (buf.length > DB_MAX()) throw new HttpError(413, `File too large for this demo (max ${DB_MAX() / 1e6} MB).`);
    await db.insert(schema.files).values({ key: rel, mime, size: buf.length, data: buf, createdAt: Date.now() });
  } else if (useS3()) {
    const { client, PutObjectCommand, bucket } = await s3();
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: rel, Body: buf, ContentType: mime }));
  } else {
    await mkdir(path.dirname(path.join(ROOT, rel)), { recursive: true });
    await writeFile(path.join(ROOT, rel), buf);
  }
  return { rel, mime, buf };
}

export async function readPrivate(rel: string) {
  if (rel.includes('..')) throw new HttpError(400, 'Bad path');
  if (useDb()) {
    const f = await db.query.files.findFirst({ where: eq(schema.files.key, rel) });
    if (!f) throw new HttpError(404, 'File not found.');
    return Buffer.from(f.data);
  }
  if (useS3()) {
    const { client, GetObjectCommand, bucket } = await s3();
    const out = await client.send(new GetObjectCommand({ Bucket: bucket, Key: rel }));
    return Buffer.from(await out.Body!.transformToByteArray());
  }
  const full = path.resolve(ROOT, rel);
  if (!full.startsWith(ROOT)) throw new HttpError(400, 'Bad path');
  return readFile(full);
}
