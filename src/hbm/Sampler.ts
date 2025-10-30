/**
 * 采样器实现
 * 负责从各种概率分布中采样数值
 */

import { BehaviorDistribution, ISampler } from './types';

export class Sampler implements ISampler {
  private rng: () => number;

  constructor(seed?: number) {
    // 如果提供种子，使用可重现的随机数生成器
    if (seed !== undefined) {
      this.rng = this.createSeededRNG(seed);
    } else {
      this.rng = Math.random;
    }
  }

  /**
   * 创建基于种子的随机数生成器
   */
  private createSeededRNG(seed: number): () => number {
    let state = seed;
    return () => {
      // 简单的线性同余生成器
      state = (state * 1664525 + 1013904223) % 0x100000000;
      return state / 0x100000000;
    };
  }

  /**
   * 从分布中采样一个值
   */
  sample(distribution: BehaviorDistribution): number {
    const { type, mean, variance, min, max, customSampler } = distribution;

    let value: number;

    switch (type) {
      case 'normal':
        value = this.sampleNormal(mean, variance);
        break;
      
      case 'uniform':
        value = this.sampleUniform(min, max);
        break;
      
      case 'exponential':
        value = this.sampleExponential(mean);
        break;
      
      case 'custom':
        if (customSampler) {
          value = customSampler();
        } else {
          throw new Error('Custom distribution requires customSampler function');
        }
        break;
      
      default:
        throw new Error(`Unknown distribution type: ${type}`);
    }

    // 确保值在指定范围内
    return Math.max(min, Math.min(max, value));
  }

  /**
   * 正态分布采样 (Box-Muller变换)
   */
  private sampleNormal(mean: number, stdDev: number): number {
    // 使用Box-Muller变换生成正态分布随机数
    if (!this.spareNormal) {
      const u1 = this.rng();
      const u2 = this.rng();
      
      const z0 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      const z1 = Math.sqrt(-2 * Math.log(u1)) * Math.sin(2 * Math.PI * u2);
      
      this.spareNormal = z1;
      return mean + stdDev * z0;
    } else {
      const spare = this.spareNormal;
      this.spareNormal = null;
      return mean + stdDev * spare;
    }
  }

  private spareNormal: number | null = null;

  /**
   * 均匀分布采样
   */
  sampleUniform(min: number, max: number): number {
    return min + this.rng() * (max - min);
  }

  /**
   * 指数分布采样
   */
  private sampleExponential(lambda: number): number {
    return -Math.log(1 - this.rng()) / lambda;
  }

  /**
   * 采样坐标偏移
   */
  sampleCoordinateOffset(maxOffset: number): { x: number; y: number } {
    // 在圆形区域内均匀采样
    const angle = this.rng() * 2 * Math.PI;
    const radius = Math.sqrt(this.rng()) * maxOffset;
    
    return {
      x: Math.round(radius * Math.cos(angle)),
      y: Math.round(radius * Math.sin(angle))
    };
  }

  /**
   * 采样布尔值(基于概率)
   */
  sampleBoolean(probability: number): boolean {
    return this.rng() < probability;
  }

  /**
   * 采样枚举值
   */
  sampleEnum<T>(options: T[], weights?: number[]): T {
    if (options.length === 0) {
      throw new Error('Options array cannot be empty');
    }

    if (!weights) {
      // 均匀分布
      const index = Math.floor(this.rng() * options.length);
      return options[index];
    }

    if (weights.length !== options.length) {
      throw new Error('Weights array length must match options array length');
    }

    // 加权随机选择
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    let random = this.rng() * totalWeight;

    for (let i = 0; i < options.length; i++) {
      random -= weights[i];
      if (random <= 0) {
        return options[i];
      }
    }

    // 兜底返回最后一个选项
    return options[options.length - 1];
  }

  /**
   * 采样时间间隔序列
   * 用于生成打字时的字符间隔序列
   */
  sampleIntervalSequence(
    baseDistribution: BehaviorDistribution,
    count: number,
    correlation: number = 0.3
  ): number[] {
    const intervals: number[] = [];
    let previousValue = this.sample(baseDistribution);
    intervals.push(previousValue);

    for (let i = 1; i < count; i++) {
      // 引入时间相关性，避免完全随机
      const newSample = this.sample(baseDistribution);
      const correlatedValue = correlation * previousValue + (1 - correlation) * newSample;
      intervals.push(Math.max(0, correlatedValue));
      previousValue = correlatedValue;
    }

    return intervals;
  }

  /**
   * 采样轨迹点序列
   * 用于生成滑动轨迹
   */
  sampleTrajectory(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    jitterLevel: number = 0.1
  ): Array<{ x: number; y: number; timestamp: number }> {
    const points: Array<{ x: number; y: number; timestamp: number }> = [];
    const distance = Math.sqrt((endX - startX) ** 2 + (endY - startY) ** 2);
    const steps = Math.max(5, Math.floor(distance / 10)); // 每10像素一个点
    
    const baseTimestamp = Date.now();
    
    for (let i = 0; i <= steps; i++) {
      const progress = i / steps;
      
      // 基础插值
      const baseX = startX + (endX - startX) * progress;
      const baseY = startY + (endY - startY) * progress;
      
      // 添加抖动
      const jitterX = (this.rng() - 0.5) * jitterLevel * distance * 0.1;
      const jitterY = (this.rng() - 0.5) * jitterLevel * distance * 0.1;
      
      points.push({
        x: Math.round(baseX + jitterX),
        y: Math.round(baseY + jitterY),
        timestamp: baseTimestamp + i * 16 // 约60fps
      });
    }
    
    return points;
  }

  /**
   * 重置随机数生成器
   */
  reset(seed?: number): void {
    if (seed !== undefined) {
      this.rng = this.createSeededRNG(seed);
    } else {
      this.rng = Math.random;
    }
    this.spareNormal = null;
  }
}
