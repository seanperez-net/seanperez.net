/**
 * This is the base config for vite.
 * When building, the adapter config is used which loads this file and extends it.
 */
import { fileURLToPath } from "node:url";
import { qwikVite } from "@qwik.dev/core/optimizer";
import { qwikMcp } from "@qwik.dev/mcp";
import { qwikRouter } from "@qwik.dev/router/vite";
import { defineConfig, type UserConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import pkg from "./package.json";
import tailwindcss from "@tailwindcss/vite";
type PkgDep = Record<string, string>;
const { dependencies = {}, devDependencies = {} } = pkg as any as {
  dependencies: PkgDep;
  devDependencies: PkgDep;
  [key: string]: unknown;
};
errorOnDuplicatesPkgDeps(devDependencies, dependencies);

/**
 * Dev only: `platform.env` from `.dev.vars` (secrets), emulated locally
 * (https://next.qwik.dev/docs/deployments/cloudflare-workers/#vite-configuration). A build must not
 * start the emulator, so wrangler is only imported under `vite dev`. As apps/admin, minus its D1.
 */
let platform = {};
/** Dev only: where `/rover/live` (the live WebSocket) goes: the bridge (`.dev.vars` ROVER_BRIDGE_URL). */
let bridgeUrl = "";
if (process.env.NODE_ENV === "development") {
  // Secrets from `.dev.vars`; no D1 or Durable Object here (nothing stored).
  const { getPlatformProxy } = await import("wrangler");
  const proxy = await getPlatformProxy();
  platform = proxy;
  bridgeUrl = String(
    (proxy.env as Record<string, unknown>).ROVER_BRIDGE_URL ?? "",
  );
}
/**
 * Note that Vite normally starts from `index.html` but the qwikRouter plugin makes start at `src/entry.ssr.tsx` instead.
 */

export default defineConfig(({ command, mode }): UserConfig => {
  return {
    plugins: [
      qwikMcp(),
      qwikRouter({ platform }),
      // Departure (QWIK-DEFAULTS.md 2026-11-25, "Valibot replaces zod"): router rc.5's `valibot$`
      // throws at module load without the `valibot` experimental feature.
      qwikVite({ experimental: ["valibot"] }),
      tsconfigPaths({ root: "." }),
      tailwindcss(),
    ],
    // This tells Vite which dependencies to pre-build in dev mode.
    optimizeDeps: {
      // Put problematic deps that break bundling here, mostly those with binaries.
      // For example ['better-sqlite3'] if you use that in server functions.
      exclude: [],
    },
    /**
     * This is an advanced setting. It improves the bundling of your server code. To use it, make sure you understand when your consumed packages are dependencies or dev dependencies. (otherwise things will break in production)
     */
    // ssr:
    //   command === "build" && mode === "production"
    //     ? {
    //         // All dev dependencies should be bundled in the server build
    //         noExternal: Object.keys(devDependencies),
    //         // Anything marked as a dependency will not be bundled
    //         // These should only be production binary deps (including deps of deps), CLI deps, and their module graph
    //         // If a dep-of-dep needs to be external, add it here
    //         // For example, if something uses `bcrypt` but you don't have it as a dep, you can write
    //         // external: [...Object.keys(dependencies), 'bcrypt']
    //         external: Object.keys(dependencies),
    //       }
    //     : undefined,
    server: {
      // This app's own port: the site is 5173, the UI playground 5174, the chat package 5175, the
      // admin 5180. strictPort: fail rather than drift onto another app's port.
      port: 5181,
      strictPort: true,
      headers: {
        // Don't cache the server response in dev mode
        "Cache-Control": "public, max-age=0",
      },
      // Dev: the live WebSocket straight to the bridge (production: the Worker passes it through
      // the tunnel after checking Access, `src/entry.cloudflare-pages.tsx`).
      proxy: bridgeUrl
        ? {
            "/rover/live": {
              target: bridgeUrl.replace(/^http/, "ws"),
              ws: true,
              rewrite: () => "/api/live",
            },
          }
        : undefined,
    },
    preview: {
      headers: {
        // Do cache the server response in preview (non-adapter production build)
        "Cache-Control": "public, max-age=600",
      },
    },
  };
});
// *** utils ***
/**
 * Function to identify duplicate dependencies and throw an error
 * @param {Object} devDependencies - List of development dependencies
 * @param {Object} dependencies - List of production dependencies
 */
function errorOnDuplicatesPkgDeps(
  devDependencies: PkgDep,
  dependencies: PkgDep,
) {
  let msg = "";
  // Create an array 'duplicateDeps' by filtering devDependencies.
  // If a dependency also exists in dependencies, it is considered a duplicate.
  const duplicateDeps = Object.keys(devDependencies).filter(
    (dep) => dependencies[dep],
  );
  // Format the error message with the duplicates list.
  // The `join` function is used to represent the elements of the 'duplicateDeps' array as a comma-separated string.
  msg = `
    Warning: The dependency "${duplicateDeps.join(", ")}" is listed in both "devDependencies" and "dependencies".
    Please keep each dependency in only one of them
  `;
  // Throw an error with the constructed message.
  if (duplicateDeps.length > 0) {
    throw new Error(msg);
  }
}
