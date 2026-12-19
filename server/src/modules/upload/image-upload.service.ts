import { randomUUID } from "node:crypto";
import type {
  UploadApiErrorResponse,
  UploadApiOptions,
  UploadApiResponse,
} from "cloudinary";
import { getCloudinary } from "../../config/cloudinary.js";
import type { ImageUploadPurpose } from "./image-upload.validation.js";

export class CloudinaryUploadError extends Error {
  constructor() {
    super("Cloudinary image upload failed");
    this.name = "CloudinaryUploadError";
  }
}

type UploadStreamFactory = (
  options: UploadApiOptions,
  callback: (
    error?: UploadApiErrorResponse,
    result?: UploadApiResponse
  ) => void
) => NodeJS.WritableStream;

const folderByPurpose: Record<ImageUploadPurpose, string> = {
  "category-image": "nuvyra/categories",
  "profile-image": "nuvyra/profiles",
  "waste-image": "nuvyra/waste",
  "collection-proof": "nuvyra/collection-proofs",
};

export const uploadImageBuffer = (
  buffer: Buffer,
  purpose: ImageUploadPurpose,
  uploadStream?: UploadStreamFactory
): Promise<string> =>
  new Promise((resolve, reject) => {
    const cloudinary = uploadStream ? undefined : getCloudinary();
    const streamFactory =
      uploadStream ??
      cloudinary?.uploader.upload_stream.bind(cloudinary.uploader);

    if (!streamFactory) {
      reject(new CloudinaryUploadError());
      return;
    }

    const stream = streamFactory(
      {
        folder: folderByPurpose[purpose],
        public_id: randomUUID(),
        resource_type: "image",
        allowed_formats: ["jpg", "jpeg", "png", "webp", "gif"],
        overwrite: false,
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(new CloudinaryUploadError());
          return;
        }

        resolve(result.secure_url);
      }
    );

    stream.end(buffer);
  });
