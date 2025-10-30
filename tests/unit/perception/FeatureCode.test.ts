/**
 * FeatureCode 模块单元测试
 */

import {
  FeatureType,
  FeatureCode,
  ImageDescriptor,
  Rect,
  FeatureCodeManager
} from '../../../src/perception/FeatureCode';
import { FSMState } from '../../../src/perception/FSMState';

describe('FeatureCode', () => {
  describe('FeatureType enum', () => {
    test('should contain all required types', () => {
      expect(FeatureType.TEXT).toBe('text');
      expect(FeatureType.ID).toBe('id');
      expect(FeatureType.DESC).toBe('desc');
      expect(FeatureType.BOUNDS).toBe('bounds');
      expect(FeatureType.IMAGE).toBe('image');
      expect(FeatureType.COMPOSITE).toBe('composite');
    });
  });

  describe('FeatureCode interface', () => {
    test('should accept valid feature code objects', () => {
      const feature: FeatureCode = {
        id: 'test_feature',
        name: '测试特征',
        type: FeatureType.TEXT,
        value: '微信',
        confidence: 0.9,
        priority: 1
      };

      expect(feature.id).toBe('test_feature');
      expect(feature.name).toBe('测试特征');
      expect(feature.type).toBe(FeatureType.TEXT);
      expect(feature.value).toBe('微信');
      expect(feature.confidence).toBe(0.9);
      expect(feature.priority).toBe(1);
    });

    test('should support optional fields', () => {
      const feature: FeatureCode = {
        id: 'test_feature',
        name: '测试特征',
        type: FeatureType.TEXT,
        value: '微信',
        confidence: 0.9,
        priority: 1,
        version: '8.0.0',
        fallback: []
      };

      expect(feature.version).toBe('8.0.0');
      expect(feature.fallback).toEqual([]);
    });
  });

  describe('ImageDescriptor interface', () => {
    test('should accept valid image descriptor objects', () => {
      const imageDesc: ImageDescriptor = {
        template: '/path/to/template.png',
        threshold: 0.8,
        region: { x: 0, y: 0, width: 100, height: 100 },
        method: 'CCOEFF'
      };

      expect(imageDesc.template).toBe('/path/to/template.png');
      expect(imageDesc.threshold).toBe(0.8);
      expect(imageDesc.region).toEqual({ x: 0, y: 0, width: 100, height: 100 });
      expect(imageDesc.method).toBe('CCOEFF');
    });
  });

  describe('Rect interface', () => {
    test('should accept valid rectangle objects', () => {
      const rect: Rect = {
        x: 10,
        y: 20,
        width: 100,
        height: 50
      };

      expect(rect.x).toBe(10);
      expect(rect.y).toBe(20);
      expect(rect.width).toBe(100);
      expect(rect.height).toBe(50);
    });
  });
});

