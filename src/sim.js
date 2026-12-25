// The rules of a run, with no graphics. Distances are metres, speeds m/s.
// `ahead` is how far something is in front of the player (negative = behind).

export const LANE = 3.5;
export const LANES = [-1.5, -0.5, 0.5, 1.5].map((n) => n * LANE);
export const EDGE = LANE * 2 - 1.1;
export const VIEW = 270;
const PLAYER = { w: 1.8, l: 4.2 };

export const KINDS = {
  sedan: { w: 1.8, l: 4.3 },
  cng: { w: 1.4, l: 2.8 },
  micro: { w: 1.9, l: 4.8 },
  truck: { w: 2.3, l: 7 },
  bus: { w: 2.4, l: 9.5 },
};
const MIX = ['sedan', 'sedan', 'sedan', 'cng', 'cng', 'cng', 'micro', 'micro', 'truck', 'bus'];
const LANE_SPEED = [22, 19.5, 17, 14.5]; // the left lane is the fast one

export class Run {
  constructor(stats, { storm = false, night = false, random = Math.random } = {}) {
    Object.assign(this, { stats, storm, night, random });
    this.x = LANES[2];
    this.lane = 2;
    this.side = 0; // sideways speed
    this.speed = 14;
    this.distance = 0;
    this.points = 0;
    this.coins = 0;
    this.close = 0;
    this.overtakes = 0;
    this.topSpeed = 0;
    this.combo = 0;
    this.comboTime = 0;
    this.crashed = false;
    this.traffic = [];
    this.coinItems = [];
    this.nextRow = 0;
    this.nextCoins = 60;
    this.id = 0;
    for (let d = 90; d < VIEW; d += 45) this.spawnRow(d);
  }

  get score() { return Math.floor(this.points); }
  get result() {
    const distance = Math.floor(this.distance);
    return {
      score: this.score, distance, coins: this.coins, close: this.close, overtakes: this.overtakes,
      kmh: Math.floor(this.topSpeed * 3.6), nightMetres: this.night ? distance : 0,
    };
  }

  // Never fills all four lanes, so there is always a way through.
  spawnRow(ahead) {
    const busy = 0.3 + Math.min(this.distance / 6000, 1) * 0.5;
    let n = 1;
    if (this.random() < busy) n++;
    if (this.random() < busy * 0.5) n++;
    const lanes = [0, 1, 2, 3];
    while (n-- > 0) {
      const lane = lanes.splice(Math.floor(this.random() * lanes.length), 1)[0];
      const kind = MIX[Math.floor(this.random() * MIX.length)];
      const at = ahead + this.random() * 14;
      if (this.traffic.some((t) => t.lane === lane && Math.abs(t.ahead - at) < 18)) continue;
      this.traffic.push({
        id: this.id++, kind, lane, x: LANES[lane] + (this.random() - 0.5) * 0.5, ahead: at,
        cruise: LANE_SPEED[lane] + (this.random() - 0.5) * 3, speed: LANE_SPEED[lane],
        w: KINDS[kind].w, l: KINDS[kind].l, look: this.random(),
      });
    }
  }

  spawnCoins() {
    const lane = Math.floor(this.random() * 4);
    const n = 5 + Math.floor(this.random() * 4);
    for (let i = 0; i < n; i++) this.coinItems.push({ x: LANES[lane], ahead: VIEW + i * 6 });
  }

