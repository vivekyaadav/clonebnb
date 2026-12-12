import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Serves MapLibre's web-worker bundle from the installed package. The bundler
 * cannot rewrite the library's own `import.meta.url` worker lookup, so the map
 * calls setWorkerUrl("/vendor/maplibre-gl-worker.mjs") instead. Serving it from
 * node_modules keeps it in lockstep with the installed maplibre-gl version.
 */
export async function GET() {
  const file = path.join(process.cwd(), "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
  return new Response(await readFile(file), {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
