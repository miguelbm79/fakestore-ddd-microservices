/** A controllable clock: tests move time forward instead of waiting. */
export class FakeClock {
  private current = 1_000_000;

  public readonly now = (): number => this.current;

  public advance(ms: number): void {
    this.current += ms;
  }
}
