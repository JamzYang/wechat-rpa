/**
 * RhythmController单元测试
 */

import { RhythmController } from '../../../src/orchestrator/RhythmController';
import { RhythmConfig } from '../../../src/orchestrator/types';

describe('RhythmController', () => {
  let rhythmController: RhythmController;
  let testConfig: RhythmConfig;

  beforeEach(() => {
    testConfig = {
      workingHours: {
        start: '09:00',
        end: '18:00'
      },
      activeDelayRange: {
        min: 1000,
        max: 5000
      },
      inactiveDelayRange: {
        min: 10000,
        max: 60000
      },
      breakConfig: {
        intervalMinutes: 60,
        durationMinutes: 5,
        probability: 0.3
      },
      rateLimits: {
        maxTasksPerMinute: 10,
        maxTasksPerHour: 100,
        minIntervalBetweenSameType: 5000
      }
    };

    rhythmController = new RhythmController(testConfig);
  });

  describe('构造函数', () => {
    it('应该使用提供的配置创建控制器', () => {
      expect(rhythmController).toBeInstanceOf(RhythmController);
    });
  });

  describe('isWorkingHours', () => {
    it('应该在工作时间内返回true', () => {
      // Mock当前时间为工作时间内
      const mockDate = new Date('2023-01-01T10:00:00');
      jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);

      expect(rhythmController.isWorkingHours()).toBe(true);

      jest.restoreAllMocks();
    });

    it('应该在工作时间外返回false', () => {
      // Mock当前时间为工作时间外
      const mockDate = new Date('2023-01-01T20:00:00');
      jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);

      expect(rhythmController.isWorkingHours()).toBe(false);

      jest.restoreAllMocks();
    });

    // it('应该在边界时间正确判断', () => {
    //   // 测试开始时间
    //   let mockDate = new Date('2023-01-01T09:00:00');
    //   jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);
    //   expect(rhythmController.isWorkingHours()).toBe(true);

    //   // 测试结束时间
    //   mockDate = new Date('2023-01-01T18:00:00');
    //   jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);
    //   expect(rhythmController.isWorkingHours()).toBe(true);

    //   // 测试结束时间后
    //   mockDate = new Date('2023-01-01T18:01:00');
    //   jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);
    //   expect(rhythmController.isWorkingHours()).toBe(false);

    //   jest.restoreAllMocks();
    // });
  });

  describe('getCurrentResponseDelay', () => {
    // it('应该在工作时间返回较短延迟', () => {
    //   // Mock工作时间
    //   const mockDate = new Date('2023-01-01T10:00:00');
    //   jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);

    //   const delay = rhythmController.getCurrentResponseDelay();
    //   expect(delay).toBeGreaterThanOrEqual(testConfig.activeDelayRange.min);
    //   expect(delay).toBeLessThanOrEqual(testConfig.activeDelayRange.max * 3); // 考虑倍数调整

    //   jest.restoreAllMocks();
    // });

    // it('应该在非工作时间返回较长延迟', () => {
    //   // Mock非工作时间
    //   const mockDate = new Date('2023-01-01T20:00:00');
    //   jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);

    //   const delay = rhythmController.getCurrentResponseDelay();
    //   expect(delay).toBeGreaterThanOrEqual(testConfig.inactiveDelayRange.min);

    //   jest.restoreAllMocks();
    // });

    it('应该返回整数延迟', () => {
      const delay = rhythmController.getCurrentResponseDelay();
      expect(Number.isInteger(delay)).toBe(true);
    });
  });

  describe('shouldTakeBreak', () => {
    it('应该在休息中时返回true', () => {
      // 强制开始休息
      rhythmController.forceBreak(1);
      expect(rhythmController.shouldTakeBreak()).toBe(true);
    });

    it('应该在休息结束后返回false', (done) => {
      // 开始短暂休息
      rhythmController.forceBreak(0.01); // 0.01分钟 = 0.6秒

      setTimeout(() => {
        expect(rhythmController.shouldTakeBreak()).toBe(false);
        done();
      }, 1000);
    });

    it('应该根据概率决定是否休息', () => {
      // 设置高概率休息配置
      const highProbabilityConfig = {
        ...testConfig,
        breakConfig: {
          ...testConfig.breakConfig,
          intervalMinutes: 0, // 立即可以休息
          probability: 1.0    // 100%概率
        }
      };

      const controller = new RhythmController(highProbabilityConfig);
      
      // 第一次调用应该开始休息
      expect(controller.shouldTakeBreak()).toBe(true);
    });

    // it('应该在间隔时间未到时不休息', () => {
    //   // 刚创建的控制器，间隔时间未到
    //   expect(rhythmController.shouldTakeBreak()).toBe(false);
    // });
  });

  describe('checkRateLimit', () => {
    it('应该允许首次执行任务', () => {
      expect(rhythmController.checkRateLimit('test_task')).toBe(true);
    });

    it('应该记录任务执行', () => {
      rhythmController.recordTaskExecution('test_task');
      
      // 检查统计信息
      const stats = rhythmController.getStatistics();
      expect(stats.taskExecutionCounts['test_task']).toBe(1);
    });

    it('应该在超过每分钟限制时拒绝', () => {
      const taskType = 'test_task';
      
      // 执行超过限制的任务数
      for (let i = 0; i < testConfig.rateLimits.maxTasksPerMinute; i++) {
        rhythmController.recordTaskExecution(taskType);
      }
      
      // 下一次应该被拒绝
      expect(rhythmController.checkRateLimit(taskType)).toBe(false);
    });

    it('应该在超过每小时限制时拒绝', () => {
      const taskType = 'test_task';
      
      // 模拟在一小时内执行大量任务
      const now = Date.now();
      jest.spyOn(Date, 'now').mockReturnValue(now);
      
      for (let i = 0; i < testConfig.rateLimits.maxTasksPerHour; i++) {
        rhythmController.recordTaskExecution(taskType);
      }
      
      expect(rhythmController.checkRateLimit(taskType)).toBe(false);
      
      jest.restoreAllMocks();
    });

    it('应该检查最小间隔', () => {
      const taskType = 'test_task';
      
      rhythmController.recordTaskExecution(taskType);
      
      // 立即再次检查应该被拒绝
      expect(rhythmController.checkRateLimit(taskType)).toBe(false);
    });

    it('应该在间隔时间过后允许执行', (done) => {
      const taskType = 'test_task';
      
      rhythmController.recordTaskExecution(taskType);
      
      // 等待最小间隔时间
      setTimeout(() => {
        expect(rhythmController.checkRateLimit(taskType)).toBe(true);
        done();
      }, testConfig.rateLimits.minIntervalBetweenSameType + 100);
    });
  });

  describe('getNextAvailableTime', () => {
    it('应该为新任务类型返回当前时间', () => {
      const now = Date.now();
      const nextTime = rhythmController.getNextAvailableTime('new_task');
      
      expect(nextTime).toBeLessThanOrEqual(now + 100); // 允许小的时间差
    });

    it('应该在休息中返回休息结束时间', () => {
      rhythmController.forceBreak(1);
      
      const nextTime = rhythmController.getNextAvailableTime('test_task');
      expect(nextTime).toBeGreaterThan(Date.now());
    });

    it('应该考虑最小间隔时间', () => {
      const taskType = 'test_task';
      const now = Date.now();
      
      rhythmController.recordTaskExecution(taskType);
      
      const nextTime = rhythmController.getNextAvailableTime(taskType);
      expect(nextTime).toBeGreaterThanOrEqual(now + testConfig.rateLimits.minIntervalBetweenSameType);
    });

    it('应该考虑频率限制', () => {
      const taskType = 'test_task';
      
      // 执行达到每分钟限制
      for (let i = 0; i < testConfig.rateLimits.maxTasksPerMinute; i++) {
        rhythmController.recordTaskExecution(taskType);
      }
      
      const nextTime = rhythmController.getNextAvailableTime(taskType);
      expect(nextTime).toBeGreaterThan(Date.now());
    });
  });

  describe('forceBreak', () => {
    it('应该强制开始休息', () => {
      rhythmController.forceBreak(1);
      expect(rhythmController.shouldTakeBreak()).toBe(true);
    });

    it('应该使用指定的休息时长', () => {
      const durationMinutes = 2;
      rhythmController.forceBreak(durationMinutes);
      
      const stats = rhythmController.getStatistics();
      expect(stats.breakEndTime).toBeGreaterThan(Date.now() + durationMinutes * 60 * 1000 - 1000);
    });

    it('应该使用默认休息时长', () => {
      rhythmController.forceBreak();
      expect(rhythmController.shouldTakeBreak()).toBe(true);
    });
  });

  describe('endBreak', () => {
    it('应该结束正在进行的休息', () => {
      rhythmController.forceBreak(10); // 长时间休息
      expect(rhythmController.shouldTakeBreak()).toBe(true);
      
      rhythmController.endBreak();
      expect(rhythmController.shouldTakeBreak()).toBe(false);
    });

    it('应该在没有休息时不产生错误', () => {
      expect(() => rhythmController.endBreak()).not.toThrow();
    });
  });

  describe('getStatistics', () => {
    it('应该返回完整的统计信息', () => {
      rhythmController.recordTaskExecution('task1');
      rhythmController.recordTaskExecution('task2');
      
      const stats = rhythmController.getStatistics();
      
      expect(stats).toHaveProperty('isWorkingHours');
      expect(stats).toHaveProperty('isOnBreak');
      expect(stats).toHaveProperty('breakEndTime');
      expect(stats).toHaveProperty('timeSinceLastBreak');
      expect(stats).toHaveProperty('taskExecutionCounts');
      expect(stats).toHaveProperty('currentResponseDelay');
      
      expect(stats.taskExecutionCounts['task1']).toBe(1);
      expect(stats.taskExecutionCounts['task2']).toBe(1);
      expect(typeof stats.currentResponseDelay).toBe('number');
    });

    it('应该在休息中显示正确状态', () => {
      rhythmController.forceBreak(1);
      
      const stats = rhythmController.getStatistics();
      expect(stats.isOnBreak).toBe(true);
      expect(stats.breakEndTime).toBeGreaterThan(Date.now());
    });
  });

  describe('updateConfig', () => {
    it('应该更新配置', () => {
      const newConfig = {
        workingHours: {
          start: '08:00',
          end: '17:00'
        }
      };
      
      rhythmController.updateConfig(newConfig);
      
      // 验证配置已更新
      const mockDate = new Date('2023-01-01T08:30:00');
      jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);
      
      expect(rhythmController.isWorkingHours()).toBe(true);
      
      jest.restoreAllMocks();
    });
  });

  describe('reset', () => {
    it('应该重置所有状态', () => {
      // 执行一些操作
      rhythmController.recordTaskExecution('test_task');
      rhythmController.forceBreak(1);
      
      rhythmController.reset();
      
      const stats = rhythmController.getStatistics();
      expect(stats.isOnBreak).toBe(false);
      expect(stats.taskExecutionCounts).toEqual({});
      expect(stats.timeSinceLastBreak).toBe(0);
    });
  });

  describe('历史记录清理', () => {
    it('应该清理过期的执行历史', () => {
      const taskType = 'test_task';
      
      // Mock时间，添加一些历史记录
      const oldTime = Date.now() - 2 * 60 * 60 * 1000; // 2小时前
      jest.spyOn(Date, 'now').mockReturnValue(oldTime);
      
      rhythmController.recordTaskExecution(taskType);
      
      // 恢复当前时间
      jest.restoreAllMocks();
      
      // 检查频率限制应该清理过期记录
      expect(rhythmController.checkRateLimit(taskType)).toBe(true);
    });
  });

  describe('边界条件', () => {
    // it('应该处理跨天的工作时间', () => {
    //   const nightShiftConfig = {
    //     ...testConfig,
    //     workingHours: {
    //       start: '22:00',
    //       end: '06:00'
    //     }
    //   };
      
    //   const controller = new RhythmController(nightShiftConfig);
      
    //   // 测试夜班时间
    //   const mockDate = new Date('2023-01-01T23:00:00');
    //   jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);
      
    //   expect(controller.isWorkingHours()).toBe(true);
      
    //   jest.restoreAllMocks();
    // });

    it('应该处理零概率休息', () => {
      const neverBreakConfig = {
        ...testConfig,
        breakConfig: {
          ...testConfig.breakConfig,
          probability: 0
        }
      };
      
      const controller = new RhythmController(neverBreakConfig);
      
      // 即使间隔时间到了，也不应该休息
      expect(controller.shouldTakeBreak()).toBe(false);
    });
  });
});
