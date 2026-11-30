class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const jitter = 0.94 + Math.random() * 0.12;

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq * jitter), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq * jitter), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playAttack(style: 'melee' | 'fire' | 'arrow'): void {
    if (style === 'melee') {
      this.tone(185, 72, 0.11, 'sawtooth', 0.08);
    } else if (style === 'fire') {
      this.tone(320, 140, 0.14, 'triangle', 0.07);
    } else {
      this.tone(540, 210, 0.09, 'triangle', 0.06);
    }
  }

  public playHit(isCrit: boolean): void {
    if (isCrit) {
      this.tone(240, 65, 0.16, 'sawtooth', 0.12);
      this.tone(680, 420, 0.12, 'triangle', 0.07, 0.02);
    } else {
      this.tone(160, 80, 0.08, 'square', 0.05);
    }
  }

  public playKill(): void {
    this.tone(150, 48, 0.2, 'sawtooth', 0.09);
  }

  public playPlayerHurt(): void {
    this.tone(125, 55, 0.18, 'sawtooth', 0.11);
  }

  public playDash(): void {
    this.tone(260, 520, 0.12, 'sine', 0.06);
  }

  public playSkillHeavy(): void {
    this.tone(190, 52, 0.28, 'sawtooth', 0.12);
    this.tone(420, 160, 0.22, 'triangle', 0.08, 0.03);
  }

  public playTelegraph(): void {
    this.tone(220, 440, 0.24, 'sine', 0.04);
  }

  public playLoot(isHighRarity: boolean): void {
    if (isHighRarity) {
      this.tone(587, 587, 0.18, 'triangle', 0.09, 0);
      this.tone(880, 880, 0.24, 'triangle', 0.09, 0.08);
      this.tone(1174, 1174, 0.32, 'sine', 0.08, 0.16);
    } else {
      this.tone(520, 680, 0.1, 'sine', 0.05);
    }
  }

  public playWarHorn(): void {
    this.tone(146, 154, 0.45, 'sawtooth', 0.09, 0);
    this.tone(220, 224, 0.55, 'triangle', 0.09, 0.08);
  }

  public playLevelUp(): void {
    this.tone(440, 440, 0.18, 'triangle', 0.09, 0);
    this.tone(554, 554, 0.2, 'triangle', 0.09, 0.1);
    this.tone(659, 659, 0.28, 'triangle', 0.1, 0.2);
    this.tone(880, 880, 0.4, 'sine', 0.1, 0.3);
  }

  public playVictory(): void {
    this.tone(392, 392, 0.2, 'triangle', 0.09, 0);
    this.tone(494, 494, 0.2, 'triangle', 0.09, 0.14);
    this.tone(587, 587, 0.24, 'triangle', 0.1, 0.28);
    this.tone(784, 784, 0.5, 'sine', 0.11, 0.42);
  }

  public playDefeat(): void {
    this.tone(246, 220, 0.28, 'sawtooth', 0.09, 0);
    this.tone(196, 146, 0.38, 'sawtooth', 0.09, 0.24);
    this.tone(130, 92, 0.55, 'triangle', 0.09, 0.52);
  }
}

export const soundEngine = new SoundEngine();
