import { Response } from "express";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db";
import { cartItems, productImages, products } from "../db/schema";
import type { AuthRequest } from "../middlewares/auth.middleware";

// Retrieves the cart of the currently authenticated user.
export const getMyCart = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const rows = await db
      .select()
      .from(cartItems)
      .where(eq(cartItems.userId, userId));

    const data = await Promise.all(
      rows.map(async (row) => {
        const [product] = await db
          .select()
          .from(products)
          .where(eq(products.id, row.productId))
          .limit(1);
        if (!product) return null;
        const images = await db
          .select()
          .from(productImages)
          .where(eq(productImages.productId, product.id));
        return {
          quantity: row.quantity,
          product: {
            ...product,
            images: images.map((image) => ({ image_path: image.imagePath })),
          },
        };
      }),
    );
    const validData = data.filter((item) => item !== null);

    return res.status(200).json({
      success: true,
      message: "Cart fetched successfully",
      data: validData,
    });
  } catch (error) {
    console.error("Get cart error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch cart" });
  }
};

// Adds a product or increases the quantity of an existing product.
export const addCartItem = async (req: AuthRequest, res: Response) => {
  const validation = z
    .object({
      productId: z.coerce.number().int().positive(),
      quantity: z.coerce.number().int().positive().default(1),
    })
    .safeParse(req.body);

  if (!validation.success) {
    return res
      .status(400)
      .json({
        success: false,
        message: "Invalid cart item data",
        errors: validation.error.flatten(),
      });
  }

  try {
    const userId = req.user!.id;
    const { productId, quantity } = validation.data;

    await db.transaction(async (tx) => {
      const [product] = await tx
        .select()
        .from(products)
        .where(eq(products.id, productId))
        .for("update");

      if (!product || !product.isActive)
        throw new Error("Product not found or unavailable");

      const [existing] = await tx
        .select()
        .from(cartItems)
        .where(
          and(eq(cartItems.userId, userId), eq(cartItems.productId, productId)),
        )
        .for("update");

      const nextQuantity = (existing?.quantity ?? 0) + quantity;
      if (nextQuantity > product.stock)
        throw new Error(`Insufficient stock for ${product.name}`);

      if (existing) {
        await tx
          .update(cartItems)
          .set({ quantity: nextQuantity })
          .where(eq(cartItems.id, existing.id));
      } else {
        await tx
          .insert(cartItems)
          .values({ userId, productId, quantity: nextQuantity });
      }
    });

    return res
      .status(200)
      .json({ success: true, message: "Product added to cart" });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to add product";
    const status = message.includes("not found")
      ? 404
      : message.includes("stock")
        ? 400
        : 500;
    console.error("Add cart item error:", error);
    return res.status(status).json({ success: false, message });
  }
};

// Updates the quantity of a cart item.
export const updateCartItem = async (req: AuthRequest, res: Response) => {
  const productId = Number(req.params.productId);
  const validation = z
    .object({ quantity: z.coerce.number().int().positive() })
    .safeParse(req.body);

  if (!Number.isInteger(productId) || productId <= 0 || !validation.success) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid cart item data" });
  }

  try {
    const userId = req.user!.id;
    const [product] = await db
      .select()
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);
    if (!product || !product.isActive) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found or unavailable" });
    }
    if (validation.data.quantity > product.stock) {
      return res
        .status(400)
        .json({
          success: false,
          message: `Insufficient stock for ${product.name}`,
        });
    }

    const result = await db
      .update(cartItems)
      .set({ quantity: validation.data.quantity })
      .where(
        and(eq(cartItems.userId, userId), eq(cartItems.productId, productId)),
      );

    if (Number(result[0].affectedRows ?? 0) === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Cart item not found" });
    }

    return res
      .status(200)
      .json({ success: true, message: "Cart item updated" });
  } catch (error) {
    console.error("Update cart item error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to update cart item" });
  }
};

// Removes a product from the cart.
export const removeCartItem = async (req: AuthRequest, res: Response) => {
  const productId = Number(req.params.productId);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid product ID" });
  }

  try {
    await db
      .delete(cartItems)
      .where(
        and(
          eq(cartItems.userId, req.user!.id),
          eq(cartItems.productId, productId),
        ),
      );
    return res
      .status(200)
      .json({ success: true, message: "Cart item removed" });
  } catch (error) {
    console.error("Remove cart item error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to remove cart item" });
  }
};

// Clears the cart of the currently authenticated user.
export const clearMyCart = async (req: AuthRequest, res: Response) => {
  try {
    await db.delete(cartItems).where(eq(cartItems.userId, req.user!.id));
    return res.status(200).json({ success: true, message: "Cart cleared" });
  } catch (error) {
    console.error("Clear cart error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to clear cart" });
  }
};
