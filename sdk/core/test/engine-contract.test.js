import { FakeEngine } from "../src/index.js";
import { registerEngineContractTests } from "../testkit/engine-contract.js";

registerEngineContractTests("FakeEngine", () => new FakeEngine({ durationMs: 60_000 }));
