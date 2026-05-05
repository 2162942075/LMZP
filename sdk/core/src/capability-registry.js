export class CapabilityRegistry {
  constructor(engines = []) {
    this.engines = [...engines];
  }

  registerEngine(engine) {
    this.engines.push(engine);
  }

  getCapabilities() {
    return this.engines.map((engine) => ({
      engine: engine.name ?? "unknown",
      capabilities: engine.getCapabilities()
    }));
  }

  findCompatibleEngines(resolvedSource) {
    return this.engines.filter((engine) => supportsSource(engine.getCapabilities(), resolvedSource.engineSource));
  }
}

export function supportsSource(capabilities, source) {
  if (!capabilities || !source) return false;

  if (source.type === "drm") {
    return Boolean(capabilities.drm && Object.keys(capabilities.drm).length > 0);
  }

  if (source.type === "adaptive_stream") {
    return supportsContainer(capabilities, source.format) || supportsContainer(capabilities, inferExtension(source));
  }

  const extension = inferExtension(source);
  if (!extension) return true;
  return supportsContainer(capabilities, extension);
}

function supportsContainer(capabilities, container) {
  if (!container) return true;
  return capabilities.containers?.includes(container.toLowerCase()) ?? true;
}

function inferExtension(source) {
  const value = source.uri ?? source.url ?? source.manifestUrl;
  if (!value || typeof value !== "string") return null;

  const clean = value.split("?")[0].split("#")[0];
  const match = clean.match(/\.([a-z0-9]+)$/i);
  return match?.[1]?.toLowerCase() ?? null;
}
