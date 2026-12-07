import {
  mysqlTable,
  int,
  varchar,
  text,
  decimal,
  timestamp,
  mysqlEnum,
  unique,
  boolean,
} from "drizzle-orm/mysql-core";

// ==========================================
// 1. USERS
// ==========================================

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),

  name: varchar("name", { length: 100 }).notNull(),

  email: varchar("email", { length: 150 }).notNull().unique(),

  password: varchar("password", { length: 255 }).notNull(),

  profileImage: varchar("profile_image", { length: 500 }),

  coverImage: varchar("cover_image", { length: 500 }),

  role: mysqlEnum("role", ["admin", "customer"]).notNull().default("customer"),

  createdAt: timestamp("created_at").defaultNow(),
});

// ==========================================
// 2. CATEGORIES
// Untuk franchise: Genshin, HSR, ZZZ, WUWA, Anime
// ==========================================

export const categories = mysqlTable("categories", {
  id: int("id").autoincrement().primaryKey(),

  name: varchar("name", { length: 100 }).notNull().unique(),

  description: text("description"),
});

// ==========================================
// 3. PRODUCT TYPES
// Untuk jenis produk: Button Pin, Poster, Keychain
// ==========================================

export const productTypes = mysqlTable("product_types", {
  id: int("id").autoincrement().primaryKey(),

  name: varchar("name", { length: 100 }).notNull().unique(),

  description: text("description"),
});

// ==========================================
// 4. PRODUCTS
// ==========================================

export const products = mysqlTable("products", {
  id: int("id").autoincrement().primaryKey(),

  // Franchise / Category
  categoryId: int("category_id")
    .notNull()
    .references(() => categories.id, {
      onUpdate: "cascade",
      onDelete: "restrict",
    }),

  // Product Type
  productTypeId: int("product_type_id")
    .notNull()
    .references(() => productTypes.id, {
      onUpdate: "cascade",
      onDelete: "restrict",
    }),

  name: varchar("name", { length: 150 }).notNull(),

  description: text("description"),

  price: decimal("price", {
    precision: 12,
    scale: 2,
  }).notNull(),

  stock: int("stock").notNull().default(0),

  isActive: boolean("is_active").notNull().default(true),

  createdAt: timestamp("created_at").defaultNow(),
});

// ==========================================
// 5. PRODUCT IMAGES
// ==========================================

export const productImages = mysqlTable("product_images", {
  id: int("id").autoincrement().primaryKey(),

  productId: int("product_id")
    .notNull()
    .references(() => products.id, {
      onUpdate: "cascade",
      onDelete: "cascade",
    }),

  imagePath: varchar("image_path", { length: 255 }).notNull(),
});

// ==========================================
// 6. ORDERS
// ==========================================

export const orders = mysqlTable("orders", {
  id: int("id").autoincrement().primaryKey(),

  userId: int("user_id")
    .notNull()
    .references(() => users.id, {
      onUpdate: "cascade",
      onDelete: "restrict",
    }),

  // Total pesanan termasuk ongkir
  totalAmount: decimal("total_amount", {
    precision: 12,
    scale: 2,
  })
    .notNull()
    .default("0"),

  // Ongkir tetap Rp8.500
  shippingCost: decimal("shipping_cost", {
    precision: 12,
    scale: 2,
  })
    .notNull()
    .default("8500.00"),

  status: mysqlEnum("status", [
    "pending",
    "processing",
    "shipped",
    "completed",
    "cancelled",
  ])
    .notNull()
    .default("pending"),

  paymentMethod: mysqlEnum("payment_method", [
    "card",
    "ewallet",
    "qris",
  ]).notNull(),

  paymentStatus: mysqlEnum("payment_status", ["unpaid", "paid", "failed"])
    .notNull()
    .default("unpaid"),

  shippingAddress: text("shipping_address").notNull(),

  courier: varchar("courier", { length: 100 }),

  trackingNumber: varchar("tracking_number", { length: 100 }),

  shippingProof: varchar("shipping_proof", { length: 500 }),

  shippedAt: timestamp("shipped_at"),

  deliveredAt: timestamp("delivered_at"),

  receivedConfirmedAt: timestamp("received_confirmed_at"),

  createdAt: timestamp("created_at").defaultNow(),
});

