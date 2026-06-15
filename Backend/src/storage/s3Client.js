// S3 client + presigned URL helpers. Lazy-loads the AWS SDK so the application
// boots without it; activates when AWS credentials and the bucket are
// configured.
//
// Configuration env vars:
//   STORAGE_BACKEND                  — 's3' to enable. Anything else disables uploads.
//   AWS_REGION                       — required (e.g. ap-south-1)
//   STORAGE_S3_BUCKET                — bucket name (required)
//   STORAGE_S3_PUBLIC_HOST           — optional CDN/CloudFront host for download URLs
//   STORAGE_S3_KMS_KEY_ID            — optional, enables SSE-KMS
//   STORAGE_SIGNED_URL_TTL_SECONDS   — default 900 (15 min) for upload, 600 for download
//   AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY — used if no IAM role available
//   STORAGE_ALLOWED_MIME_PREFIXES    — comma-separated allow-list of content type prefixes
//                                      (default: 'image/,application/pdf,application/vnd')
//   STORAGE_MAX_UPLOAD_BYTES         — default 25 * 1024 * 1024 (25 MB)

const path = require('node:path');
const crypto = require('node:crypto');

let s3SDK = null;
let presigner = null;
const tryLoad = () => {
  if (s3SDK !== null) return;
  try {
    s3SDK = require('@aws-sdk/client-s3');
    presigner = require('@aws-sdk/s3-request-presigner');
  } catch (error) {
    s3SDK = false;
    presigner = false;
  }
};

const isS3Configured = () =>
  String(process.env.STORAGE_BACKEND || '').toLowerCase() === 's3' &&
  Boolean(process.env.AWS_REGION) &&
  Boolean(process.env.STORAGE_S3_BUCKET);

const isReady = () => {
  tryLoad();
  return Boolean(s3SDK && presigner) && isS3Configured();
};

let clientInstance = null;
const getClient = () => {
  if (!isReady()) return null;
  if (clientInstance) return clientInstance;
  clientInstance = new s3SDK.S3Client({
    region: process.env.AWS_REGION,
    // SDK auto-discovers IAM role credentials in production; explicit env-var creds
    // also work for local development.
  });
  return clientInstance;
};

const DEFAULT_ALLOWED_PREFIXES = ['image/', 'application/pdf', 'application/vnd'];
const getAllowedPrefixes = () => {
  const raw = String(process.env.STORAGE_ALLOWED_MIME_PREFIXES || '').trim();
  if (!raw) return DEFAULT_ALLOWED_PREFIXES;
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
};

const getMaxUploadBytes = () => {
  const raw = Number(process.env.STORAGE_MAX_UPLOAD_BYTES || 25 * 1024 * 1024);
  return Number.isFinite(raw) && raw > 0 ? raw : 25 * 1024 * 1024;
};

const sanitizeFilename = (name = '') => {
  const base = path
    .basename(String(name || 'file'))
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^[._-]+/, '')
    .slice(0, 200);
  return base || 'file';
};

const buildObjectKey = ({ scope, ownerId, filename }) => {
  const today = new Date().toISOString().slice(0, 10);
  const random = crypto.randomBytes(6).toString('hex');
  return [
    String(scope || 'misc').replace(/[^a-zA-Z0-9_-]/g, '_'),
    String(ownerId || 'shared'),
    today,
    `${random}_${sanitizeFilename(filename)}`,
  ].join('/');
};

const validateUploadIntent = ({ contentType, contentLength }) => {
  const errors = [];
  const ct = String(contentType || '').toLowerCase();
  if (!ct) errors.push('contentType is required');
  const allowed = getAllowedPrefixes();
  if (ct && !allowed.some((prefix) => ct.startsWith(prefix))) {
    errors.push(`contentType ${ct} is not allowed`);
  }
  const size = Number(contentLength || 0);
  if (!Number.isFinite(size) || size <= 0) errors.push('contentLength is required');
  if (size > getMaxUploadBytes()) errors.push(`file exceeds ${getMaxUploadBytes()} bytes`);
  return errors;
};

const presignUpload = async ({ scope, ownerId, filename, contentType, contentLength, metadata = {} }) => {
  if (!isReady()) {
    throw new Error('Storage not configured: set STORAGE_BACKEND=s3 plus AWS_REGION and STORAGE_S3_BUCKET');
  }
  const issues = validateUploadIntent({ contentType, contentLength });
  if (issues.length) {
    const error = new Error(`Upload rejected: ${issues.join('; ')}`);
    error.statusCode = 400;
    throw error;
  }
  const Key = buildObjectKey({ scope, ownerId, filename });
  const ttl = Number(process.env.STORAGE_SIGNED_URL_TTL_SECONDS || 900);
  const Bucket = process.env.STORAGE_S3_BUCKET;

  const putCmd = new s3SDK.PutObjectCommand({
    Bucket,
    Key,
    ContentType: contentType,
    ContentLength: Number(contentLength),
    ServerSideEncryption: process.env.STORAGE_S3_KMS_KEY_ID ? 'aws:kms' : 'AES256',
    SSEKMSKeyId: process.env.STORAGE_S3_KMS_KEY_ID || undefined,
    Metadata: Object.fromEntries(
      Object.entries(metadata)
        .filter(([, v]) => v != null)
        .map(([k, v]) => [String(k).toLowerCase().slice(0, 64), String(v).slice(0, 256)])
    ),
  });
  const uploadUrl = await presigner.getSignedUrl(getClient(), putCmd, { expiresIn: ttl });

  return { Key, Bucket, uploadUrl, ttl };
};

const presignDownload = async (Key, { ttlSeconds, downloadFilename } = {}) => {
  if (!isReady()) {
    throw new Error('Storage not configured');
  }
  const ttl = Number(ttlSeconds || process.env.STORAGE_SIGNED_URL_DOWNLOAD_TTL_SECONDS || 600);
  const cmd = new s3SDK.GetObjectCommand({
    Bucket: process.env.STORAGE_S3_BUCKET,
    Key,
    ResponseContentDisposition: downloadFilename
      ? `attachment; filename="${sanitizeFilename(downloadFilename)}"`
      : undefined,
  });
  return presigner.getSignedUrl(getClient(), cmd, { expiresIn: ttl });
};

const headObject = async (Key) => {
  if (!isReady()) return null;
  try {
    const out = await getClient().send(
      new s3SDK.HeadObjectCommand({
        Bucket: process.env.STORAGE_S3_BUCKET,
        Key,
      })
    );
    return {
      contentType: out.ContentType,
      contentLength: out.ContentLength,
      etag: out.ETag,
      metadata: out.Metadata || {},
    };
  } catch (error) {
    if (error?.$metadata?.httpStatusCode === 404) return null;
    throw error;
  }
};

const deleteObject = async (Key) => {
  if (!isReady() || !Key) return false;
  await getClient().send(
    new s3SDK.DeleteObjectCommand({
      Bucket: process.env.STORAGE_S3_BUCKET,
      Key,
    })
  );
  return true;
};

const tagObject = async (Key, tags = {}) => {
  if (!isReady() || !Key) return false;
  await getClient().send(
    new s3SDK.PutObjectTaggingCommand({
      Bucket: process.env.STORAGE_S3_BUCKET,
      Key,
      Tagging: {
        TagSet: Object.entries(tags).map(([k, v]) => ({ Key: String(k), Value: String(v) })),
      },
    })
  );
  return true;
};

module.exports = {
  isReady,
  presignUpload,
  presignDownload,
  headObject,
  deleteObject,
  tagObject,
  buildObjectKey,
  validateUploadIntent,
  sanitizeFilename,
};
