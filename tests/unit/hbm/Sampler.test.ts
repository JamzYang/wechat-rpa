/**
 * Sampler单元测试
 */

import { Sampler } from '../../../src/hbm/Sampler';
import { BehaviorDistribution } from '../../../src/hbm/types';

describe('Sampler', () => {
  let sampler: Sampler;

  beforeEach(() => {
    sampler = new Sampler(12345); // 使用固定种子确保测试可重现
  });

  describe('构造函数', () => {
    it('应该创建带种子的采样器', () => {
      const seededSampler = new Sampler(123);
      expect(seededSampler).toBeInstanceOf(Sampler);
    });

    it('应该创建无种子的采样器', () => {
      const randomSampler = new Sampler();
      expect(randomSampler).toBeInstanceOf(Sampler);
    });
  });

  describe('正态分布采样', () => {
    it('应该从正态分布中采样', () => {
      const distribution: BehaviorDistribution = {
        type: 'normal',
        mean: 100,
        variance: 20,
        min: 50,
        max: 150
      };

      const samples: number[] = [];
      for (let i = 0; i < 1000; i++) {
        samples.push(sampler.sample(distribution));
      }

      // 检查样本均值接近期望值
      const sampleMean = samples.reduce((sum, val) => sum + val, 0) / samples.length;
      expect(sampleMean).toBeCloseTo(100, -1); // 允许更大的误差，因为使用固定种子

      // 检查所有样本都在范围内
      samples.forEach(sample => {
        expect(sample).toBeGreaterThanOrEqual(50);
        expect(sample).toBeLessThanOrEqual(150);
      });
    });
  });

  describe('均匀分布采样', () => {
    it('应该从均匀分布中采样', () => {
      const distribution: BehaviorDistribution = {
        type: 'uniform',
        mean: 0, // 对均匀分布，mean参数不使用
        variance: 0,
        min: 10,
        max: 20
      };

      const samples: number[] = [];
      for (let i = 0; i < 1000; i++) {
        samples.push(sampler.sample(distribution));
      }

      // 检查所有样本都在范围内
      samples.forEach(sample => {
        expect(sample).toBeGreaterThanOrEqual(10);
        expect(sample).toBeLessThanOrEqual(20);
      });

      // 检查分布相对均匀
      const sampleMean = samples.reduce((sum, val) => sum + val, 0) / samples.length;
      expect(sampleMean).toBeCloseTo(15, 0.5); // 均匀分布的均值应该接近中点
    });
  });

  describe('指数分布采样', () => {
    it('应该从指数分布中采样', () => {
      const distribution: BehaviorDistribution = {
        type: 'exponential',
        mean: 2, // lambda参数
        variance: 0,
        min: 0,
        max: 10
      };

      const samples: number[] = [];
      for (let i = 0; i < 1000; i++) {
        samples.push(sampler.sample(distribution));
      }

      // 检查所有样本都在范围内
      samples.forEach(sample => {
        expect(sample).toBeGreaterThanOrEqual(0);
        expect(sample).toBeLessThanOrEqual(10);
      });

      // 指数分布应该有更多小值
      const smallValues = samples.filter(s => s < 1).length;
      const largeValues = samples.filter(s => s > 5).length;
      expect(smallValues).toBeGreaterThan(largeValues);
    });
  });

  describe('自定义分布采样', () => {
    it('应该使用自定义采样函数', () => {
      const distribution: BehaviorDistribution = {
        type: 'custom',
        mean: 0,
        variance: 0,
        min: 0,
        max: 100,
        customSampler: () => 42 // 总是返回42
      };

      const sample = sampler.sample(distribution);
      expect(sample).toBe(42);
    });

    it('应该在没有自定义采样函数时抛出错误', () => {
      const distribution: BehaviorDistribution = {
        type: 'custom',
        mean: 0,
        variance: 0,
        min: 0,
        max: 100
      };

      expect(() => sampler.sample(distribution)).toThrow('Custom distribution requires customSampler function');
    });
  });

  describe('坐标偏移采样', () => {
    it('应该生成圆形区域内的坐标偏移', () => {
      const maxOffset = 10;
      const offsets: Array<{ x: number; y: number }> = [];

      for (let i = 0; i < 100; i++) {
        offsets.push(sampler.sampleCoordinateOffset(maxOffset));
      }

      // 检查所有偏移都在圆形区域内
      offsets.forEach(offset => {
        const distance = Math.sqrt(offset.x * offset.x + offset.y * offset.y);
        expect(distance).toBeLessThanOrEqual(maxOffset);
      });

      // 检查坐标是整数
      offsets.forEach(offset => {
        expect(Number.isInteger(offset.x)).toBe(true);
        expect(Number.isInteger(offset.y)).toBe(true);
      });
    });
  });

  describe('布尔值采样', () => {
    it('应该根据概率采样布尔值', () => {
      const results: boolean[] = [];
      const probability = 0.3;

      for (let i = 0; i < 1000; i++) {
        results.push(sampler.sampleBoolean(probability));
      }

      const trueCount = results.filter(r => r).length;
      const actualProbability = trueCount / results.length;

      // 检查实际概率接近期望概率
      expect(actualProbability).toBeCloseTo(probability, 1);
    });

    it('应该在概率为0时总是返回false', () => {
      for (let i = 0; i < 100; i++) {
        expect(sampler.sampleBoolean(0)).toBe(false);
      }
    });

    it('应该在概率为1时总是返回true', () => {
      for (let i = 0; i < 100; i++) {
        expect(sampler.sampleBoolean(1)).toBe(true);
      }
    });
  });

  describe('枚举值采样', () => {
    it('应该均匀采样枚举值', () => {
      const options = ['A', 'B', 'C'];
      const results: string[] = [];

      for (let i = 0; i < 300; i++) {
        results.push(sampler.sampleEnum(options));
      }

      // 检查所有结果都是有效选项
      results.forEach(result => {
        expect(options).toContain(result);
      });

      // 检查分布相对均匀
      const counts = { A: 0, B: 0, C: 0 };
      results.forEach(result => {
        counts[result as keyof typeof counts]++;
      });

      Object.values(counts).forEach(count => {
        expect(count).toBeGreaterThan(80); // 每个选项至少出现80次
        expect(count).toBeLessThan(120);   // 每个选项最多出现120次
      });
    });

    it('应该根据权重采样枚举值', () => {
      const options = ['A', 'B', 'C'];
      const weights = [1, 2, 7]; // C的权重最高
      const results: string[] = [];

      for (let i = 0; i < 1000; i++) {
        results.push(sampler.sampleEnum(options, weights));
      }

      const counts = { A: 0, B: 0, C: 0 };
      results.forEach(result => {
        counts[result as keyof typeof counts]++;
      });

      // C应该出现最多，A应该出现最少
      expect(counts.C).toBeGreaterThan(counts.B);
      expect(counts.B).toBeGreaterThan(counts.A);
    });

    it('应该在选项为空时抛出错误', () => {
      expect(() => sampler.sampleEnum([])).toThrow('Options array cannot be empty');
    });

    it('应该在权重数组长度不匹配时抛出错误', () => {
      const options = ['A', 'B'];
      const weights = [1, 2, 3]; // 长度不匹配

      expect(() => sampler.sampleEnum(options, weights)).toThrow('Weights array length must match options array length');
    });
  });

  describe('时间间隔序列采样', () => {
    it('应该生成相关的时间间隔序列', () => {
      const baseDistribution: BehaviorDistribution = {
        type: 'normal',
        mean: 100,
        variance: 20,
        min: 50,
        max: 150
      };

      const intervals = sampler.sampleIntervalSequence(baseDistribution, 10, 0.5);

      expect(intervals).toHaveLength(10);
      intervals.forEach(interval => {
        expect(interval).toBeGreaterThanOrEqual(0);
      });

      // 检查相邻间隔之间有一定相关性
      let correlationSum = 0;
      for (let i = 1; i < intervals.length; i++) {
        const correlation = Math.abs(intervals[i] - intervals[i-1]) / intervals[i-1];
        correlationSum += correlation;
      }
      const avgCorrelation = correlationSum / (intervals.length - 1);
      expect(avgCorrelation).toBeLessThan(1); // 相关性应该使变化不那么剧烈
    });
  });

  describe('轨迹采样', () => {
    it('应该生成从起点到终点的轨迹', () => {
      const startX = 0, startY = 0;
      const endX = 100, endY = 100;
      const jitterLevel = 0.1;

      const trajectory = sampler.sampleTrajectory(startX, startY, endX, endY, jitterLevel);

      expect(trajectory.length).toBeGreaterThan(5);

      // 检查起点和终点
      expect(trajectory[0].x).toBeCloseTo(startX, 0);
      expect(trajectory[0].y).toBeCloseTo(startY, 0);
      expect(trajectory[trajectory.length - 1].x).toBeCloseTo(endX, 1);
      expect(trajectory[trajectory.length - 1].y).toBeCloseTo(endY, 1);

      // 检查时间戳递增
      for (let i = 1; i < trajectory.length; i++) {
        expect(trajectory[i].timestamp).toBeGreaterThan(trajectory[i-1].timestamp);
      }

      // 检查坐标是整数
      trajectory.forEach(point => {
        expect(Number.isInteger(point.x)).toBe(true);
        expect(Number.isInteger(point.y)).toBe(true);
      });
    });
  });

  describe('重置功能', () => {
    it('应该重置随机数生成器', () => {
      const sampler1 = new Sampler(123);
      const sampler2 = new Sampler(123);

      // 生成一些随机数
      sampler1.sampleUniform(0, 100);
      sampler1.sampleUniform(0, 100);

      // 重置第一个采样器
      sampler1.reset(123);

      // 现在两个采样器应该生成相同的序列
      const value1 = sampler1.sampleUniform(0, 100);
      const value2 = sampler2.sampleUniform(0, 100);

      expect(value1).toBeCloseTo(value2, 10);
    });
  });

  describe('错误处理', () => {
    it('应该在未知分布类型时抛出错误', () => {
      const distribution = {
        type: 'unknown' as any,
        mean: 100,
        variance: 20,
        min: 50,
        max: 150
      };

      expect(() => sampler.sample(distribution)).toThrow('Unknown distribution type: unknown');
    });
  });
});
