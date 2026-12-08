import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  customType,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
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

/** The states of PRD §4; F3 only creates `draft` (door 3). */
export const JOB_STATUSES = [
  "draft",
  "in_selection",
  "selection_done",
  "delivered",
  "expired",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const PHOTO_STATUSES = ["uploading", "ready", "failed"] as const;
export type PhotoStatus = (typeof PHOTO_STATUSES)[number];

// No cascade from `photographer`: nothing in the app deletes a photographer, and one with jobs
// would leave objects in R2 behind (door 3).
export const job = pgTable(
  "job",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    photographerId: uuid("photographer_id")
      .notNull()
      .references(() => photographer.id),
    clientName: text("client_name").notNull(),
    clientEmail: text("client_email").notNull(),
    packageSize: integer("package_size").notNull(),
    status: text("status").$type<JobStatus>().notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("job_photographer_id_idx").on(table.photographerId),
    check(
      "job_client_email_normalized",
      sql`${table.clientEmail} = lower(btrim(${table.clientEmail}))`,
    ),
    check(
      "job_status_known",
      sql`${table.status} in ('draft', 'in_selection', 'selection_done', 'delivered', 'expired')`,
    ),
  ],
);

export const photo = pgTable(
  "photo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => job.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    status: text("status").$type<PhotoStatus>().notNull().default("uploading"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("photo_job_id_file_name_unique").on(table.jobId, table.fileName),
    check(
      "photo_status_known",
      sql`${table.status} in ('uploading', 'ready', 'failed')`,
    ),
  ],
);
