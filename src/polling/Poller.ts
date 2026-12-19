/**
 * Runs a task every interval as a timer chain: the next wait starts only after the task settles, so runs never
 * overlap. `start` replaces the task; a run still in flight from an earlier `start` schedules nothing when it ends.
 */
export class Poller {
  private run: (() => Promise<void>) | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private generation = 0;
  private inFlight = false;

  constructor(private readonly intervalMs: number) {}

  /** Starts polling `run`, first after one interval. */
  start(run: () => Promise<void>): void {
    this.stop();
    this.run = run;
    this.schedule(this.generation);
  }

  /** Stops polling. */
  stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.run = null;
    this.inFlight = false;
    this.generation += 1;
  }

  /** Runs now, unless stopped or a run is already in flight; the interval restarts afterwards. */
  triggerNow(): void {
    if (this.run === null || this.inFlight) {
      return;
    }

    clearTimeout(this.timer);
    void this.execute(this.generation);
  }

  private schedule(generation: number): void {
    this.timer = setTimeout(() => { void this.execute(generation); }, this.intervalMs);
  }

  private async execute(generation: number): Promise<void> {
    const run = this.run;
    if (run === null || generation !== this.generation) {
      return;
    }

    this.inFlight = true;
    await run().catch(() => undefined);
    if (generation === this.generation) {
      this.inFlight = false;
      this.schedule(generation);
    }
  }
}
