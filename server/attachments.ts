/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Secure local disk storage for PDF payment receipts & BIR email confirmations.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSIONS: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.eml': 'message/rfc822',
  '.msg': 'application/vnd.ms-outlook',
  '.txt': 'text/plain; charset=utf-8',
};

export function getAttachmentsDir(): string {
  const base = process.env.RJSP_BIR_DATA_DIR
    ? path.resolve(process.env.RJSP_BIR_DATA_DIR)
    : path.resolve(process.cwd(), 'data');
  return path.join(base, 'attachments');
}

export function validateAttachmentUpload(
  originalFilename: string,
  base64Data: string
): { safeName: string; ext: string; mimeType: string; buffer: Buffer } | { error: string } {
  const cleanName = path.basename(String(originalFilename || '').trim()).replace(/[\r\n\0]/g, '_');
  if (!cleanName) return { error: 'Filename is required.' };

  const ext = path.extname(cleanName).toLowerCase();
  const mimeType = ALLOWED_EXTENSIONS[ext];
  if (!mimeType) {
    return {
      error: 'Unsupported file type. Allowed: PDF, PNG, JPG, EML, MSG, or TXT.',
    };
  }

  const stripped = String(base64Data || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!stripped) return { error: 'Attachment file content is empty.' };

  const buffer = Buffer.from(stripped, 'base64');
  if (buffer.length === 0) return { error: 'Attachment file content is invalid.' };
  if (buffer.length > MAX_ATTACHMENT_BYTES) {
    return { error: 'Attachment exceeds the 10 MB size limit.' };
  }

  return { safeName: cleanName.slice(0, 180), ext, mimeType, buffer };
}

export function saveAttachmentBuffer(ext: string, buffer: Buffer): string {
  const dir = getAttachmentsDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const storageName = `att_${crypto.randomUUID()}${ext}`;
  const target = path.resolve(dir, storageName);
  if (!target.startsWith(dir + path.sep)) {
    throw new Error('Invalid attachment path.');
  }
  fs.writeFileSync(target, buffer);
  return storageName;
}

export function readAttachmentBuffer(storageName: string): Buffer | null {
  const dir = getAttachmentsDir();
  const safeBase = path.basename(storageName);
  const target = path.resolve(dir, safeBase);
  if (!target.startsWith(dir + path.sep) || !fs.existsSync(target)) {
    return null;
  }
  return fs.readFileSync(target);
}

export function attachmentFileExists(storageName: string): boolean {
  const dir = getAttachmentsDir();
  const safeBase = path.basename(storageName);
  const target = path.resolve(dir, safeBase);
  return target.startsWith(dir + path.sep) && fs.existsSync(target);
}

export function deleteAttachmentFile(storageName: string): boolean {
  const dir = getAttachmentsDir();
  const safeBase = path.basename(storageName);
  const target = path.resolve(dir, safeBase);
  if (target.startsWith(dir + path.sep) && fs.existsSync(target)) {
    try {
      fs.unlinkSync(target);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
