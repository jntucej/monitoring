/**
 * Identity module — public domain-layer surface.
 *
 * Re-exports types, events, schemas, services, and repos so the API layer
 * and the Zustand store can import from one place.
 */

export * from "./types";
export * from "./events";
export * from "./schemas";
export * as services from "./services";
export { InMemoryIdentityRepos } from "./repositories";
export { seedDataset } from "./mock-data";
