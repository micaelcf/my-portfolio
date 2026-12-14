import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '#lib/server/db/schema.ts';
import { DATABASE_URL } from '$app/env/private';

if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');

/** One client per server instance. Neon pooler guidance: keep the per-instance pool tiny. */
const client = postgres(DATABASE_URL, { max: 2 });

export const db = drizzle(client, { schema });
