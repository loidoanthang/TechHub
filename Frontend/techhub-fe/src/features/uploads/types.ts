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
  REVIEW_MEDIA: 5 * 1024 * 1024, // 5 MB for images
  REVIEW_VIDEO: 20 * 1024 * 1024, // 20 MB for mp4 video clips
  RETURN_PROOF: 5 * 1024 * 1024, // 5 MB
} as const;

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
] as const;

export interface MediaValidationOptions {
  allowVideo?: boolean;
  maxVideoSize?: number;
}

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
    ((ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type) ||
      (ALLOWED_VIDEO_TYPES as readonly string[]).includes(file.type))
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
    case "mp4":
      return "video/mp4";
    case "heic":
    case "heif":
      return "image/heic";
    default:
      return file.type || "application/octet-stream";
  }
}

export function isVideoMimeType(mimeType: string): boolean {
  return (ALLOWED_VIDEO_TYPES as readonly string[]).includes(mimeType);
}

export function isVideoFile(file: File): boolean {
  return isVideoMimeType(normalizeMimeType(file));
}

export function isVideoUrl(url: string): boolean {
  const cleanUrl = url.split("?")[0].split("#")[0].toLowerCase();
  return cleanUrl.endsWith(".mp4");
}

/**
 * Validates an image (or optional MP4 video) before calling the presign endpoint.
 * Returns an error message, or null when the file is acceptable.
 */
export function validateImageFile(
  file: File,
  maxSize: number,
  options?: MediaValidationOptions
): string | null {
  const normalizedType = normalizeMimeType(file);
  const allowVideo = Boolean(options?.allowVideo);

  if (allowVideo && isVideoMimeType(normalizedType)) {
    const maxVideoSize = options?.maxVideoSize ?? UPLOAD_LIMITS.REVIEW_VIDEO;
    if (file.size > maxVideoSize) {
      const maxMb = Math.round((maxVideoSize / (1024 * 1024)) * 10) / 10;
      return `Dung lượng video vượt quá giới hạn ${maxMb} MB.`;
    }
    return null;
  }

  if (normalizedType === "image/heic" || normalizedType === "image/heif") {
    return "Định dạng HEIC không được hỗ trợ. Vui lòng chọn JPG, PNG hoặc WEBP.";
  }

  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(normalizedType)) {
    return allowVideo
      ? "Định dạng không được hỗ trợ. Vui lòng chọn JPG, PNG, WEBP hoặc MP4."
      : "Định dạng ảnh không được hỗ trợ. Vui lòng chọn JPG, PNG hoặc WEBP.";
  }

  if (file.size > maxSize) {
    const maxMb = Math.round((maxSize / (1024 * 1024)) * 10) / 10;
    return `Dung lượng ảnh vượt quá giới hạn ${maxMb} MB.`;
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
    case "video/mp4":
      // ISO Base Media File Format signature: 'ftyp' at byte offset 4..7
      return (
        bytes.length >= 8 &&
        bytes[4] === 0x66 &&
        bytes[5] === 0x74 &&
        bytes[6] === 0x79 &&
        bytes[7] === 0x70
      );
    default:
      return false;
  }
}

/**
 * Validates the file header magic bytes against the normalized media MIME type.
 * Returns an error message, or null when the signature is valid.
 */
export async function validateFileMagicBytes(
  file: File,
  options?: MediaValidationOptions
): Promise<string | null> {
  const normalizedType = normalizeMimeType(file);
  const allowVideo = Boolean(options?.allowVideo);
  const isAllowedImage = (ALLOWED_IMAGE_TYPES as readonly string[]).includes(normalizedType);
  const isAllowedVideo = allowVideo && isVideoMimeType(normalizedType);

  if (!isAllowedImage && !isAllowedVideo) {
    return allowVideo
      ? "Định dạng không được hỗ trợ. Vui lòng chọn JPG, PNG, WEBP hoặc MP4."
      : "Định dạng ảnh không được hỗ trợ. Vui lòng chọn JPG, PNG hoặc WEBP.";
  }

  try {
    const buffer = await file.slice(0, 12).arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (!matchesMagicBytes(bytes, normalizedType)) {
      return allowVideo
        ? "Chữ ký tệp không hợp lệ. Nội dung không khớp JPG, PNG, WEBP hoặc MP4."
        : "Chữ ký ảnh không hợp lệ. Nội dung tệp không khớp JPG, PNG hoặc WEBP.";
    }
    return null;
  } catch {
    return "Không thể đọc chữ ký tệp để kiểm tra.";
  }
}
