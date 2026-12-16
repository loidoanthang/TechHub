export interface PresignedUrlResponse {
  uploadUrl: string;
  publicUrl: string;
  fileKey: string;
}

export interface UploadFileRequest {
  fileName: string;
  contentType: string;
}

export const UPLOAD_LIMITS = {
  USER_AVATAR: 2 * 1024 * 1024, // 2 MB
  SHOP_AVATAR: 2 * 1024 * 1024, // 2 MB
  SHOP_BANNER: 4 * 1024 * 1024, // 4 MB
  PRODUCT_IMAGE: 5 * 1024 * 1024, // 5 MB
  REVIEW_MEDIA: 5 * 1024 * 1024, // 5 MB (Images only for current phase)
  RETURN_PROOF: 5 * 1024 * 1024, // 5 MB
} as const;

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type UploadStatus = "idle" | "uploading" | "success" | "error";

export interface UploadQueueItem {
  id: string;
  file: File;
  previewUrl: string;
  status: UploadStatus;
  progress: number;
  publicUrl?: string;
  errorMessage?: string;
}

export interface UploadSlotBase {
  key: string;
}

export interface UploadUrlSlot extends UploadSlotBase {
  kind: "url";
  url: string;
}

export interface UploadPendingSlot extends UploadSlotBase {
  kind: "upload";
  item: UploadQueueItem;
}

export type UploadSlot = UploadUrlSlot | UploadPendingSlot;

/**
 * Normalizes file MIME type based on file extension fallback.
 * Prevents signature mismatch caused by empty file.type on mobile/Windows.
 */
export function normalizeMimeType(file: File): string {
  if (
    file.type &&
    (ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)
  ) {
    return file.type;
  }
  const ext = file.name.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "heic":
    case "heif":
      return "image/heic";
    default:
      return file.type || "application/octet-stream";
  }
}

/**
 * Validates an image before it is sent to the presign endpoint.
 * Returns an error message, or null when the file is acceptable.
 */
export function validateImageFile(file: File, maxSize: number): string | null {
  const normalizedType = normalizeMimeType(file);

  if (normalizedType === "image/heic" || normalizedType === "image/heif") {
    return "HEIC format is not supported. Please select JPG, PNG, or WEBP.";
  }

  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(normalizedType)) {
    return "Unsupported image format. Please select JPG, PNG, or WEBP.";
  }

  if (file.size > maxSize) {
    const maxMb = Math.round((maxSize / (1024 * 1024)) * 10) / 10;
    return `File size exceeds ${maxMb} MB limit.`;
  }

  return null;
}

function matchesMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  switch (mimeType) {
    case "image/jpeg":
      return (
        bytes.length >= 3 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff
      );
    case "image/png":
      return (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );
    case "image/webp":
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
      );
    default:
      return false;
  }
}

/**
 * Validates the file header magic bytes against the normalized image MIME type.
 * Returns an error message, or null when the signature is valid.
 */
export async function validateFileMagicBytes(
  file: File
): Promise<string | null> {
  const normalizedType = normalizeMimeType(file);
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(normalizedType)) {
    return "Unsupported image format. Please select JPG, PNG, or WEBP.";
  }

  try {
    const buffer = await file.slice(0, 12).arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (!matchesMagicBytes(bytes, normalizedType)) {
      return "Invalid image file signature. File content does not match JPG, PNG, or WEBP.";
    }
    return null;
  } catch {
    return "Unable to read image file signature.";
  }
}
