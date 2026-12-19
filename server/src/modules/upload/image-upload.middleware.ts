import type { NextFunction, Request, Response } from "express";
import multer from "multer";

const acceptedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    callback(null, acceptedMimeTypes.has(file.mimetype));
  },
});

export const getImageMimeTypeFromBuffer = (
  buffer: Buffer
): string | undefined => {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return "image/png";
  }

  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }

  if (
    buffer.length >= 6 &&
    ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6))
  ) {
    return "image/gif";
  }

  return undefined;
};

export const isValidImageFile = (
  buffer: Buffer,
  declaredMimeType: string
): boolean =>
  buffer.length > 0 &&
  buffer.length <= MAX_IMAGE_FILE_SIZE_BYTES &&
  acceptedMimeTypes.has(declaredMimeType) &&
  getImageMimeTypeFromBuffer(buffer) === declaredMimeType;

export const receiveImageUpload = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  imageUpload.single("image")(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === "LIMIT_FILE_SIZE";
      res.status(tooLarge ? 413 : 400).json({
        success: false,
        message: tooLarge
          ? "Image must be 5 MB or smaller"
          : "Invalid image upload",
      });
      return;
    }

    if (error) {
      console.error(
        "Image upload parsing error:",
        error instanceof Error ? error.name : "Unknown error"
      );
      res.status(400).json({
        success: false,
        message: "Invalid image upload",
      });
      return;
    }

    if (!req.file) {
      res.status(400).json({
        success: false,
        message: "A supported image file is required",
      });
      return;
    }

    if (!isValidImageFile(req.file.buffer, req.file.mimetype)) {
      res.status(400).json({
        success: false,
        message: "Image file content does not match its declared type",
      });
      return;
    }

    next();
  });
};
