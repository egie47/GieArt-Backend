import { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db";
import { categories, products } from "../db/schema";

// ==========================================
// CATEGORY VALIDATION
// ==========================================

const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().optional(),
});

// ==========================================
// GET ALL CATEGORIES
// ==========================================

export const getCategories = async (_req: Request, res: Response) => {
  try {
    const data = await db.select().from(categories);

    return res.status(200).json({
      success: true,
      total: data.length,
      data,
    });
  } catch (error) {
    console.error("Get categories error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch categories",
    });
  }
};

// ==========================================
// GET CATEGORY BY ID
// ==========================================

export const getCategoryById = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
    }

    const [category] = await db
      .select()
      .from(categories)
      .where(eq(categories.id, id));

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: category,
    });
  } catch (error) {
    console.error("Get category by ID error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch category",
    });
  }
};

// ==========================================
// CREATE CATEGORY
// ==========================================

export const createCategory = async (req: Request, res: Response) => {
  const validation = categorySchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid category data",
      errors: validation.error.flatten(),
    });
  }

  try {
    const [existing] = await db
      .select()
      .from(categories)
      .where(eq(categories.name, validation.data.name));

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Category already exists",
      });
    }

    await db.insert(categories).values(validation.data);

    return res.status(201).json({
      success: true,
      message: "Category created successfully",
    });
  } catch (error) {
    console.error("Create category error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create category",
    });
  }
};

// ==========================================
// UPDATE CATEGORY
// ==========================================

export const updateCategory = async (req: Request, res: Response) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid category ID",
    });
  }

  if (!req.body || Object.keys(req.body).length === 0) {
    return res.status(400).json({
      success: false,
      message: "No category data provided",
    });
  }

  const validation = categorySchema.partial().safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid category data",
      errors: validation.error.flatten(),
    });
  }

  try {
    const [existing] = await db
      .select()
      .from(categories)
      .where(eq(categories.id, id));

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    if (validation.data.name !== undefined) {
      const [duplicate] = await db
        .select()
        .from(categories)
        .where(eq(categories.name, validation.data.name));

      if (duplicate && duplicate.id !== id) {
        return res.status(409).json({
          success: false,
          message: "Category name already exists",
        });
      }
    }

    await db
      .update(categories)
      .set(validation.data)
      .where(eq(categories.id, id));

    return res.status(200).json({
      success: true,
      message: "Category updated successfully",
    });
  } catch (error) {
    console.error("Update category error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update category",
    });
  }
};

// ==========================================
// DELETE CATEGORY
// Prevent deletion if category is being used
// ==========================================

export const deleteCategory = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
    }

    const [existing] = await db
      .select()
      .from(categories)
      .where(eq(categories.id, id));

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    const usedProducts = await db
      .select({
        id: products.id,
      })
      .from(products)
      .where(eq(products.categoryId, id))
      .limit(1);

    if (usedProducts.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Cannot delete category because it is being used by products",
      });
    }

    await db.delete(categories).where(eq(categories.id, id));

    return res.status(200).json({
      success: true,
      message: "Category deleted successfully",
    });
  } catch (error) {
    console.error("Delete category error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete category",
    });
  }
};
