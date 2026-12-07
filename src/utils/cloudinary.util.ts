import { Readable } from "node:stream";
import cloudinary from "../config/cloudinary";

interface UploadResult {
  secure_url: string;
  public_id: string;
}

export const uploadToCloudinary = (
  buffer: Buffer,
  folder: string = "cosplayverse/products",
): Promise<UploadResult> => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }

        if (!result) {
          return reject(new Error("Cloudinary upload failed"));
        }

        resolve({
          secure_url: result.secure_url,
          public_id: result.public_id,
        });
      },
    );

    Readable.from(buffer).pipe(stream);
  });
};