describe('FeatureCodeManager', () => {
  let manager: FeatureCodeManager;

  beforeEach(() => {
    manager = new FeatureCodeManager();
  });

  describe('constructor', () => {
    test('should create empty manager', () => {
      expect(manager.getAllFeatures()).toHaveLength(0);
      expect(manager.getStats().totalFeatures).toBe(0);
    });
  });

  describe('loadFromMemory', () => {
    test('should load features from memory config', () => {
      const config = {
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
            }
          ],
          [FSMState.CONVERSATION]: [
            {
              id: 'conv_input',
              name: '输入框',
              type: FeatureType.DESC,
              value: '输入',
              confidence: 0.85,
              priority: 2
            }
          ]
        }
      };

      manager.loadFromMemory(config);

      expect(manager.getAllFeatures()).toHaveLength(2);
      expect(manager.getFeaturesForState(FSMState.WECHAT_MAIN)).toHaveLength(1);
      expect(manager.getFeaturesForState(FSMState.CONVERSATION)).toHaveLength(1);
    });

    test('should sort features by priority', () => {
      const config = {
        version: 'test-1.0',
        states: {
          [FSMState.WECHAT_MAIN]: [
            {
              id: 'main_feature_2',
              name: '特征2',
              type: FeatureType.TEXT,
              value: 'test2',
              confidence: 0.8,
              priority: 5
            },
            {
              id: 'main_feature_1',
              name: '特征1',
              type: FeatureType.TEXT,
              value: 'test1',
              confidence: 0.9,
              priority: 1
            }
          ]
        }
      };

      manager.loadFromMemory(config);

      const features = manager.getFeaturesForState(FSMState.WECHAT_MAIN);
      expect(features[0].id).toBe('main_feature_1');
      expect(features[1].id).toBe('main_feature_2');
    });
  });

  describe('getFeaturesForState', () => {
    beforeEach(() => {
      const config = {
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
            }
          ]
        }
      };
      manager.loadFromMemory(config);
    });

    test('should return features for existing state', () => {
      const features = manager.getFeaturesForState(FSMState.WECHAT_MAIN);
      expect(features).toHaveLength(1);
      expect(features[0].id).toBe('main_title');
    });

    test('should return empty array for non-existing state', () => {
      const features = manager.getFeaturesForState(FSMState.ERROR);
      expect(features).toHaveLength(0);
    });
  });

  describe('getFeature', () => {
    beforeEach(() => {
      const config = {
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
            }
          ]
        }
      };
      manager.loadFromMemory(config);
    });

    test('should return feature by ID', () => {
      const feature = manager.getFeature('main_title');
      expect(feature).toBeDefined();
      expect(feature!.id).toBe('main_title');
      expect(feature!.name).toBe('微信标题');
    });

    test('should return undefined for non-existing ID', () => {
      const feature = manager.getFeature('non_existing');
      expect(feature).toBeUndefined();
    });
  });

  describe('setFeature', () => {
    test('should add new feature', () => {
      const feature: FeatureCode = {
        id: 'new_feature',
        name: '新特征',
        type: FeatureType.TEXT,
        value: 'test',
        confidence: 0.8,
        priority: 1
      };

      manager.setFeature(feature);

      expect(manager.getFeature('new_feature')).toEqual(feature);
      expect(manager.getAllFeatures()).toHaveLength(1);
    });

    test('should update existing feature', () => {
      const feature1: FeatureCode = {
        id: 'test_feature',
        name: '测试特征',
        type: FeatureType.TEXT,
        value: 'old_value',
        confidence: 0.8,
        priority: 1
      };

      const feature2: FeatureCode = {
        id: 'test_feature',
        name: '更新特征',
        type: FeatureType.DESC,
        value: 'new_value',
        confidence: 0.9,
        priority: 2
      };

      manager.setFeature(feature1);
      manager.setFeature(feature2);

      const retrieved = manager.getFeature('test_feature');
      expect(retrieved).toEqual(feature2);
      expect(manager.getAllFeatures()).toHaveLength(1);
    });
  });

  describe('removeFeature', () => {
    beforeEach(() => {
      const feature: FeatureCode = {
        id: 'test_feature',
        name: '测试特征',
        type: FeatureType.TEXT,
        value: 'test',
        confidence: 0.8,
        priority: 1
      };
      manager.setFeature(feature);
    });

    test('should remove existing feature', () => {
      const result = manager.removeFeature('test_feature');
      expect(result).toBe(true);
      expect(manager.getFeature('test_feature')).toBeUndefined();
      expect(manager.getAllFeatures()).toHaveLength(0);
    });

    test('should return false for non-existing feature', () => {
      const result = manager.removeFeature('non_existing');
      expect(result).toBe(false);
    });
  });

  describe('getStats', () => {
    test('should return correct stats for empty manager', () => {
      const stats = manager.getStats();
      expect(stats.totalFeatures).toBe(0);
      expect(stats.stateCount).toBe(0);
      expect(stats.version).toBe('');
    });

    test('should return correct stats after loading features', () => {
      const config = {
        version: 'test-1.0',
        states: {
          [FSMState.WECHAT_MAIN]: [
            {
              id: 'main_text',
              name: '文本特征',
              type: FeatureType.TEXT,
              value: '微信',
              confidence: 0.9,
              priority: 1
            },
            {
              id: 'main_id',
              name: 'ID特征',
              type: FeatureType.ID,
              value: 'com.tencent.mm:id/title',
              confidence: 0.8,
              priority: 2
            }
          ],
          [FSMState.CONVERSATION]: [
            {
              id: 'conv_desc',
              name: '描述特征',
              type: FeatureType.DESC,
              value: '输入',
              confidence: 0.85,
              priority: 1
            }
          ]
        }
      };

      manager.loadFromMemory(config);

      const stats = manager.getStats();
      expect(stats.totalFeatures).toBe(3);
      expect(stats.stateCount).toBe(2);
      expect(stats.version).toBe('test-1.0');
      expect(stats.featuresByType[FeatureType.TEXT]).toBe(1);
      expect(stats.featuresByType[FeatureType.ID]).toBe(1);
      expect(stats.featuresByType[FeatureType.DESC]).toBe(1);
      expect(stats.featuresByType[FeatureType.BOUNDS]).toBe(0);
    });
  });

  describe('exportConfig', () => {
    test('should export current configuration', () => {
      const originalConfig = {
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
            }
          ]
        }
      };

      manager.loadFromMemory(originalConfig);
      const exportedConfig = manager.exportConfig();

      expect(exportedConfig.version).toBe('test-1.0');
      expect(exportedConfig.states[FSMState.WECHAT_MAIN]).toHaveLength(1);
      expect(exportedConfig.states[FSMState.WECHAT_MAIN][0].id).toBe('main_title');
    });
  });

  describe('validateConfig', () => {
    test('should validate correct config', () => {
      const config = {
        version: 'test-1.0',
        states: {
          [FSMState.WECHAT_MAIN]: [
            {
              id: 'main_title',
              name: '微信标题',
              type: FeatureType.TEXT,
              value: '微信'
            }
          ]
        }
      };

      const result = manager.validateConfig(config);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test('should detect missing version', () => {
      const config = {
        states: {
          [FSMState.WECHAT_MAIN]: []
        }
      };

      const result = manager.validateConfig(config);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Missing version field');
    });

    test('should detect missing states', () => {
      const config = {
        version: 'test-1.0'
      };

      const result = manager.validateConfig(config);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Missing or invalid states field');
    });

    test('should detect invalid state name', () => {
      const config = {
        version: 'test-1.0',
        states: {
          'INVALID_STATE': []
        }
      };

      const result = manager.validateConfig(config);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Invalid state name: INVALID_STATE');
    });

    test('should detect missing feature fields', () => {
      const config = {
        version: 'test-1.0',
        states: {
          [FSMState.WECHAT_MAIN]: [
            {
              name: '微信标题'
              // missing id, type, value
            }
          ]
        }
      };

      const result = manager.validateConfig(config);
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('event handling', () => {
    test('should support event listeners', () => {
      const mockHandler = jest.fn();
      manager.on('test-event', mockHandler);

      // 触发事件 (通过内部方法)
      (manager as any).emit('test-event', 'test-data');

      expect(mockHandler).toHaveBeenCalledWith('test-data');
    });
  });
});
