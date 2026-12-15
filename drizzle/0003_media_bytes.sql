CREATE TABLE "media_bytes" (
	"hash" text PRIMARY KEY NOT NULL,
	"bytes" "bytea" NOT NULL
);
--> statement-breakpoint
INSERT INTO "media_bytes" ("hash", "bytes") SELECT "hash", "bytes" FROM "media_blob";--> statement-breakpoint
DROP INDEX "media_blob_asset_idx";--> statement-breakpoint
ALTER TABLE "media_blob" DROP CONSTRAINT "media_blob_pkey";--> statement-breakpoint
ALTER TABLE "media_blob" ADD CONSTRAINT "media_blob_asset_id_hash_pk" PRIMARY KEY("asset_id","hash");--> statement-breakpoint
ALTER TABLE "media_blob" ADD CONSTRAINT "media_blob_hash_media_bytes_hash_fk" FOREIGN KEY ("hash") REFERENCES "public"."media_bytes"("hash") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_blob_hash_idx" ON "media_blob" USING btree ("hash");--> statement-breakpoint
ALTER TABLE "media_blob" DROP COLUMN "bytes";