  // input: { steer: -1..1, gas, brake, laneMode }. Returns the events of this step.
  step(dt, input) {
    const events = [];
    if (this.crashed) return events;
    const { top, accel, grip } = this.stats;

    if (input.brake) this.speed -= 26 * dt;
    else if (input.gas) this.speed += accel * (1 - this.speed / top) * dt * 1.6;
    else this.speed -= 3.5 * dt;
    this.speed = Math.min(Math.max(this.speed, 0), top);
    this.topSpeed = Math.max(this.topSpeed, this.speed);

    const hold = grip * (this.storm ? 0.85 : 1) * Math.min(this.speed / 12, 1);
    if (input.laneMode) {
      const gap = LANES[this.lane] - this.x;
      this.side = Math.max(-1, Math.min(1, gap / 1.1)) * hold * 1.4;
      if (Math.abs(this.side * dt) > Math.abs(gap)) this.side = gap / dt;
    } else {
      this.side += (input.steer * hold - this.side) * Math.min(1, 11 * dt);
    }
    this.x += this.side * dt;
    if (Math.abs(this.x) > EDGE) { this.x = Math.sign(this.x) * EDGE; this.side = 0; }
    if (!input.laneMode) this.lane = LANES.reduce((b, x, i) => (Math.abs(x - this.x) < Math.abs(LANES[b] - this.x) ? i : b), 0);

    const moved = this.speed * dt;
    this.distance += moved;
    this.points += moved * (this.storm ? 1.25 : 1);
    this.comboTime -= dt;
    if (this.comboTime <= 0) this.combo = 0;

    this.moveTraffic(dt, events);
    this.moveCoins(moved, events);

    // Rows follow how fast the player gains on traffic, so waiting never piles cars up.
    this.nextRow -= Math.max(this.speed - 18, 0) * dt;
    if (this.nextRow <= 0) {
      this.spawnRow(VIEW);
      this.nextRow = 48 - Math.min(this.distance / 6000, 1) * 16 + this.random() * 12;
    }
    this.nextCoins -= moved;
    if (this.nextCoins <= 0) { this.spawnCoins(); this.nextCoins = 110 + this.random() * 90; }
    return events;
  }

  moveTraffic(dt, events) {
    for (const t of this.traffic) {
      let want = t.cruise;
      for (const o of this.traffic) {
        const gap = o.ahead - t.ahead;
        if (o !== t && o.lane === t.lane && gap > 0 && gap < (o.l + t.l) / 2 + 7) want = Math.min(want, o.speed - 1);
      }
      // Vehicles behind the player keep their distance instead of ramming.
      const beside = Math.abs(t.x - this.x) < (t.w + PLAYER.w) / 2 + 0.4;
      if (beside && t.ahead < 0 && -t.ahead < (t.l + PLAYER.l) / 2 + 8) {
        want = Math.min(want, this.speed - 1);
        t.speed = Math.min(t.speed, this.speed);
      }
      t.speed += (want - t.speed) * Math.min(1, 4 * dt);
      const before = t.ahead;
      t.ahead += (Math.max(t.speed, 0) - this.speed) * dt;

      const sideGap = Math.abs(t.x - this.x) - (t.w + PLAYER.w) / 2;
      if (sideGap < -0.12 && Math.abs(t.ahead) < (t.l + PLAYER.l) / 2 - 0.15) {
        this.crashed = true;
        events.push({ type: 'crash', x: (t.x + this.x) / 2, ahead: t.ahead, speed: t.speed });
        return;
      }
      if (before > 0 && t.ahead <= 0 && !t.passed) {
        t.passed = true;
        this.overtakes++;
        if (sideGap < 1.05 && this.speed > 24) {
          this.close++;
          this.combo = Math.min(this.combo + 1, 5);
          this.comboTime = 3.5;
          this.points += 50 * this.combo;
          events.push({ type: 'close', combo: this.combo, bonus: 50 * this.combo, right: t.x > this.x });
        }
      }
    }
    this.traffic = this.traffic.filter((t) => t.ahead > -30 && t.ahead < VIEW + 90);
  }

  moveCoins(moved, events) {
    this.coinItems = this.coinItems.filter((c) => {
      c.ahead -= moved;
      if (Math.abs(c.x - this.x) < 1.6 && Math.abs(c.ahead) < 2.3) {
        this.coins++;
        events.push({ type: 'coin' });
        return false;
      }
      return c.ahead > -10;
    });
  }

  changeLane(dir) { this.lane = Math.max(0, Math.min(3, this.lane + dir)); }
}
