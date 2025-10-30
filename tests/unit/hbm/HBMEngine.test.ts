/**
 * HBMEngine单元测试
 */

import { HBMEngine } from '../../../src/hbm/HBMEngine';
import { ProfileManager } from '../../../src/hbm/Profile';
import { ActionTypes, UserProfile, BehaviorContext } from '../../../src/hbm/types';

// Mock ProfileManager
jest.mock('../../../src/hbm/Profile');
const MockProfileManager = ProfileManager as jest.MockedClass<typeof ProfileManager>;

describe('HBMEngine', () => {
  let hbmEngine: HBMEngine;
  let mockProfileManager: jest.Mocked<ProfileManager>;
  let testProfile: UserProfile;

  beforeEach(() => {
    // 清除所有mock
    jest.clearAllMocks();
    
    // 创建mock ProfileManager实例
    mockProfileManager = new MockProfileManager() as jest.Mocked<ProfileManager>;
    
    // 创建测试画像
    testProfile = {
      id: 'test',
      name: '测试用户',
      description: '测试画像',
      characteristics: {
        reactionSpeed: 3,
        cautiousness: 3,
        activeness: 3,
        focus: 3
      },
      behaviors: {
        reading: {
          timePerChar: { type: 'normal', mean: 150, variance: 50, min: 80, max: 300 },
          pauseProbability: 0.3,
          pauseDuration: { type: 'exponential', mean: 800, variance: 400, min: 200, max: 3000 }
        },
        typing: {
          speed: { type: 'normal', mean: 140, variance: 30, min: 80, max: 220 },
          charInterval: { type: 'exponential', mean: 120, variance: 60, min: 50, max: 500 },
          wordInterval: { type: 'normal', mean: 300, variance: 150, min: 100, max: 800 },
          sentenceInterval: { type: 'normal', mean: 1000, variance: 500, min: 300, max: 3000 },
          errorRate: 0.02,
          retryRate: 0.8
        },
        clicking: {
          thinkTime: { type: 'exponential', mean: 500, variance: 300, min: 100, max: 2000 },
          coordinateOffset: 8,
          doubleClickInterval: { type: 'normal', mean: 200, variance: 50, min: 100, max: 400 }
        },
        swiping: {
          speed: { type: 'normal', mean: 800, variance: 200, min: 400, max: 1500 },
          jitterLevel: 0.15,
          pauseProbability: 0.1
        },
        browsing: {
          dwellTime: { type: 'exponential', mean: 3000, variance: 2000, min: 500, max: 15000 },
          scrollFrequency: { type: 'exponential', mean: 2000, variance: 1000, min: 500, max: 8000 },
          backProbability: 0.7
        }
      },
      rhythm: {
        workingHours: { start: '09:00', end: '18:00' },
        activeResponseDelay: { type: 'exponential', mean: 2000, variance: 1500, min: 300, max: 10000 },
        inactiveResponseDelay: { type: 'exponential', mean: 30000, variance: 20000, min: 5000, max: 300000 },
        breakInterval: { type: 'exponential', mean: 45, variance: 20, min: 15, max: 120 },
        breakDuration: { type: 'exponential', mean: 5, variance: 3, min: 1, max: 15 }
      }
    };

    // 设置mock行为
    mockProfileManager.loadAllProfiles.mockResolvedValue();
    mockProfileManager.getProfileIds.mockReturnValue(['test']);
    mockProfileManager.getProfile.mockReturnValue(testProfile);
    mockProfileManager.createDefaultProfile.mockReturnValue(testProfile);
    mockProfileManager.addProfile.mockImplementation();

    // 创建HBM引擎实例
    hbmEngine = new HBMEngine(undefined, 12345); // 使用固定种子
    
    // 手动设置mock实例
    (hbmEngine as any).profileManager = mockProfileManager;
  });

  describe('初始化', () => {
    it('应该成功初始化', async () => {
      await hbmEngine.initialize();

      expect(mockProfileManager.loadAllProfiles).toHaveBeenCalled();
      expect(hbmEngine.getActiveProfile()).toBe(testProfile);
    });

    it('应该在没有画像时创建默认画像', async () => {
      mockProfileManager.getProfileIds.mockReturnValue([]);

      await hbmEngine.initialize();

      expect(mockProfileManager.createDefaultProfile).toHaveBeenCalled();
      expect(mockProfileManager.addProfile).toHaveBeenCalled();
    });

    it('应该发出初始化事件', async () => {
      const initSpy = jest.fn();
      hbmEngine.on('initialized', initSpy);

      await hbmEngine.initialize();

      expect(initSpy).toHaveBeenCalled();
    });
  });

  describe('画像管理', () => {
    beforeEach(async () => {
      await hbmEngine.initialize();
    });

    it('应该加载画像', () => {
      const newProfile = { ...testProfile, id: 'new' };
      hbmEngine.loadProfile(newProfile);

      expect(mockProfileManager.addProfile).toHaveBeenCalledWith(newProfile);
    });

    it('应该设置活跃画像', () => {
      hbmEngine.setActiveProfile('test');
      expect(hbmEngine.getActiveProfile()).toBe(testProfile);
    });

    it('应该在画像不存在时抛出错误', () => {
      mockProfileManager.getProfile.mockReturnValue(null);
      expect(() => hbmEngine.setActiveProfile('nonexistent')).toThrow('Profile not found: nonexistent');
    });

    it('应该发出画像变更事件', () => {
      const changeSpy = jest.fn();
      hbmEngine.on('profileChanged', changeSpy);

      hbmEngine.setActiveProfile('test');

      expect(changeSpy).toHaveBeenCalledWith('test');
    });
  });

  describe('行为采样', () => {
    beforeEach(async () => {
      await hbmEngine.initialize();
    });

    it('应该采样点击行为', () => {
      const result = hbmEngine.sample(ActionTypes.CLICK);

      expect(result.actionType).toBe(ActionTypes.CLICK);
      expect(result.params.baseDelay).toBeGreaterThan(0);
      expect(result.params.extras?.coordinateOffset).toBeDefined();
      expect(result.profileId).toBe('test');
    });

    it('应该采样输入行为', () => {
      const result = hbmEngine.sample(ActionTypes.TYPE_TEXT);

      expect(result.actionType).toBe(ActionTypes.TYPE_TEXT);
      expect(result.params.baseDelay).toBeGreaterThan(0);
      expect(result.params.errorRate).toBeDefined();
      expect(result.params.extras?.charInterval).toBeDefined();
    });

    it('应该采样阅读行为', () => {
      const result = hbmEngine.sample(ActionTypes.READ_MESSAGE);

      expect(result.actionType).toBe(ActionTypes.READ_MESSAGE);
      expect(result.params.baseDelay).toBeGreaterThan(0);
      expect(result.params.extras?.timePerChar).toBeDefined();
    });

    it('应该采样滑动行为', () => {
      const result = hbmEngine.sample(ActionTypes.SWIPE);

      expect(result.actionType).toBe(ActionTypes.SWIPE);
      expect(result.params.intensity).toBeGreaterThan(0);
      expect(result.params.extras?.jitterLevel).toBeDefined();
    });

    it('应该采样思考行为', () => {
      const result = hbmEngine.sample(ActionTypes.THINK);

      expect(result.actionType).toBe(ActionTypes.THINK);
      expect(result.params.baseDelay).toBeGreaterThan(0);
      expect(result.params.extras?.isWorkingHours).toBeDefined();
    });

    it('应该采样浏览行为', () => {
      const result = hbmEngine.sample(ActionTypes.BROWSE_CHATS);

      expect(result.actionType).toBe(ActionTypes.BROWSE_CHATS);
      expect(result.params.baseDelay).toBeGreaterThan(0);
      expect(result.params.extras?.dwellTime).toBeDefined();
    });

    it('应该在没有活跃画像时抛出错误', () => {
      (hbmEngine as any).activeProfile = null;
      expect(() => hbmEngine.sample(ActionTypes.CLICK)).toThrow('No active profile set');
    });

    it('应该发出采样事件', () => {
      const sampleSpy = jest.fn();
      hbmEngine.on('sampled', sampleSpy);

      hbmEngine.sample(ActionTypes.CLICK);

      expect(sampleSpy).toHaveBeenCalled();
    });
  });

  describe('批量采样', () => {
    beforeEach(async () => {
      await hbmEngine.initialize();
    });

    it('应该批量采样多个行为', () => {
      const actionTypes = [ActionTypes.CLICK, ActionTypes.TYPE_TEXT, ActionTypes.READ_MESSAGE];
      const results = hbmEngine.sampleBatch(actionTypes);

      expect(results).toHaveLength(3);
      expect(results[0].actionType).toBe(ActionTypes.CLICK);
      expect(results[1].actionType).toBe(ActionTypes.TYPE_TEXT);
      expect(results[2].actionType).toBe(ActionTypes.READ_MESSAGE);
    });
  });

  describe('上下文管理', () => {
    beforeEach(async () => {
      await hbmEngine.initialize();
    });

    it('应该更新上下文', () => {
      const contextUpdate: Partial<BehaviorContext> = {
        appState: 'WECHAT_MAIN',
        urgency: 4,
        recentActions: ['click', 'type']
      };

      hbmEngine.updateContext(contextUpdate);
      const context = hbmEngine.getContext();

      expect(context.appState).toBe('WECHAT_MAIN');
      expect(context.urgency).toBe(4);
      expect(context.recentActions).toEqual(['click', 'type']);
    });

    it('应该发出上下文更新事件', () => {
      const contextSpy = jest.fn();
      hbmEngine.on('contextUpdated', contextSpy);

      hbmEngine.updateContext({ urgency: 5 });

      expect(contextSpy).toHaveBeenCalled();
    });

    it('应该限制最近行为列表长度', () => {
      const longActionList = Array.from({ length: 15 }, (_, i) => `action${i}`);
      hbmEngine.updateContext({ recentActions: longActionList });

      const context = hbmEngine.getContext();
      expect(context.recentActions).toHaveLength(10);
    });
  });

  // describe('工作时间判断', () => {
  //   beforeEach(async () => {
  //     await hbmEngine.initialize();
  //   });

  //   it('应该正确判断工作时间', () => {
  //     // Mock当前时间为工作时间内
  //     const mockDate = new Date('2023-01-01T10:00:00');
  //     jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);

  //     const result = hbmEngine.sample(ActionTypes.THINK);
  //     expect(result.params.extras?.isWorkingHours).toBe(true);

  //     jest.restoreAllMocks();
  //   });

  //   it('应该正确判断非工作时间', () => {
  //     // Mock当前时间为非工作时间
  //     const mockDate = new Date('2023-01-01T20:00:00');
  //     jest.spyOn(global, 'Date').mockImplementation(() => mockDate as any);

  //     const result = hbmEngine.sample(ActionTypes.THINK);
  //     expect(result.params.extras?.isWorkingHours).toBe(false);

  //     jest.restoreAllMocks();
  //   });
  // });

  describe('统计信息', () => {
    beforeEach(async () => {
      await hbmEngine.initialize();
    });

    it('应该返回统计信息', () => {
      // 执行一些采样
      hbmEngine.sample(ActionTypes.CLICK);
      hbmEngine.sample(ActionTypes.TYPE_TEXT);

      const stats = hbmEngine.getStatistics();

      expect(stats.totalActions).toBe(2);
      expect(stats.activeProfile).toBe('test');
      expect(typeof stats.fatigueLevel).toBe('number');
      expect(typeof stats.isWorkingHours).toBe('boolean');
    });
  });

  describe('重置功能', () => {
    beforeEach(async () => {
      await hbmEngine.initialize();
    });

    it('应该重置引擎状态', () => {
      // 执行一些操作
      hbmEngine.sample(ActionTypes.CLICK);
      hbmEngine.updateContext({ urgency: 5 });

      hbmEngine.reset();

      const stats = hbmEngine.getStatistics();
      const context = hbmEngine.getContext();

      expect(stats.totalActions).toBe(0);
      expect(context.urgency).toBe(3); // 默认值
      expect(context.recentActions).toHaveLength(0);
    });

    it('应该发出重置事件', () => {
      const resetSpy = jest.fn();
      hbmEngine.on('reset', resetSpy);

      hbmEngine.reset();

      expect(resetSpy).toHaveBeenCalled();
    });
  });

  // describe('疲劳度管理', () => {
  //   beforeEach(async () => {
  //     await hbmEngine.initialize();
  //   });

  //   it('应该随时间更新疲劳度', (done) => {
  //     // 执行大量操作以增加疲劳度
  //     for (let i = 0; i < 25; i++) {
  //       hbmEngine.sample(ActionTypes.CLICK);
  //     }

  //     // 等待疲劳度更新
  //     setTimeout(() => {
  //       const stats = hbmEngine.getStatistics();
  //       expect(stats.fatigueLevel).toBeGreaterThan(0);
  //       done();
  //     }, 100);
  //   });
  // });

  describe('错误处理', () => {
    it('应该在初始化失败时抛出错误', async () => {
      mockProfileManager.loadAllProfiles.mockRejectedValue(new Error('Load failed'));

      await expect(hbmEngine.initialize()).rejects.toThrow('Load failed');
    });
  });

  describe('销毁功能', () => {
    beforeEach(async () => {
      await hbmEngine.initialize();
    });

    it('应该清理资源', () => {
      const listenerCount = hbmEngine.listenerCount('sampled');
      hbmEngine.on('sampled', () => {});
      
      expect(hbmEngine.listenerCount('sampled')).toBe(listenerCount + 1);

      hbmEngine.destroy();

      expect(hbmEngine.listenerCount('sampled')).toBe(0);
    });
  });
});
