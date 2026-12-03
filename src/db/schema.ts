import { relations, sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  doublePrecision,
  index,
  uniqueIndex,
  primaryKey,
  check,
} from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    issuer: text("issuer").notNull(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("account_issuer_accountId_uidx").on(
      table.issuer,
      table.accountId,
    ),
    index("account_userId_idx").on(table.userId),
  ],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const providerProfile = pgTable("provider_profile", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  phone: text("phone").notNull(),
  phoneIsWhatsapp: boolean("phone_is_whatsapp").default(true).notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  hourlyRateCents: integer("hourly_rate_cents"),
  description: text("description"),
  ratingAverage: doublePrecision("rating_average"),
  ratingCount: integer("rating_count").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const contactEvent = pgTable(
  "contact_event",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    providerId: text("provider_id")
      .notNull()
      .references(() => providerProfile.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    channel: text("channel", { enum: ["whatsapp", "phone"] }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("contact_event_provider_created_idx").on(
      table.providerId,
      table.createdAt,
    ),
    index("contact_event_user_idx").on(table.userId),
  ],
);

export const review = pgTable(
  "review",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    providerId: text("provider_id")
      .notNull()
      .references(() => providerProfile.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("review_provider_user_uidx").on(table.providerId, table.userId),
    index("review_provider_updated_idx").on(table.providerId, table.updatedAt),
    index("review_user_idx").on(table.userId),
    check("review_rating_check", sql`${table.rating} between 1 and 5`),
  ],
);

export const serviceCategory = pgTable("service_category", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull().unique(),
  sortOrder: integer("sort_order").notNull(),
});

export const providerService = pgTable(
  "provider_service",
  {
    providerId: text("provider_id")
      .notNull()
      .references(() => providerProfile.id, { onDelete: "cascade" }),
    categorySlug: text("category_slug")
      .notNull()
      .references(() => serviceCategory.slug, {
        onDelete: "restrict",
        onUpdate: "cascade",
      }),
  },
  (table) => [
    primaryKey({ columns: [table.providerId, table.categorySlug] }),
    index("provider_service_category_idx").on(table.categorySlug),
  ],
);

export const geoPlace = pgTable(
  "geo_place",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    state: text("state").notNull(),
    city: text("city").notNull(),
    cityKey: text("city_key").notNull(),
    neighborhood: text("neighborhood").notNull(),
    neighborhoodKey: text("neighborhood_key").notNull(),
    origin: text("origin", { enum: ["osm", "provider"] })
      .default("provider")
      .notNull(),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("geo_place_key_uidx").on(
      table.state,
      table.cityKey,
      table.neighborhoodKey,
    ),
    index("geo_place_lat_lng_idx").on(table.lat, table.lng),
  ],
);

export const geoCity = pgTable(
  "geo_city",
  {
    state: text("state").notNull(),
    cityKey: text("city_key").notNull(),
    city: text("city").notNull(),
    ibgeCode: text("ibge_code").notNull(),
    neighborhoodsLoadedAt: timestamp("neighborhoods_loaded_at").notNull(),
    neighborhoodCount: integer("neighborhood_count").notNull(),
  },
  (table) => [primaryKey({ columns: [table.state, table.cityKey] })],
);

export const providerArea = pgTable(
  "provider_area",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    providerId: text("provider_id")
      .notNull()
      .references(() => providerProfile.id, { onDelete: "cascade" }),
    neighborhood: text("neighborhood").notNull(),
    neighborhoodKey: text("neighborhood_key").notNull(),
    placeId: text("place_id").references(() => geoPlace.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    uniqueIndex("provider_area_provider_key_uidx").on(
      table.providerId,
      table.neighborhoodKey,
    ),
    index("provider_area_key_idx").on(table.neighborhoodKey),
    index("provider_area_place_idx").on(table.placeId),
  ],
);

export const userRelations = relations(user, ({ one, many }) => ({
  sessions: many(session),
  accounts: many(account),
  providerProfile: one(providerProfile),
  contactEvents: many(contactEvent),
  reviews: many(review),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const providerProfileRelations = relations(
  providerProfile,
  ({ one, many }) => ({
    user: one(user, {
      fields: [providerProfile.userId],
      references: [user.id],
    }),
    services: many(providerService),
    areas: many(providerArea),
    contactEvents: many(contactEvent),
    reviews: many(review),
  }),
);

export const contactEventRelations = relations(contactEvent, ({ one }) => ({
  provider: one(providerProfile, {
    fields: [contactEvent.providerId],
    references: [providerProfile.id],
  }),
  user: one(user, {
    fields: [contactEvent.userId],
    references: [user.id],
  }),
}));

export const reviewRelations = relations(review, ({ one }) => ({
  provider: one(providerProfile, {
    fields: [review.providerId],
    references: [providerProfile.id],
  }),
  user: one(user, {
    fields: [review.userId],
    references: [user.id],
  }),
}));

export const serviceCategoryRelations = relations(
  serviceCategory,
  ({ many }) => ({
    providers: many(providerService),
  }),
);

export const providerServiceRelations = relations(
  providerService,
  ({ one }) => ({
    provider: one(providerProfile, {
      fields: [providerService.providerId],
      references: [providerProfile.id],
    }),
    category: one(serviceCategory, {
      fields: [providerService.categorySlug],
      references: [serviceCategory.slug],
    }),
  }),
);

export const providerAreaRelations = relations(providerArea, ({ one }) => ({
  provider: one(providerProfile, {
    fields: [providerArea.providerId],
    references: [providerProfile.id],
  }),
  place: one(geoPlace, {
    fields: [providerArea.placeId],
    references: [geoPlace.id],
  }),
}));

export const geoPlaceRelations = relations(geoPlace, ({ many }) => ({
  areas: many(providerArea),
}));
