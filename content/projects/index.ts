/** The case studies in display order (the `position` the seed and import give them). */
import type { ProjectContent } from '../types.ts';
import asyncInvoiceClose from './async-invoice-close.ts';
import clinipay from './clinipay.ts';
import cloudBillingV2 from './cloud-billing-v2.ts';
import codeReviewPipeline from './code-review-pipeline.ts';
import crashGame from './crash-game.ts';
import distributorBilling from './distributor-billing.ts';
import efHarness from './ef-harness.ts';
import legacyApiRewrite from './legacy-api-rewrite.ts';
import publicApiMcp from './public-api-mcp.ts';
import reportsReadModel from './reports-read-model.ts';
import rodaBelem from './roda-belem.ts';

export default [
	distributorBilling,
	legacyApiRewrite,
	reportsReadModel,
	efHarness,
	clinipay,
	codeReviewPipeline,
	cloudBillingV2,
	asyncInvoiceClose,
	publicApiMcp,
	crashGame,
	rodaBelem
] satisfies ProjectContent[];
