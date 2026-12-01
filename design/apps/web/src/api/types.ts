// Response shapes of the FastAPI backend. Mirrors app/schemas.py: change both together.
import type { RankingStatus } from '@metamenu/ui';

export type Role = 'client' | 'competitor';

export interface Site {
  id: number;
  domain_name: string;
  name: string;
}

export interface Ref {
  id: number;
  name: string;
  /** What the client's own site calls it. Set on subcategory tree refs; fall back to `name`. */
  display_name?: string | null;
}

/** Where a tree node stands against the client's own menu: same place, moved, or added (proposed) by us. */
export type SitePlacement = 'same' | 'moved' | 'added';

/** Where a node came from: scraped from the client's own site, or proposed by an AI system / a person. */
export type SubcategorySource = 'client_site' | 'ai' | 'human';

export interface Project {
  id: number;
  name: string;
  client: Site;
  competitors: Site[];
  root_subcategory: Ref;
}

export interface KeywordSummary {
  keywords: number;
  search_volume: number;
  client_ranked: number;
  gap_keywords: number;
  gap_volume: number;
  /** null = the client isn't in the top 50 for any of the keywords. */
  client_best_position: number | null;
}

export interface SubcategoryNode {
  id: number;
  parent_id: number | null;
  /** Internal name (stable key). Show `display_name`. */
  name: string;
  /** The client's own label for the node, or `name` when it has none. */
  display_name: string;
  /** client_site = one of the client's own product types or menu nodes; ai / human = our proposal. */
  source: SubcategorySource;
  placement: SitePlacement;
  /** The client's own menu page for this node; null = no menu page. */
  url: string | null;
  /** Direct children; 0 = leaf. Numbers are rolled up over the node's subtree. */
  child_count: number;
  /** 0 = the project's root. */
  level: number;
  client_has_page: boolean;
  status: RankingStatus | null;
  coverage: Array<{ site_id: number; role: Role; pages: number; traffic: number }>;
  keywords: KeywordSummary;
}

export interface SubcategoryPage {
  /** The node the page is labelled with: this one or one under it. */
  subcategory: Ref;
  page_id: number;
  site_id: number;
  site_name: string;
  role: Role;
  url: string;
  breadcrumb: string[];
  /** AI mapper confidence, 0 to 1. */
  confidence: number | null;
  is_primary: boolean;
  traffic: number | null;
  ranking_keywords: number | null;
}

export interface SitePositions {
  site_id: number;
  role: Role;
  keywords_ranked: number;
  /** Over the ranked keywords only; null = ranks for none. */
  avg_position: number | null;
}

export interface SubcategoryDetail {
  id: number;
  name: string;
  display_name: string;
  source: SubcategorySource;
  placement: SitePlacement;
  /** The client's own menu page for this node, if it has one. */
  url: string | null;
  parent: Ref | null;
  children: Ref[];
  status: RankingStatus | null;
  keywords: KeywordSummary;
  positions: SitePositions[];
  pages: SubcategoryPage[];
}

export interface Position {
  site_id: number;
  position: number;
  page_type: string | null;
  title: string | null;
  display_url: string | null;
}

export interface KeywordRow {
  keyword_id: number;
  keyword: string;
  brand: string | null;
  /** null = no data from the provider. */
  search_volume: number | null;
  serp_features: string[];
  as_of: string;
  subcategories: Ref[];
  /** Only sites in the top 50. A missing site = not ranking. */
  positions: Position[];
  is_gap: boolean;
}

export interface KeywordPage {
  total: number;
  items: KeywordRow[];
}

export interface Recommendation {
  id: number;
  rec_type: 'content_gap' | 'structure' | 'page_fix' | 'proposed_subcategory';
  action_type: string;
  subcategory: Ref;
  page_id: number | null;
  proposed_name: string | null;
  title: string;
  evidence: string | null;
  score: number | null;
  source: string;
  status: string;
  details: Record<string, unknown>;
  in_plan: boolean;
  run_id: number | null;
}

export interface PlanItem {
  id: number;
  project_id: number;
  action_type: string;
  subcategory_id: number;
  proposed_name: string | null;
  page_id: number | null;
  recommendation_id: number | null;
  recommendation: string;
  evidence: string | null;
  status: 'todo' | 'in_progress' | 'done';
  owner: string | null;
  source: string;
}

export interface Change {
  /** 8.8 means +8.8%. */
  percent: number;
  direction: 'up' | 'down' | 'flat';
  /** The month it's compared with (first day, ISO date). */
  compared_to: string;
}

export interface Kpi {
  key: string;
  label: string;
  info: string;
  /** Raw number; null = no data source loaded yet. */
  value: number | null;
  change: Change | null;
  /** Show the organic/paid split under this tile. */
  split: boolean;
}

export interface Overview {
  site: Site;
  role: Role;
  /** Latest month in the data (first day, ISO date). The KPIs describe this month. */
  month: string;
  source: string;
  kpis: Kpi[];
  traffic_split: { organic: number; paid: number } | null;
  /** Parallel arrays, oldest month first. Raw visits. */
  traffic: { months: string[]; organic: number[]; paid: number[] };
  callouts: Array<{ key: string; text: string; action: string }>;
}
