CREATE TABLE "job" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"photographer_id" uuid NOT NULL,
	"client_name" text NOT NULL,
	"client_email" text NOT NULL,
	"package_size" integer NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_client_email_normalized" CHECK ("job"."client_email" = lower(btrim("job"."client_email"))),
	CONSTRAINT "job_status_known" CHECK ("job"."status" in ('draft', 'in_selection', 'selection_done', 'delivered', 'expired'))
);
--> statement-breakpoint
CREATE TABLE "photo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"file_name" text NOT NULL,
	"byte_size" bigint NOT NULL,
	"status" text DEFAULT 'uploading' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "photo_job_id_file_name_unique" UNIQUE("job_id","file_name"),
	CONSTRAINT "photo_status_known" CHECK ("photo"."status" in ('uploading', 'ready', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "job" ADD CONSTRAINT "job_photographer_id_photographer_id_fk" FOREIGN KEY ("photographer_id") REFERENCES "public"."photographer"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo" ADD CONSTRAINT "photo_job_id_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."job"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_photographer_id_idx" ON "job" USING btree ("photographer_id");