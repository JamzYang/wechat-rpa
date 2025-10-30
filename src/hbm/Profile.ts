/**
 * 用户画像管理器
 * 负责加载、管理和提供用户画像配置
 */

import { UserProfile, BehaviorDistribution } from './types';
import * as fs from 'fs';
import * as path from 'path';

export class ProfileManager {
  private profiles: Map<string, UserProfile> = new Map();
  private profilesDir: string;

  constructor(profilesDir?: string) {
    this.profilesDir = profilesDir || path.join(__dirname, 'profiles');
  }

  /**
   * 加载所有画像配置文件
   */
  async loadAllProfiles(): Promise<void> {
    try {
      if (!fs.existsSync(this.profilesDir)) {
        throw new Error(`Profiles directory not found: ${this.profilesDir}`);
      }

      const files = fs.readdirSync(this.profilesDir);
      const jsonFiles = files.filter(file => file.endsWith('.json'));

      for (const file of jsonFiles) {
        const filePath = path.join(this.profilesDir, file);
        await this.loadProfile(filePath);
      }

      console.log(`Loaded ${this.profiles.size} user profiles`);
    } catch (error) {
      console.error('Failed to load profiles:', error);
      throw error;
    }
  }

  /**
   * 加载单个画像配置文件
   */
  async loadProfile(filePath: string): Promise<UserProfile> {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const profileData = JSON.parse(content);
      
      // 验证画像数据
      this.validateProfile(profileData);
      
      const profile = profileData as UserProfile;
      this.profiles.set(profile.id, profile);
      
      console.log(`Loaded profile: ${profile.id} (${profile.name})`);
      return profile;
    } catch (error) {
      console.error(`Failed to load profile from ${filePath}:`, error);
      throw error;
    }
  }

  /**
   * 验证画像配置的完整性
   */
  private validateProfile(profile: any): void {
    const required = ['id', 'name', 'description', 'characteristics', 'behaviors', 'rhythm'];
    
    for (const field of required) {
      if (!profile[field]) {
        throw new Error(`Missing required field: ${field}`);
      }
    }

    // 验证特征值范围
    const chars = profile.characteristics;
    const charFields = ['reactionSpeed', 'cautiousness', 'activeness', 'focus'];
    
    for (const field of charFields) {
      const value = chars[field];
      if (typeof value !== 'number' || value < 1 || value > 5) {
        throw new Error(`Invalid ${field}: must be number between 1-5`);
      }
    }

    // 验证行为分布配置
    this.validateBehaviorDistributions(profile.behaviors);
  }

  /**
   * 验证行为分布配置
   */
  private validateBehaviorDistributions(behaviors: any): void {
    const validateDistribution = (dist: any, name: string) => {
      if (!dist.type || !['normal', 'uniform', 'exponential', 'custom'].includes(dist.type)) {
        throw new Error(`Invalid distribution type for ${name}`);
      }
      
      if (typeof dist.mean !== 'number' || typeof dist.min !== 'number' || typeof dist.max !== 'number') {
        throw new Error(`Invalid distribution parameters for ${name}`);
      }
      
      if (dist.min >= dist.max) {
        throw new Error(`Invalid range for ${name}: min must be less than max`);
      }
    };

    // 验证各种行为的分布配置
    const behaviorTypes = ['reading', 'typing', 'clicking', 'swiping', 'browsing'];
    
    for (const behaviorType of behaviorTypes) {
      const behavior = behaviors[behaviorType];
      if (!behavior) continue;

      // 验证每个行为类型下的分布
      Object.entries(behavior).forEach(([key, value]) => {
        if (value && typeof value === 'object' && 'type' in value) {
          validateDistribution(value, `${behaviorType}.${key}`);
        }
      });
    }
  }

  /**
   * 获取画像
   */
  getProfile(profileId: string): UserProfile | null {
    return this.profiles.get(profileId) || null;
  }

  /**
   * 获取所有画像ID
   */
  getProfileIds(): string[] {
    return Array.from(this.profiles.keys());
  }

  /**
   * 获取所有画像
   */
  getAllProfiles(): UserProfile[] {
    return Array.from(this.profiles.values());
  }

  /**
   * 添加画像
   */
  addProfile(profile: UserProfile): void {
    this.validateProfile(profile);
    this.profiles.set(profile.id, profile);
  }

  /**
   * 移除画像
   */
  removeProfile(profileId: string): boolean {
    return this.profiles.delete(profileId);
  }

  /**
   * 创建默认画像
   */
  createDefaultProfile(): UserProfile {
    return {
      id: 'default',
      name: '默认用户',
      description: '系统默认的用户行为画像',
      characteristics: {
        reactionSpeed: 3,
        cautiousness: 3,
        activeness: 3,
        focus: 3
      },
      behaviors: {
        reading: {
          timePerChar: this.createDefaultDistribution(150, 50, 80, 300),
          pauseProbability: 0.3,
          pauseDuration: this.createDefaultDistribution(800, 400, 200, 3000, 'exponential')
        },
        typing: {
          speed: this.createDefaultDistribution(140, 30, 80, 220),
          charInterval: this.createDefaultDistribution(120, 60, 50, 500, 'exponential'),
          wordInterval: this.createDefaultDistribution(300, 150, 100, 800),
          sentenceInterval: this.createDefaultDistribution(1000, 500, 300, 3000),
          errorRate: 0.02,
          retryRate: 0.8
        },
        clicking: {
          thinkTime: this.createDefaultDistribution(500, 300, 100, 2000, 'exponential'),
          coordinateOffset: 8,
          doubleClickInterval: this.createDefaultDistribution(200, 50, 100, 400)
        },
        swiping: {
          speed: this.createDefaultDistribution(800, 200, 400, 1500),
          jitterLevel: 0.15,
          pauseProbability: 0.1
        },
        browsing: {
          dwellTime: this.createDefaultDistribution(3000, 2000, 500, 15000, 'exponential'),
          scrollFrequency: this.createDefaultDistribution(2000, 1000, 500, 8000, 'exponential'),
          backProbability: 0.7
        }
      },
      rhythm: {
        workingHours: {
          start: '09:00',
          end: '18:00'
        },
        activeResponseDelay: this.createDefaultDistribution(2000, 1500, 300, 10000, 'exponential'),
        inactiveResponseDelay: this.createDefaultDistribution(30000, 20000, 5000, 300000, 'exponential'),
        breakInterval: this.createDefaultDistribution(45, 20, 15, 120, 'exponential'),
        breakDuration: this.createDefaultDistribution(5, 3, 1, 15, 'exponential')
      }
    };
  }

  /**
   * 创建默认分布配置
   */
  private createDefaultDistribution(
    mean: number,
    variance: number,
    min: number,
    max: number,
    type: 'normal' | 'uniform' | 'exponential' = 'normal'
  ): BehaviorDistribution {
    return {
      type,
      mean,
      variance,
      min,
      max
    };
  }

  /**
   * 根据特征调整画像参数
   * 用于动态调整画像以适应不同场景
   */
  adjustProfile(
    baseProfile: UserProfile,
    adjustments: {
      speedMultiplier?: number;
      cautionMultiplier?: number;
      errorRateMultiplier?: number;
    }
  ): UserProfile {
    const adjusted = JSON.parse(JSON.stringify(baseProfile)) as UserProfile;
    
    const { speedMultiplier = 1, cautionMultiplier = 1, errorRateMultiplier = 1 } = adjustments;

    // 调整打字速度
    if (speedMultiplier !== 1) {
      adjusted.behaviors.typing.speed.mean *= speedMultiplier;
      adjusted.behaviors.typing.charInterval.mean /= speedMultiplier;
      adjusted.behaviors.typing.wordInterval.mean /= speedMultiplier;
    }

    // 调整谨慎程度
    if (cautionMultiplier !== 1) {
      adjusted.behaviors.clicking.thinkTime.mean *= cautionMultiplier;
      adjusted.behaviors.reading.pauseDuration.mean *= cautionMultiplier;
    }

    // 调整错误率
    if (errorRateMultiplier !== 1) {
      adjusted.behaviors.typing.errorRate *= errorRateMultiplier;
    }

    return adjusted;
  }

  /**
   * 保存画像到文件
   */
  async saveProfile(profile: UserProfile, filePath?: string): Promise<void> {
    const targetPath = filePath || path.join(this.profilesDir, `${profile.id}.json`);
    
    try {
      const content = JSON.stringify(profile, null, 2);
      fs.writeFileSync(targetPath, content, 'utf-8');
      console.log(`Saved profile ${profile.id} to ${targetPath}`);
    } catch (error) {
      console.error(`Failed to save profile ${profile.id}:`, error);
      throw error;
    }
  }
}
