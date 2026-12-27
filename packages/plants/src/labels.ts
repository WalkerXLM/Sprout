import type { PlantState } from "sprout-growth";

export interface PlantLabels extends Record<PlantState, string> {
  dormant: string;
  species: string;
  /** Why the plant is dormant. */
  staleReason: string;
  entryReason: string;
}

export const DEFAULT_LABELS: Readonly<PlantLabels> = {
  blooming: "Florece",
  growing: "Crece",
  sprout: "Brote",
  wilting: "Marchita",
  rotten: "Podrida",
  dormant: "Dormida",
  species: "Margarita",
  staleReason: "Sin precio reciente",
  entryReason: "Sin precio al plantar",
};
