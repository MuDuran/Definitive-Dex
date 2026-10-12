/** Keep source-only encounter areas out of normal views when every row is excluded. */
export function filterCatchMapAreasForNormalEncounters<Area extends { id: number }, Row extends { areaId: number; game: string; excludedFromNormalViews?: boolean }>(
  areas: Area[],
  rows: Row[],
  game: string,
) {
  const sourceRows = rows.filter((row) => row.game === game);
  const normalAreaIds = new Set(sourceRows.filter((row) => !row.excludedFromNormalViews).map((row) => row.areaId));
  const sourceAreaIds = new Set(sourceRows.map((row) => row.areaId));
  return areas.filter((area) => !sourceAreaIds.has(area.id) || normalAreaIds.has(area.id));
}
