/**
 * ProfileManager单元测试
 */

import { ProfileManager } from '../../../src/hbm/Profile';
import { UserProfile } from '../../../src/hbm/types';
import * as fs from 'fs';
import * as path from 'path';

// Mock fs模块
jest.mock('fs');
const mockFs = fs as jest.Mocked<typeof fs>;

describe('ProfileManager', () => {
  let profileManager: ProfileManager;
  let testProfilesDir: string;

  beforeEach(() => {
    testProfilesDir = '/test/profiles';
    profileManager = new ProfileManager(testProfilesDir);
    jest.clearAllMocks();
  });

  describe('构造函数', () => {
    it('应该使用提供的profiles目录', () => {
      const manager = new ProfileManager('/custom/path');
      expect(manager).toBeInstanceOf(ProfileManager);
    });

    it('应该使用默认profiles目录', () => {
      const manager = new ProfileManager();
      expect(manager).toBeInstanceOf(ProfileManager);
    });
  });

  describe('loadAllProfiles', () => {
    it('应该加载目录中的所有JSON文件', async () => {
      const mockProfile: UserProfile = {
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

      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync.mockReturnValue(['test.json', 'other.txt', 'profile2.json'] as any);
      mockFs.readFileSync.mockReturnValue(JSON.stringify(mockProfile));

      await profileManager.loadAllProfiles();

      expect(mockFs.existsSync).toHaveBeenCalledWith(testProfilesDir);
      expect(mockFs.readdirSync).toHaveBeenCalledWith(testProfilesDir);
      expect(mockFs.readFileSync).toHaveBeenCalledTimes(2); // 只读取JSON文件

      expect(profileManager.getProfileIds()).toContain('test');
    });

    it('应该在目录不存在时抛出错误', async () => {
      mockFs.existsSync.mockReturnValue(false);

      await expect(profileManager.loadAllProfiles()).rejects.toThrow('Profiles directory not found');
    });

    it('应该在JSON解析失败时抛出错误', async () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync.mockReturnValue(['invalid.json'] as any);
      mockFs.readFileSync.mockReturnValue('invalid json');

      await expect(profileManager.loadAllProfiles()).rejects.toThrow();
    });
  });

  describe('画像验证', () => {
    it('应该验证必需字段', async () => {
      const invalidProfile = {
        id: 'test',
        // 缺少必需字段
      };

      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync.mockReturnValue(['invalid.json'] as any);
      mockFs.readFileSync.mockReturnValue(JSON.stringify(invalidProfile));

      await expect(profileManager.loadAllProfiles()).rejects.toThrow('Missing required field');
    });

    it('应该验证特征值范围', async () => {
      const invalidProfile = {
        id: 'test',
        name: '测试',
        description: '测试',
        characteristics: {
          reactionSpeed: 10, // 超出范围
          cautiousness: 3,
          activeness: 3,
          focus: 3
        },
        behaviors: {},
        rhythm: {}
      };

      mockFs.existsSync.mockReturnValue(true);
      mockFs.readdirSync.mockReturnValue(['invalid.json'] as any);
      mockFs.readFileSync.mockReturnValue(JSON.stringify(invalidProfile));

      await expect(profileManager.loadAllProfiles()).rejects.toThrow('Invalid reactionSpeed');
    });
  });

  describe('画像管理', () => {
    let testProfile: UserProfile;

    beforeEach(() => {
      testProfile = profileManager.createDefaultProfile();
      testProfile.id = 'test';
      testProfile.name = '测试用户';
    });

    it('应该添加画像', () => {
      profileManager.addProfile(testProfile);
      expect(profileManager.getProfile('test')).toBe(testProfile);
      expect(profileManager.getProfileIds()).toContain('test');
    });

    it('应该获取画像', () => {
      profileManager.addProfile(testProfile);
      const retrieved = profileManager.getProfile('test');
      expect(retrieved).toBe(testProfile);
    });

    it('应该在画像不存在时返回null', () => {
      const retrieved = profileManager.getProfile('nonexistent');
      expect(retrieved).toBeNull();
    });

    it('应该移除画像', () => {
      profileManager.addProfile(testProfile);
      const removed = profileManager.removeProfile('test');
      expect(removed).toBe(true);
      expect(profileManager.getProfile('test')).toBeNull();
    });

    it('应该在移除不存在的画像时返回false', () => {
      const removed = profileManager.removeProfile('nonexistent');
      expect(removed).toBe(false);
    });

    it('应该获取所有画像ID', () => {
      profileManager.addProfile(testProfile);
      const profile2 = { ...testProfile, id: 'test2' };
      profileManager.addProfile(profile2);

      const ids = profileManager.getProfileIds();
      expect(ids).toContain('test');
      expect(ids).toContain('test2');
      expect(ids).toHaveLength(2);
    });

    it('应该获取所有画像', () => {
      profileManager.addProfile(testProfile);
      const profile2 = { ...testProfile, id: 'test2' };
      profileManager.addProfile(profile2);

      const profiles = profileManager.getAllProfiles();
      expect(profiles).toHaveLength(2);
      expect(profiles).toContain(testProfile);
      expect(profiles).toContain(profile2);
    });
  });

  describe('createDefaultProfile', () => {
    it('应该创建有效的默认画像', () => {
      const defaultProfile = profileManager.createDefaultProfile();

      expect(defaultProfile.id).toBe('default');
      expect(defaultProfile.name).toBe('默认用户');
      expect(defaultProfile.characteristics.reactionSpeed).toBe(3);
      expect(defaultProfile.behaviors.typing.errorRate).toBe(0.02);
      expect(defaultProfile.rhythm.workingHours.start).toBe('09:00');
    });
  });

  describe('adjustProfile', () => {
    let baseProfile: UserProfile;

    beforeEach(() => {
      baseProfile = profileManager.createDefaultProfile();
    });

    it('应该调整速度倍数', () => {
      const adjusted = profileManager.adjustProfile(baseProfile, { speedMultiplier: 2 });

      expect(adjusted.behaviors.typing.speed.mean).toBe(baseProfile.behaviors.typing.speed.mean * 2);
      expect(adjusted.behaviors.typing.charInterval.mean).toBe(baseProfile.behaviors.typing.charInterval.mean / 2);
    });

    it('应该调整谨慎程度', () => {
      const adjusted = profileManager.adjustProfile(baseProfile, { cautionMultiplier: 1.5 });

      expect(adjusted.behaviors.clicking.thinkTime.mean).toBe(baseProfile.behaviors.clicking.thinkTime.mean * 1.5);
    });

    it('应该调整错误率', () => {
      const adjusted = profileManager.adjustProfile(baseProfile, { errorRateMultiplier: 2 });

      expect(adjusted.behaviors.typing.errorRate).toBe(baseProfile.behaviors.typing.errorRate * 2);
    });

    it('应该不修改原始画像', () => {
      const originalErrorRate = baseProfile.behaviors.typing.errorRate;
      profileManager.adjustProfile(baseProfile, { errorRateMultiplier: 2 });

      expect(baseProfile.behaviors.typing.errorRate).toBe(originalErrorRate);
    });
  });

  describe('saveProfile', () => {
    it('应该保存画像到文件', async () => {
      const testProfile = profileManager.createDefaultProfile();
      testProfile.id = 'test';

      await profileManager.saveProfile(testProfile);

      expect(mockFs.writeFileSync).toHaveBeenCalledWith(
        path.join(testProfilesDir, 'test.json'),
        expect.stringContaining('"id": "test"'),
        'utf-8'
      );
    });

    it('应该保存画像到指定路径', async () => {
      const testProfile = profileManager.createDefaultProfile();
      const customPath = '/custom/path/profile.json';

      await profileManager.saveProfile(testProfile, customPath);

      expect(mockFs.writeFileSync).toHaveBeenCalledWith(
        customPath,
        expect.any(String),
        'utf-8'
      );
    });

    it('应该在写入失败时抛出错误', async () => {
      const testProfile = profileManager.createDefaultProfile();
      mockFs.writeFileSync.mockImplementation(() => {
        throw new Error('Write failed');
      });

      await expect(profileManager.saveProfile(testProfile)).rejects.toThrow('Write failed');
    });
  });
});
