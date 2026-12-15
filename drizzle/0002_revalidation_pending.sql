CREATE TABLE "revalidation_pending" (
	"path" text PRIMARY KEY NOT NULL,
	"gone" boolean NOT NULL,
	"failed_at" timestamp with time zone DEFAULT now() NOT NULL
);
