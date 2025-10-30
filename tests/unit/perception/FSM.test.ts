/**
 * FSM 模块单元测试
 */

import { EventEmitter } from 'events';
import { FSM, ScreenSnapshot, StateRecognitionResult } from '../../../src/perception/FSM';
import { FSMState } from '../../../src/perception/FSMState';
import { FeatureCodeManager, FeatureType, FeatureCode } from '../../../src/perception/FeatureCode';

// Mock runtime interface
interface MockRuntime {
  findText: jest.Mock;
  findById: jest.Mock;
  findByDesc: jest.Mock;
  checkRegionHasContent: jest.Mock;
  captureScreen: jest.Mock;
}

describe('FSM', () => {
  let fsm: FSM;
  let featureManager: FeatureCodeManager;
  let mockRuntime: MockRuntime;

  beforeEach(() => {
    featureManager = new FeatureCodeManager();
    mockRuntime = {
      findText: jest.fn(),
      findById: jest.fn(),
      findByDesc: jest.fn(),
      checkRegionHasContent: jest.fn(),
      captureScreen: jest.fn()
    };

    // 加载测试特征码
    const testConfig = {
      version: 'test-1.0',
      states: {
        [FSMState.WECHAT_MAIN]: [
          {
            id: 'main_title',
            name: '微信标题',
            type: FeatureType.TEXT,
            value: '微信',
            confidence: 0.9,
            priority: 1
          },
          {
            id: 'main_search',
            name: '搜索按钮',
            type: FeatureType.DESC,
            value: '搜索',
            confidence: 0.8,
            priority: 2
          }
        ],
        [FSMState.CONVERSATION]: [
          {
            id: 'conv_input',
            name: '输入框',
            type: FeatureType.ID,
            value: 'com.tencent.mm:id/input',
            confidence: 0.9,
            priority: 1
          },
          {
            id: 'conv_send',
            name: '发送按钮',
            type: FeatureType.TEXT,
            value: '发送',
            confidence: 0.95,
            priority: 1
          }
        ]
      }
    };

    featureManager.loadFromMemory(testConfig);
    fsm = new FSM(featureManager, mockRuntime);
  });

  describe('constructor', () => {
    test('should create FSM with initial state UNKNOWN', () => {
      expect(fsm.getCurrentState()).toBe(FSMState.UNKNOWN);
    });

    test('should create FSM without runtime', () => {
      const fsmWithoutRuntime = new FSM(featureManager);
      expect(fsmWithoutRuntime.getCurrentState()).toBe(FSMState.UNKNOWN);
    });

    test('should be instance of EventEmitter', () => {
      expect(fsm).toBeInstanceOf(EventEmitter);
    });
  });

  describe('setRuntime', () => {
    test('should set runtime after construction', () => {
      const newFsm = new FSM(featureManager);
      newFsm.setRuntime(mockRuntime);
      
      // 验证runtime已设置（通过调用需要runtime的方法）
      expect(() => newFsm.recognizeState()).not.toThrow();
    });
  });

  describe('recognizeState', () => {
    beforeEach(() => {
      // 设置默认的屏幕快照mock
      mockRuntime.captureScreen.mockResolvedValue({
        image: 'mock-image-data',
        timestamp: Date.now(),
        width: 1080,
        height: 1920
      });
    });

    test('should recognize WECHAT_MAIN state when features match', async () => {
      // 设置WECHAT_MAIN特征匹配，但CONVERSATION特征不匹配
      mockRuntime.findText.mockImplementation((text: string) => {
        if (text === '微信') return Promise.resolve('found-element');
        if (text === '发送') return Promise.resolve(null); // CONVERSATION特征不匹配
        return Promise.resolve(null);
      });
      mockRuntime.findByDesc.mockImplementation((desc: string) => {
        if (desc === '搜索') return Promise.resolve('found-element');
        return Promise.resolve(null);
      });
      mockRuntime.findById.mockResolvedValue(null); // CONVERSATION的ID特征不匹配

      const state = await fsm.recognizeState();
      
      expect(state).toBe(FSMState.WECHAT_MAIN);
      expect(fsm.getCurrentState()).toBe(FSMState.WECHAT_MAIN);
    });

    test('should recognize CONVERSATION state when features match', async () => {
      // 设置CONVERSATION特征匹配，但WECHAT_MAIN不匹配
      mockRuntime.findText.mockImplementation((text: string) => {
        if (text === '发送') return Promise.resolve('found-element');
        return Promise.resolve(null);
      });
      mockRuntime.findById.mockResolvedValue('found-element');
      mockRuntime.findByDesc.mockResolvedValue(null);

      const state = await fsm.recognizeState();
      
      expect(state).toBe(FSMState.CONVERSATION);
      expect(fsm.getCurrentState()).toBe(FSMState.CONVERSATION);
    });

    test('should return UNKNOWN when no features match', async () => {
      // 设置所有特征都不匹配
      mockRuntime.findText.mockResolvedValue(null);
      mockRuntime.findById.mockResolvedValue(null);
      mockRuntime.findByDesc.mockResolvedValue(null);

      const state = await fsm.recognizeState();
      
      expect(state).toBe(FSMState.UNKNOWN);
      expect(fsm.getCurrentState()).toBe(FSMState.UNKNOWN);
    });

    test('should handle screen capture failure', async () => {
      mockRuntime.captureScreen.mockResolvedValue(null);

      const initialState = fsm.getCurrentState();
      const state = await fsm.recognizeState();
      
      expect(state).toBe(initialState);
    });

    test('should handle runtime errors gracefully', async () => {
      mockRuntime.captureScreen.mockRejectedValue(new Error('Screen capture failed'));

      const initialState = fsm.getCurrentState();
      const state = await fsm.recognizeState();
      
      expect(state).toBe(initialState);
    });

    test('should emit state-changed event on state transition', async () => {
      const stateChangedHandler = jest.fn();
      fsm.on('state-changed', stateChangedHandler);

      // 设置WECHAT_MAIN特征匹配，但CONVERSATION特征不匹配
      mockRuntime.findText.mockImplementation((text: string) => {
        if (text === '微信') return Promise.resolve('found-element');
        if (text === '发送') return Promise.resolve(null);
        return Promise.resolve(null);
      });
      mockRuntime.findByDesc.mockImplementation((desc: string) => {
        if (desc === '搜索') return Promise.resolve('found-element');
        return Promise.resolve(null);
      });
      mockRuntime.findById.mockResolvedValue(null);

      await fsm.recognizeState();

      expect(stateChangedHandler).toHaveBeenCalledWith({
        from: FSMState.UNKNOWN,
        to: FSMState.WECHAT_MAIN,
        timestamp: expect.any(Number)
      });
    });

    test('should not emit event when state does not change', async () => {
      // 先设置为WECHAT_MAIN状态
      fsm.forceSetState(FSMState.WECHAT_MAIN);
      
      const stateChangedHandler = jest.fn();
      fsm.on('state-changed', stateChangedHandler);

      // 设置WECHAT_MAIN特征匹配，但CONVERSATION特征不匹配
      mockRuntime.findText.mockImplementation((text: string) => {
        if (text === '微信') return Promise.resolve('found-element');
        if (text === '发送') return Promise.resolve(null);
        return Promise.resolve(null);
      });
      mockRuntime.findByDesc.mockImplementation((desc: string) => {
        if (desc === '搜索') return Promise.resolve('found-element');
        return Promise.resolve(null);
      });
      mockRuntime.findById.mockResolvedValue(null);

      await fsm.recognizeState();

      expect(stateChangedHandler).not.toHaveBeenCalled();
    });
  });

  describe('feature matching', () => {
    beforeEach(() => {
      mockRuntime.captureScreen.mockResolvedValue({
        image: 'mock-image-data',
        timestamp: Date.now()
      });
    });

    test('should match TEXT features', async () => {
      mockRuntime.findText.mockImplementation((text: string) => {
        return text === '微信' ? Promise.resolve('found') : Promise.resolve(null);
      });
      mockRuntime.findByDesc.mockResolvedValue(null);

      const state = await fsm.recognizeState();
      
      expect(mockRuntime.findText).toHaveBeenCalledWith('微信');
      // 由于只有一个特征匹配，可能不足以识别状态
    });

    test('should match ID features', async () => {
      mockRuntime.findById.mockImplementation((id: string) => {
        return id === 'com.tencent.mm:id/input' ? Promise.resolve('found') : Promise.resolve(null);
      });
      mockRuntime.findText.mockResolvedValue('found'); // 发送按钮

      const state = await fsm.recognizeState();
      
      expect(mockRuntime.findById).toHaveBeenCalledWith('com.tencent.mm:id/input');
    });

    test('should match DESC features', async () => {
      // 设置WECHAT_MAIN特征匹配，确保会调用findByDesc
      mockRuntime.findText.mockImplementation((text: string) => {
        if (text === '微信') return Promise.resolve('found');
        if (text === '发送') return Promise.resolve(null);
        return Promise.resolve(null);
      });
      mockRuntime.findByDesc.mockImplementation((desc: string) => {
        return desc === '搜索' ? Promise.resolve('found') : Promise.resolve(null);
      });
      mockRuntime.findById.mockResolvedValue(null);

      const state = await fsm.recognizeState();
      
      expect(mockRuntime.findByDesc).toHaveBeenCalledWith('搜索');
    });

    test('should handle feature matching errors', async () => {
      mockRuntime.findText.mockRejectedValue(new Error('Find text failed'));
      mockRuntime.findByDesc.mockRejectedValue(new Error('Find desc failed'));

      const state = await fsm.recognizeState();
      
      // 应该不会抛出错误，而是返回UNKNOWN
      expect(state).toBe(FSMState.UNKNOWN);
    });
  });

  describe('state management', () => {
    test('should track state history', () => {
      fsm.forceSetState(FSMState.WECHAT_MAIN);
      fsm.forceSetState(FSMState.CONVERSATION);
      fsm.forceSetState(FSMState.INPUT_ACTIVE);

      const context = fsm.getContext();
      expect(context.currentState).toBe(FSMState.INPUT_ACTIVE);
      expect(context.previousState).toBe(FSMState.CONVERSATION);
      expect(context.stateHistory).toContain(FSMState.WECHAT_MAIN);
      expect(context.stateHistory).toContain(FSMState.CONVERSATION);
    });

    test('should limit history length', () => {
      // 强制设置超过历史限制的状态变化
      for (let i = 0; i < 60; i++) {
        fsm.forceSetState(i % 2 === 0 ? FSMState.WECHAT_MAIN : FSMState.CONVERSATION);
      }

      const context = fsm.getContext();
      expect(context.stateHistory.length).toBeLessThanOrEqual(50);
    });

    test('should validate state transitions', () => {
      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
      
      // 测试无效转换（这里假设从SEARCH_RESULTS直接到INPUT_ACTIVE是无效的）
      fsm.forceSetState(FSMState.SEARCH_RESULTS);
      fsm.forceSetState(FSMState.INPUT_ACTIVE);

      // 验证是否记录了警告（但仍允许转换）
      expect(fsm.getCurrentState()).toBe(FSMState.INPUT_ACTIVE);
      
      consoleSpy.mockRestore();
    });
  });

  describe('forceSetState', () => {
    test('should force set state without validation', () => {
      fsm.forceSetState(FSMState.CONVERSATION);
      expect(fsm.getCurrentState()).toBe(FSMState.CONVERSATION);
    });

    test('should emit state-changed event', () => {
      const stateChangedHandler = jest.fn();
      fsm.on('state-changed', stateChangedHandler);

      fsm.forceSetState(FSMState.CONVERSATION);

      expect(stateChangedHandler).toHaveBeenCalledWith({
        from: FSMState.UNKNOWN,
        to: FSMState.CONVERSATION,
        timestamp: expect.any(Number)
      });
    });
  });

  describe('getContext', () => {
    test('should return complete state context', () => {
      fsm.forceSetState(FSMState.WECHAT_MAIN);
      fsm.forceSetState(FSMState.CONVERSATION);

      const context = fsm.getContext();

      expect(context.currentState).toBe(FSMState.CONVERSATION);
      expect(context.previousState).toBe(FSMState.WECHAT_MAIN);
      expect(context.stateHistory).toContain(FSMState.UNKNOWN);
      expect(context.stateHistory).toContain(FSMState.WECHAT_MAIN);
      expect(context.timestamp).toBeCloseTo(Date.now(), -2);
      expect(context.metadata).toBeDefined();
      expect(context.metadata.recognitionStats).toBeDefined();
    });
  });

  describe('getStats', () => {
    test('should return initial stats', () => {
      const stats = fsm.getStats();

      expect(stats.currentState).toBe(FSMState.UNKNOWN);
      expect(stats.totalRecognitions).toBe(0);
      expect(stats.successRate).toBe(0);
      expect(stats.averageTime).toBe(0);
    });

    test('should update stats after recognition', async () => {
      // 创建新的FSM实例，确保没有缓存干扰
      const newFeatureManager = new FeatureCodeManager();
      const testConfig = {
        version: 'test-1.0',
        states: {
          [FSMState.WECHAT_MAIN]: [
            {
              id: 'main_title',
              name: '微信标题',
              type: FeatureType.TEXT,
              value: '微信',
              confidence: 0.9,
              priority: 1
            },
            {
              id: 'main_search',
              name: '搜索按钮',
              type: FeatureType.DESC,
              value: '搜索',
              confidence: 0.8,
              priority: 2
            }
          ]
        }
      };
      newFeatureManager.loadFromMemory(testConfig);
      const newFsm = new FSM(newFeatureManager, mockRuntime);
      
      mockRuntime.captureScreen.mockResolvedValue({
        image: 'mock-image-data',
        timestamp: Date.now()
      });
      // 设置WECHAT_MAIN特征匹配，确保成功识别
      mockRuntime.findText.mockImplementation((text: string) => {
        if (text === '微信') return Promise.resolve('found');
        return Promise.resolve(null);
      });
      mockRuntime.findByDesc.mockImplementation((desc: string) => {
        if (desc === '搜索') return Promise.resolve('found');
        return Promise.resolve(null);
      });
      mockRuntime.findById.mockResolvedValue(null);

      await newFsm.recognizeState();

      const stats = newFsm.getStats();
      expect(stats.totalRecognitions).toBe(1);
      expect(stats.successRate).toBe(1);
      expect(stats.averageTime).toBeGreaterThan(0);
    });
  });

  describe('clearHistory', () => {
    test('should clear state history and cache', () => {
      fsm.forceSetState(FSMState.WECHAT_MAIN);
      fsm.forceSetState(FSMState.CONVERSATION);

      fsm.clearHistory();

      const context = fsm.getContext();
      expect(context.stateHistory).toHaveLength(0);
      expect(context.previousState).toBe(FSMState.UNKNOWN);
    });
  });

  describe('isTransitionValid', () => {
    test('should validate transitions using FSMState rules', () => {
      expect(fsm.isTransitionValid(FSMState.WECHAT_MAIN, FSMState.CONVERSATION)).toBe(true);
      expect(fsm.isTransitionValid(FSMState.CONVERSATION, FSMState.INPUT_ACTIVE)).toBe(true);
    });
  });

  describe('caching', () => {
    test('should use cached results when available', async () => {
      mockRuntime.captureScreen.mockResolvedValue({
        image: 'mock-image-data',
        timestamp: Date.now()
      });
      // 设置WECHAT_MAIN特征匹配
      mockRuntime.findText.mockImplementation((text: string) => {
        if (text === '微信') return Promise.resolve('found');
        if (text === '发送') return Promise.resolve(null);
        return Promise.resolve(null);
      });
      mockRuntime.findByDesc.mockImplementation((desc: string) => {
        if (desc === '搜索') return Promise.resolve('found');
        return Promise.resolve(null);
      });
      mockRuntime.findById.mockResolvedValue(null);

      // 第一次识别
      await fsm.recognizeState();
      
      // 重置mock调用计数
      mockRuntime.captureScreen.mockClear();
      mockRuntime.findText.mockClear();
      mockRuntime.findByDesc.mockClear();

      // 第二次识别（应该使用缓存）
      await fsm.recognizeState();

      // 由于使用了缓存，不应该调用屏幕捕获
      expect(mockRuntime.captureScreen).not.toHaveBeenCalled();
    });
  });

  describe('error handling', () => {
    test('should handle missing runtime gracefully', async () => {
      const fsmWithoutRuntime = new FSM(featureManager);
      
      const state = await fsmWithoutRuntime.recognizeState();
      expect(state).toBe(FSMState.UNKNOWN);
    });

    test('should handle feature manager without features', async () => {
      const emptyFeatureManager = new FeatureCodeManager();
      const fsmWithEmptyFeatures = new FSM(emptyFeatureManager, mockRuntime);

      mockRuntime.captureScreen.mockResolvedValue({
        image: 'mock-image-data',
        timestamp: Date.now()
      });

      const state = await fsmWithEmptyFeatures.recognizeState();
      expect(state).toBe(FSMState.UNKNOWN);
    });
  });

  describe('performance', () => {
    test('should complete recognition within reasonable time', async () => {
      mockRuntime.captureScreen.mockResolvedValue({
        image: 'mock-image-data',
        timestamp: Date.now()
      });
      mockRuntime.findText.mockResolvedValue('found');
      mockRuntime.findByDesc.mockResolvedValue('found');

      const startTime = Date.now();
      await fsm.recognizeState();
      const endTime = Date.now();

      expect(endTime - startTime).toBeLessThan(1000); // 应该在1秒内完成
    });
  });
});
