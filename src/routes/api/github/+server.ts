import { githubStatsResponse } from '#lib/server/github.ts';
import type { RequestHandler } from './$types';

/** Public: live GitHub numbers for the home page's Now strip (fetched after hydration). */
export const GET: RequestHandler = ({ url, fetch }) => githubStatsResponse(url, fetch);
