import { Request, Response } from "express";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db";
import { products, productImages } from "../db/schema";

import cloudinary from "../config/cloudinary";
import { uploadToCloudinary } from "../utils/cloudinary.util";

// ==========================================
// GET ALL PRODUCTS
// Supports:
// ?categoryId=1
// ?productTypeId=2
// ?categoryId=1&productTypeId=2
// ==========================================

export const getProducts = async (req: Request, res: Response) => {
  try {
    const categoryId = req.query.categoryId;
    const productTypeId = req.query.productTypeId;

    const conditions = [eq(products.isActive, true)];

    if (categoryId !== undefined) {
      const parsedCategoryId = Number(categoryId);

      if (!Number.isInteger(parsedCategoryId) || parsedCategoryId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid category ID",
        });
      }

      conditions.push(eq(products.categoryId, parsedCategoryId));
    }

    if (productTypeId !== undefined) {
      const parsedProductTypeId = Number(productTypeId);

      if (!Number.isInteger(parsedProductTypeId) || parsedProductTypeId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid product type ID",
        });
      }

      conditions.push(eq(products.productTypeId, parsedProductTypeId));
    }

    const productData = await db
      .select()
      .from(products)
      .where(and(...conditions));

    const imageData = await db.select().from(productImages);

    const data = productData.map((product) => ({
      ...product,
      images: imageData
        .filter((image) => image.productId === product.id)
        .map((image) => ({
          image_path: image.imagePath,
        })),
    }));

    return res.status(200).json({
      success: true,
      total: data.length,
      data,
    });
  } catch (error) {
    console.error("Get products error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch products",
    });
  }
};

// ==========================================
// GET PRODUCT BY ID
// ==========================================

export const getProductById = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    const [product] = await db
      .select()
      .from(products)
      .where(eq(products.id, id));

    if (!product || !product.isActive) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const images = await db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, id));

    return res.status(200).json({
      success: true,
      data: {
        ...product,
        images: images.map((image) => ({
          image_path: image.imagePath,
        })),
      },
    });
  } catch (error) {
    console.error("Get product by ID error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch product",
    });
  }
};

// ==========================================
// PRODUCT VALIDATION
// ==========================================

const productSchema = z.object({
  categoryId: z.coerce.number().int().positive(),

  productTypeId: z.coerce.number().int().positive(),

  name: z.string().trim().min(2).max(150),

  description: z.string().optional(),

  price: z.coerce.number().positive(),

  stock: z.coerce.number().int().min(0),
});

// ==========================================
// CREATE PRODUCT
// ==========================================

export const createProduct = async (req: Request, res: Response) => {
  const validation = productSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid product data",
      errors: validation.error.flatten(),
    });
  }

  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "Product image is required",
    });
  }

  let uploadedImage: {
    secure_url: string;
    public_id: string;
  } | null = null;

  try {
    const { categoryId, productTypeId, name, description, price, stock } =
      validation.data;

    // Upload image to Cloudinary
    uploadedImage = await uploadToCloudinary(req.file.buffer);

    // Save product and image to database
    const productId = await db.transaction(async (tx) => {
      const result = await tx.insert(products).values({
        categoryId,
        productTypeId,
        name,
        description: description ?? null,
        price: price.toString(),
        stock,
      });

      const newProductId = Number(result[0].insertId);

      await tx.insert(productImages).values({
        productId: newProductId,
        imagePath: uploadedImage!.secure_url,
      });

      return newProductId;
    });

    return res.status(201).json({
      success: true,
      message: "Product created successfully",
      data: {
        productId,
        categoryId,
        productTypeId,
        imagePath: uploadedImage.secure_url,
        publicId: uploadedImage.public_id,
      },
    });
  } catch (error) {
    console.error("Create product error:", error);

    // Remove uploaded image if database operation fails
    if (uploadedImage) {
      try {
        await cloudinary.uploader.destroy(uploadedImage.public_id);
      } catch (cleanupError) {
        console.error("Cloudinary cleanup error:", cleanupError);
      }
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create product",
    });
  }
};

// ==========================================
// UPDATE PRODUCT
// ==========================================

export const updateProduct = async (req: Request, res: Response) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid product ID",
    });
  }

  if (!req.body || Object.keys(req.body).length === 0) {
    return res.status(400).json({
      success: false,
      message: "No product data provided",
    });
  }

  const validation = productSchema.partial().safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid product data",
      errors: validation.error.flatten(),
    });
  }

  try {
    const [existing] = await db
      .select()
      .from(products)
      .where(eq(products.id, id));

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const data = validation.data;

    await db
      .update(products)
      .set({
        ...(data.categoryId !== undefined && {
          categoryId: data.categoryId,
        }),

        ...(data.productTypeId !== undefined && {
          productTypeId: data.productTypeId,
        }),

        ...(data.name !== undefined && {
          name: data.name,
        }),

        ...(data.description !== undefined && {
          description: data.description,
        }),

        ...(data.price !== undefined && {
          price: data.price.toString(),
        }),

        ...(data.stock !== undefined && {
          stock: data.stock,
        }),
      })
      .where(eq(products.id, id));

    return res.status(200).json({
      success: true,
      message: "Product updated successfully",
    });
  } catch (error) {
    console.error("Update product error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update product",
    });
  }
};

// ==========================================
// DELETE PRODUCT
// Soft delete: is_active = false
// ==========================================

export const deleteProduct = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    const [existing] = await db
      .select()
      .from(products)
      .where(eq(products.id, id));

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    if (!existing.isActive) {
      return res.status(200).json({
        success: true,
        message: "Product is already inactive",
      });
    }

    await db
      .update(products)
      .set({
        isActive: false,
      })
      .where(eq(products.id, id));

    return res.status(200).json({
      success: true,
      message: "Product deactivated successfully",
    });
  } catch (error) {
    console.error("Delete product error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to deactivate product",
    });
  }
};
