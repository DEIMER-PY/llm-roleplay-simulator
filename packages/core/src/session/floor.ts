import type { Speaker } from "@sim/contracts";
import { FloorBusyError } from "../errors.ts";

/** The single "microphone" of a session: at most one speaker generates at a time. */
export class Floor {
  private current: Speaker | null = null;

  get holder(): Speaker | null {
    return this.current;
  }

  take(speaker: Speaker): void {
    if (this.current !== null) throw new FloorBusyError(this.current, speaker);
    this.current = speaker;
  }

  release(speaker: Speaker): void {
    if (this.current === speaker) this.current = null;
  }
}
