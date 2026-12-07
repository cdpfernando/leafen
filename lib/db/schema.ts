import { sql } from "drizzle-orm";
import {
  check,
  customType,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/** `bytea`: `pg` reads it as a Buffer, PGlite as a Uint8Array; both reach the app as a Uint8Array. */
const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType() {
    return "bytea";
  },
});

export const photographer = pgTable(
  "photographer",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    businessName: text("business_name").notNull(),
    sessionVersion: integer("session_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "photographer_email_normalized",
      sql`${table.email} = lower(btrim(${table.email}))`,
    ),
  ],
);

export const photographerLogo = pgTable("photographer_logo", {
  photographerId: uuid("photographer_id")
    .primaryKey()
    .references(() => photographer.id, { onDelete: "cascade" }),
  content: bytea("content").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const consumedInvite = pgTable("consumed_invite", {
  codeHash: text("code_hash").primaryKey(),
  photographerId: uuid("photographer_id")
    .notNull()
    .references(() => photographer.id, { onDelete: "cascade" }),
  consumedAt: timestamp("consumed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
