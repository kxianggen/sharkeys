export { getComponentColours } from "./colour";
export {
  getComponentById,
  groupComponentsByCategory,
  listComponents,
  listComponentsByCategory,
  searchComponents,
  validateBuildSelectionFromIds,
  type ComponentSearchCriteria,
  type ComponentsByCategory,
} from "./repository";
export {
  fetchSupabaseCatalogComponents,
  getCatalogComponentById,
  getCatalogComponents,
  groupCatalogComponentsByCategory,
  listCatalogComponents,
  listCatalogComponentsByCategory,
  loadCatalogComponents,
  CATALOG_CACHE_TTL_MS,
  clearCatalogCache,
  mapSupabaseKeyboardComponentRow,
  searchCatalogComponents,
  validateCatalogBuildSelectionFromIds,
  type CatalogFallbackReason,
  type CatalogLoadResult,
  type CatalogSource,
  type SupabaseCatalogClient,
} from "./catalog-source";
