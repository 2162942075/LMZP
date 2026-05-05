import { LMZPlayerError, PlayerErrorCode } from "./errors.js";
import { CapabilityRegistry } from "./capability-registry.js";

export class EngineSelector {
  constructor(options = {}) {
    this.registry = options.registry ?? new CapabilityRegistry(options.engines ?? []);
  }

  select(resolvedSource) {
    const compatible = this.registry.findCompatibleEngines(resolvedSource);
    if (compatible.length === 0) {
      throw new LMZPlayerError(
        PlayerErrorCode.CODEC_UNSUPPORTED,
        `No compatible engine found for source type: ${resolvedSource.engineSource.type}`
      );
    }

    return compatible[0];
  }

  selectAll(resolvedSource) {
    const compatible = this.registry.findCompatibleEngines(resolvedSource);
    if (compatible.length === 0) {
      throw new LMZPlayerError(
        PlayerErrorCode.CODEC_UNSUPPORTED,
        `No compatible engine found for source type: ${resolvedSource.engineSource.type}`
      );
    }

    return compatible;
  }

  getCapabilities() {
    return this.registry.getCapabilities();
  }
}
