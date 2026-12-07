CREATE TABLE "consumed_invite" (
	"code_hash" text PRIMARY KEY NOT NULL,
	"photographer_id" uuid NOT NULL,
	"consumed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photographer" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"business_name" text NOT NULL,
	"session_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "photographer_email_unique" UNIQUE("email"),
	CONSTRAINT "photographer_email_normalized" CHECK ("photographer"."email" = lower(btrim("photographer"."email")))
);
--> statement-breakpoint
CREATE TABLE "photographer_logo" (
	"photographer_id" uuid PRIMARY KEY NOT NULL,
	"content" "bytea" NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consumed_invite" ADD CONSTRAINT "consumed_invite_photographer_id_photographer_id_fk" FOREIGN KEY ("photographer_id") REFERENCES "public"."photographer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photographer_logo" ADD CONSTRAINT "photographer_logo_photographer_id_photographer_id_fk" FOREIGN KEY ("photographer_id") REFERENCES "public"."photographer"("id") ON DELETE cascade ON UPDATE no action;