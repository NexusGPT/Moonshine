// Fixture: a test file beside route files. The router must skip it; loaded, it would add a route.
export const routes = [{ method: "GET", path: "/api/from-test-file", handler: () => ({ loaded: true }) }];
