import { Request, Response } from "express";
import { count, desc, eq, sql, sum } from "drizzle-orm";

import { db } from "../db";
import { orders, orderItems, products, users } from "../db/schema";
import { AuthRequest } from "../middlewares/auth.middleware";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export const getDashboardOverview = async (req: AuthRequest, res: Response) => {
  try {
    const year = new Date().getFullYear();

    const [
      revenueResult,
      ordersResult,
      productsResult,
      customersResult,
      monthlyResult,
      statusResult,
      recentOrdersResult,
    ] = await Promise.all([
      db
        .select({
          total: sum(orders.totalAmount),
        })
        .from(orders)
        .where(eq(orders.status, "completed")),

      db
        .select({
          total: count(),
        })
        .from(orders),

      db
        .select({
          total: count(),
        })
        .from(products),

      db
        .select({
          total: count(),
        })
        .from(users)
        .where(eq(users.role, "customer")),

      db
        .select({
          month: sql<number>`MONTH(${orders.createdAt})`,
          revenue: sum(orders.totalAmount),
        })
        .from(orders)
        .where(
          sql`${orders.status} = 'completed'
            AND YEAR(${orders.createdAt}) = ${year}`,
        )
        .groupBy(sql`MONTH(${orders.createdAt})`)
        .orderBy(sql`MONTH(${orders.createdAt})`),

      db
        .select({
          status: orders.status,
          total: count(),
        })
        .from(orders)
        .groupBy(orders.status),

      db
        .select({
          id: orders.id,
          customer: users.name,
          amount: orders.totalAmount,
          status: orders.status,
          createdAt: orders.createdAt,
          products: sql<string>`
            GROUP_CONCAT(
              DISTINCT ${products.name}
              ORDER BY ${products.name}
              SEPARATOR ', '
            )
          `,
        })
        .from(orders)
        .leftJoin(users, eq(orders.userId, users.id))
        .leftJoin(orderItems, eq(orders.id, orderItems.orderId))
        .leftJoin(products, eq(orderItems.productId, products.id))
        .groupBy(
          orders.id,
          users.name,
          orders.totalAmount,
          orders.status,
          orders.createdAt,
        )
        .orderBy(desc(orders.createdAt))
        .limit(5),
    ]);

    const monthlyRevenue = Array.from({ length: 12 }, (_, index) => ({
      month: MONTHS[index],
      sales: 0,
    }));

    for (const item of monthlyResult) {
      const monthIndex = Number(item.month) - 1;

      if (monthIndex >= 0 && monthIndex < 12) {
        monthlyRevenue[monthIndex].sales = Number(item.revenue ?? 0);
      }
    }

    const orderSummary = {
      pending: 0,
      processing: 0,
      shipped: 0,
      completed: 0,
      cancelled: 0,
    };

    for (const item of statusResult) {
      orderSummary[item.status] = Number(item.total);
    }

    const totalOrders = Number(ordersResult[0]?.total ?? 0);

    const recentOrders = recentOrdersResult.map((order) => ({
      id: order.id,
      customer: order.customer ?? "Unknown Customer",
      product: order.products ?? "No product",
      date: order.createdAt,
      amount: Number(order.amount),
      status: order.status,
    }));

    return res.status(200).json({
      success: true,
      message: "Dashboard overview retrieved successfully",
      data: {
        year,
        stats: {
          totalRevenue: Number(revenueResult[0]?.total ?? 0),
          totalOrders,
          totalProducts: Number(productsResult[0]?.total ?? 0),
          totalCustomers: Number(customersResult[0]?.total ?? 0),
        },
        monthlyRevenue,
        orderSummary: {
          ...orderSummary,
          total: totalOrders,
        },
        recentOrders,
      },
    });
  } catch (error) {
    console.error("Get dashboard overview error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve dashboard overview",
    });
  }
};
