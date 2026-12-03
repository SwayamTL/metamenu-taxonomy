// Response shapes of the FastAPI backend, taken from the generated `schema.d.ts`.
// Never edit shapes here: change app/schemas.py, then run `pnpm gen:api` (from design/).
import type { components } from './schema';

type Schemas = components['schemas'];

export type Site = Schemas['SiteOut'];
/** A subcategory reference. `display_name` (set on tree refs) is what the client's site calls it. */
export type Ref = Schemas['SubcategoryRef'];
export type Project = Schemas['ProjectOut'];
export type KeywordSummary = Schemas['KeywordSummary'];
export type SubcategoryNode = Schemas['SubcategoryNode'];
export type SubcategoryPage = Schemas['SubcategoryPage'];
export type SitePositions = Schemas['SitePositions'];
export type SubcategoryDetail = Schemas['SubcategoryDetail'];
export type Position = Schemas['Position'];
export type KeywordRow = Schemas['KeywordRow'];
export type KeywordPage = Schemas['KeywordPage'];
export type Recommendation = Schemas['RecommendationOut'];
export type PlanItem = Schemas['PlanItemOut'];
export type Change = Schemas['Change'];
export type Kpi = Schemas['Kpi'];
export type Overview = Schemas['Overview'];
export type SiteSummary = Schemas['SiteSummary'];
export type PageRow = Schemas['PageRow'];
export type PageRowCell = Schemas['PageRowCell'];
/** A subcategory we propose (a product type the taxonomy lacks): proposed, accepted (in the plan) or dismissed. */
export type Proposal = Schemas['ProposalOut'];
export type ProposalSite = Schemas['ProposalSite'];

export type Role = SiteSummary['role'];
/** Where a tree node stands against the client's own menu: same place, moved, or added (proposed) by us. */
export type SitePlacement = SubcategoryNode['placement'];
/** Where a node came from: the client's own site, or proposed by an AI system / a person. */
export type SubcategorySource = SubcategoryNode['source'];
/** Schema markup card: which schema.org types each site's page for a node carries (raw scrape). */
export type SchemaAudit = Schemas['SchemaAudit'];
export type SchemaTypeRow = Schemas['SchemaTypeRow'];
export type SchemaTypeStatus = Schemas['SchemaTypeStatus'];
export type SchemaStatus = SchemaTypeStatus['status'];
