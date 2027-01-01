/**
 * Gate controller abstraction.
 *
 * A controller result describes what the adapter knows. `physical_proof` is
 * true only when a real hardware adapter supplies confirmed evidence. Neither
 * the manual queue nor the simulator may claim the barrier physically opened.
 */

export type ControllerType = "manual" | "simulated";

export interface ControllerCommand {
  id: string;
  gateId: string;
  deviceId: string | null;
  decisionId: string;
  commandType: "UNLOCK" | "DENY" | "STATUS";
  idempotencyKey: string;
  requestedAt: string;
}

export interface ControllerResult {
  status: "QUEUED" | "SENT" | "ACKNOWLEDGED" | "FAILED" | "REJECTED" | "EXPIRED";
  physicalProof: boolean;
  errorCode?: string;
  errorMessage?: string;
}

export interface GateController {
  readonly type: ControllerType;
  execute(command: ControllerCommand): Promise<ControllerResult>;
}

/**
 * Manual controller: writes a durable command for an operator/device to pick
 * up. It never opens a barrier itself and never claims physical proof.
 */
export class ManualGateController implements GateController {
  readonly type = "manual" as const;

  async execute(_command: ControllerCommand): Promise<ControllerResult> {
    return { status: "QUEUED", physicalProof: false };
  }
}

/**
 * Test/simulator adapter. It acknowledges commands deterministically without
 * touching hardware. physicalProof stays false because a simulation is not
 * hardware evidence.
 */
export class SimulatedGateController implements GateController {
  readonly type = "simulated" as const;
  private failuresRemaining: number;

  constructor(options: { failures?: number } = {}) {
    this.failuresRemaining = Math.max(0, options.failures ?? 0);
  }

  async execute(_command: ControllerCommand): Promise<ControllerResult> {
    if (this.failuresRemaining > 0) {
      this.failuresRemaining -= 1;
      return {
        status: "FAILED",
        physicalProof: false,
        errorCode: "SIMULATED_CONTROLLER_FAILURE",
        errorMessage: "Simulated controller failure injected by test adapter.",
      };
    }
    return { status: "ACKNOWLEDGED", physicalProof: false };
  }
}

export function createGateController(type: ControllerType): GateController {
  return type === "simulated" ? new SimulatedGateController() : new ManualGateController();
}
