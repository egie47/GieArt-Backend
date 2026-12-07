import { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db";
import { productTypes, products } from "../db/schema";

// ==========================================
// PRODUCT TYPE VALIDATION
// ==========================================

const productTypeSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().optional(),
});

// ==========================================
// GET ALL PRODUCT TYPES
// ==========================================

export const getProductTypes = async (_req: Request, res: Response) => {
  try {
    const data = await db.select().from(productTypes);

    return res.status(200).json({
      success: true,
      total: data.length,
      data,
    });
  } catch (error) {
    console.error("Get product types error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch product types",
    });
  }
};

// ==========================================
// GET PRODUCT TYPE BY ID
// ==========================================

export const getProductTypeById = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid product type ID",
      });
    }

    const [productType] = await db
      .select()
      .from(productTypes)
      .where(eq(productTypes.id, id));

    if (!productType) {
      return res.status(404).json({
        success: false,
        message: "Product type not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: productType,
    });
  } catch (error) {
    console.error("Get product type error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch product type",
    });
  }
};

// ==========================================
// CREATE PRODUCT TYPE
// ==========================================

export const createProductType = async (req: Request, res: Response) => {
  const validation = productTypeSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid product type data",
      errors: validation.error.flatten(),
    });
  }

  try {
    const [existing] = await db
      .select()
      .from(productTypes)
      .where(eq(productTypes.name, validation.data.name));

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Product type already exists",
      });
    }

    await db.insert(productTypes).values(validation.data);

    return res.status(201).json({
      success: true,
      message: "Product type created successfully",
    });
  } catch (error) {
    console.error("Create product type error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create product type",
    });
  }
};

// ==========================================
// UPDATE PRODUCT TYPE
// ==========================================

export const updateProductType = async (req: Request, res: Response) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid product type ID",
    });
  }

  if (!req.body || Object.keys(req.body).length === 0) {
    return res.status(400).json({
      success: false,
      message: "No product type data provided",
    });
  }

  const validation = productTypeSchema.partial().safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid product type data",
      errors: validation.error.flatten(),
    });
  }

  try {
    const [existing] = await db
      .select()
      .from(productTypes)
      .where(eq(productTypes.id, id));

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Product type not found",
      });
    }

    if (validation.data.name !== undefined) {
      const [duplicate] = await db
        .select()
        .from(productTypes)
        .where(eq(productTypes.name, validation.data.name));

      if (duplicate && duplicate.id !== id) {
        return res.status(409).json({
          success: false,
          message: "Product type name already exists",
        });
      }
    }

    await db
      .update(productTypes)
      .set(validation.data)
      .where(eq(productTypes.id, id));

    return res.status(200).json({
      success: true,
      message: "Product type updated successfully",
    });
  } catch (error) {
    console.error("Update product type error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update product type",
    });
  }
};

// ==========================================
// DELETE PRODUCT TYPE
// ==========================================

export const deleteProductType = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid product type ID",
      });
    }

    const [existing] = await db
      .select()
      .from(productTypes)
      .where(eq(productTypes.id, id));

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Product type not found",
      });
    }

    const usedProducts = await db
      .select({
        id: products.id,
      })
      .from(products)
      .where(eq(products.productTypeId, id))
      .limit(1);

    if (usedProducts.length > 0) {
      return res.status(409).json({
        success: false,
        message:
          "Cannot delete product type because it is being used by products",
      });
    }

    await db.delete(productTypes).where(eq(productTypes.id, id));

    return res.status(200).json({
      success: true,
      message: "Product type deleted successfully",
    });
  } catch (error) {
    console.error("Delete product type error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete product type",
    });
  }
};