// ==========================================
// 7. ORDER ITEMS
// ==========================================

export const orderItems = mysqlTable(
  "order_items",
  {
    id: int("id").autoincrement().primaryKey(),

    orderId: int("order_id")
      .notNull()
      .references(() => orders.id, {
        onUpdate: "cascade",
        onDelete: "cascade",
      }),

    productId: int("product_id")
      .notNull()
      .references(() => products.id, {
        onUpdate: "cascade",
        onDelete: "restrict",
      }),

    quantity: int("quantity").notNull(),

    unitPrice: decimal("unit_price", {
      precision: 12,
      scale: 2,
    }).notNull(),

    subtotal: decimal("subtotal", {
      precision: 12,
      scale: 2,
    }).notNull(),
  },
  (table) => ({
    uniqueOrderProduct: unique("uq_order_product").on(
      table.orderId,
      table.productId,
    ),
  }),
);

// ==========================================
// 8. NOTIFICATIONS
// ==========================================

export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),

  userId: int("user_id")
    .notNull()
    .references(() => users.id, {
      onUpdate: "cascade",
      onDelete: "cascade",
    }),

  orderId: int("order_id").references(() => orders.id, {
    onUpdate: "cascade",
    onDelete: "cascade",
  }),

  type: mysqlEnum("type", ["order_shipped", "order_received"]).notNull(),

  title: varchar("title", { length: 150 }).notNull(),

  message: text("message").notNull(),

  isRead: boolean("is_read").notNull().default(false),

  createdAt: timestamp("created_at").defaultNow(),
});

// ==========================================
// 9. CONVERSATIONS
// ==========================================

export const conversations = mysqlTable(
  "conversations",
  {
    id: int("id").autoincrement().primaryKey(),

    customerId: int("customer_id")
      .notNull()
      .references(() => users.id, {
        onUpdate: "cascade",
        onDelete: "cascade",
      }),

    createdAt: timestamp("created_at").defaultNow(),

    updatedAt: timestamp("updated_at").defaultNow(),
  },
  (table) => ({
    uniqueCustomerConversation: unique("uq_customer_conversation").on(
      table.customerId,
    ),
  }),
);

// ==========================================
// 10. MESSAGES
// ==========================================

export const messages = mysqlTable("messages", {
  id: int("id").autoincrement().primaryKey(),

  conversationId: int("conversation_id")
    .notNull()
    .references(() => conversations.id, {
      onUpdate: "cascade",
      onDelete: "cascade",
    }),

  senderId: int("sender_id")
    .notNull()
    .references(() => users.id, {
      onUpdate: "cascade",
      onDelete: "cascade",
    }),

  content: text("content").notNull(),

  isRead: boolean("is_read").notNull().default(false),

  createdAt: timestamp("created_at").defaultNow(),
});

// ==========================================
// 11. CART ITEMS
// Satu baris per produk pada keranjang setiap customer
// ==========================================

export const cartItems = mysqlTable(
  "cart_items",
  {
    id: int("id").autoincrement().primaryKey(),

    userId: int("user_id")
      .notNull()
      .references(() => users.id, {
        onUpdate: "cascade",
        onDelete: "cascade",
      }),

    productId: int("product_id")
      .notNull()
      .references(() => products.id, {
        onUpdate: "cascade",
        onDelete: "cascade",
      }),

    quantity: int("quantity").notNull().default(1),

    createdAt: timestamp("created_at").defaultNow(),

    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => ({
    uniqueUserProduct: unique("uq_cart_user_product").on(
      table.userId,
      table.productId,
    ),
  }),
);
