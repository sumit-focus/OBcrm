// Virus scan abstraction. Pluggable backends:
//
//   VIRUS_SCAN_PROVIDER=clamav     — uses ClamAV daemon at CLAMAV_HOST:CLAMAV_PORT
//   VIRUS_SCAN_PROVIDER=virustotal — uses VirusTotal v3 API with VT_API_KEY
//   VIRUS_SCAN_PROVIDER=disabled   — every file is treated as clean (NOT recommended in prod)
//   <unset>                        — same as 'disabled' but logs a warning at scan time
//
// Both backends operate against an S3 object key. ClamAV streams the bytes from
// S3; VirusTotal submits a public URL or pulls the file as bytes.
//
// On scan completion the result is one of: 'clean' | 'infected' | 'error' | 'skipped'.

const structuredLogger = require('../observability/structuredLogger');
const sentry = require('../observability/sentry');
const s3 = require('./s3Client');

let net = null;

const provider = () => String(process.env.VIRUS_SCAN_PROVIDER || '').trim().toLowerCase();

const scanWithClamav = async ({ Key }) => {
  if (!net) net = require('node:net');
  const host = process.env.CLAMAV_HOST || '127.0.0.1';
  const port = Number(process.env.CLAMAV_PORT || 3310);
  const timeoutMs = Number(process.env.CLAMAV_TIMEOUT_MS || 30000);

  if (!s3.isReady()) {
    return { status: 'skipped', reason: 's3_not_configured' };
  }

  // Pull the object as a stream from S3 and pipe it through INSTREAM to clamd.
  // (We avoid loading the whole file into memory.)
  const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
  const client = new S3Client({ region: process.env.AWS_REGION });
  const obj = await client.send(
    new GetObjectCommand({ Bucket: process.env.STORAGE_S3_BUCKET, Key })
  );
  const bodyStream = obj.Body;

  return await new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port });
    let response = '';
    let resolved = false;
    const timer = setTimeout(() => {
      if (resolved) return;
      resolved = true;
      sock.destroy();
      reject(new Error('clamav_timeout'));
    }, timeoutMs);

    sock.write('zINSTREAM\0');

    bodyStream.on('data', (chunk) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(chunk.length, 0);
      sock.write(len);
      sock.write(chunk);
    });
    bodyStream.on('end', () => {
      const terminator = Buffer.alloc(4);
      terminator.writeUInt32BE(0, 0);
      sock.write(terminator);
    });
    bodyStream.on('error', (error) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timer);
      sock.destroy();
      reject(error);
    });

    sock.on('data', (chunk) => {
      response += chunk.toString('utf8');
    });
    sock.on('end', () => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timer);
      const trimmed = response.replace(/\0+$/, '').trim();
      if (/: OK\b/i.test(trimmed)) resolve({ status: 'clean', raw: trimmed });
      else if (/FOUND\b/i.test(trimmed)) resolve({ status: 'infected', raw: trimmed });
      else resolve({ status: 'error', raw: trimmed });
    });
    sock.on('error', (error) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timer);
      reject(error);
    });
  });
};

const scanWithVirusTotal = async ({ Key }) => {
  const apiKey = process.env.VT_API_KEY;
  if (!apiKey) return { status: 'skipped', reason: 'vt_api_key_missing' };

  // VirusTotal API requires raw file upload for files <= 32 MB. We download the
  // object once, hash it, and submit. (For files > 32 MB, VT issues a special
  // upload URL; that path is omitted here for simplicity.)
  const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
  const client = new S3Client({ region: process.env.AWS_REGION });
  const obj = await client.send(
    new GetObjectCommand({ Bucket: process.env.STORAGE_S3_BUCKET, Key })
  );
  const buffer = Buffer.concat(await streamToChunks(obj.Body));

  const formData = new FormData();
  formData.append('file', new Blob([buffer]), Key.split('/').pop() || 'file');
  const response = await fetch('https://www.virustotal.com/api/v3/files', {
    method: 'POST',
    headers: { 'x-apikey': apiKey },
    body: formData,
  });
  if (!response.ok) {
    return { status: 'error', raw: `vt_status_${response.status}` };
  }
  const result = await response.json();
  // VT returns an analysis ID; the actual verdict requires polling.
  // For production, queue a follow-up job to poll the analysis. Here we mark
  // the file as 'pending' so the upload flow can decide whether to release it.
  return {
    status: 'pending',
    analysisId: result?.data?.id || null,
    raw: result,
  };
};

const streamToChunks = async (stream) => {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return chunks;
};

const scanObject = async ({ Key }) => {
  const p = provider();
  if (!p || p === 'disabled') {
    if (!p) {
      structuredLogger.warn({ msg: 'virus_scan_disabled_default', key: Key });
    }
    return { status: 'skipped', reason: p === 'disabled' ? 'disabled' : 'unconfigured' };
  }

  try {
    if (p === 'clamav') {
      return await scanWithClamav({ Key });
    }
    if (p === 'virustotal') {
      return await scanWithVirusTotal({ Key });
    }
    return { status: 'skipped', reason: `unknown_provider_${p}` };
  } catch (error) {
    structuredLogger.error({ msg: 'virus_scan_error', provider: p, key: Key, error: { message: error.message, stack: error.stack } });
    sentry.captureException(error, { module: 'storage.virusScan', extras: { Key, provider: p } });
    return { status: 'error', raw: error.message };
  }
};

module.exports = {
  provider,
  scanObject,
};
