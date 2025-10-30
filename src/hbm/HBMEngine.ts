/**
 * HBM引擎核心实现
 * Human Behavior Model Engine - 人类行为模型引擎
 */

import { EventEmitter } from 'events';
import { 
  IHBMEngine, 
  UserProfile, 
  BehaviorContext, 
  BehaviorParams, 
  SamplingResult,
  ActionTypes,
  ActionType,
  BehaviorDistribution
} from './types';
import { Sampler } from './Sampler';
import { ProfileManager } from './Profile';

export class HBMEngine extends EventEmitter implements IHBMEngine {
  private sampler: Sampler;
  private profileManager: ProfileManager;
  private activeProfile: UserProfile | null = null;
  private context: BehaviorContext;
  private actionHistory: Array<{ action: string; timestamp: number }> = [];
  private fatigueAccumulator: number = 0;
  private lastActivityTime: number = Date.now();

  constructor(profilesDir?: string, seed?: number) {
    super();
    
    this.sampler = new Sampler(seed);
    this.profileManager = new ProfileManager(profilesDir);
    
    // 初始化默认上下文
    this.context = {
      timestamp: Date.now(),
      appState: 'UNKNOWN',
      recentActions: [],
      urgency: 3,
      fatigueLevel: 0
    };

    // 定期更新疲劳度和上下文
    setInterval(() => this.updateFatigueLevel(), 60000); // 每分钟更新
  }

  /**
   * 初始化引擎
   */
  async initialize(): Promise<void> {
    try {
      await this.profileManager.loadAllProfiles();
      
      // 如果没有加载到任何画像，创建默认画像
      if (this.profileManager.getProfileIds().length === 0) {
        const defaultProfile = this.profileManager.createDefaultProfile();
        this.profileManager.addProfile(defaultProfile);
        console.log('Created default profile');
      }

      // 设置默认活跃画像
      const profileIds = this.profileManager.getProfileIds();
      if (profileIds.includes('normal')) {
        this.setActiveProfile('normal');
      } else {
        this.setActiveProfile(profileIds[0]);
      }

      this.emit('initialized');
      console.log('HBM Engine initialized successfully');
    } catch (error) {
      console.error('Failed to initialize HBM Engine:', error);
      throw error;
    }
  }

  /**
   * 加载用户画像
   */
  loadProfile(profile: UserProfile): void {
    this.profileManager.addProfile(profile);
    this.emit('profileLoaded', profile.id);
  }

  /**
   * 设置当前画像
   */
  setActiveProfile(profileId: string): void {
    const profile = this.profileManager.getProfile(profileId);
    if (!profile) {
      throw new Error(`Profile not found: ${profileId}`);
    }
    
    this.activeProfile = profile;
    this.emit('profileChanged', profileId);
    console.log(`Active profile set to: ${profile.name}`);
  }

  /**
   * 获取当前画像
   */
  getActiveProfile(): UserProfile | null {
    return this.activeProfile;
  }

  /**
   * 为指定行为类型采样参数
   */
  sample(actionType: string, context?: Partial<BehaviorContext>): SamplingResult {
    if (!this.activeProfile) {
      throw new Error('No active profile set');
    }

    // 更新上下文
    if (context) {
      this.updateContext(context);
    }

    // 获取行为参数
    const params = this.sampleBehaviorParams(actionType);
    
    // 记录采样结果
    const result: SamplingResult = {
      actionType,
      params,
      context: { ...this.context },
      sampledAt: Date.now(),
      profileId: this.activeProfile.id
    };

    // 更新行为历史
    this.recordAction(actionType);
    
    this.emit('sampled', result);
    return result;
  }

  /**
   * 批量采样多个行为
   */
  sampleBatch(actionTypes: string[], context?: Partial<BehaviorContext>): SamplingResult[] {
    return actionTypes.map(actionType => this.sample(actionType, context));
  }

  /**
   * 更新行为上下文
   */
  updateContext(context: Partial<BehaviorContext>): void {
    this.context = {
      ...this.context,
      ...context,
      timestamp: Date.now()
    };

    // 更新最近行为列表
    if (context.recentActions) {
      this.context.recentActions = context.recentActions.slice(-10); // 保留最近10个行为
    }

    this.emit('contextUpdated', this.context);
  }

  /**
   * 获取当前上下文
   */
  getContext(): BehaviorContext {
    return { ...this.context };
  }

  /**
   * 采样具体的行为参数
   */
  private sampleBehaviorParams(actionType: string): BehaviorParams {
    if (!this.activeProfile) {
      throw new Error('No active profile set');
    }

    const profile = this.activeProfile;
    const behaviors = profile.behaviors;

    // 根据行为类型采样不同的参数
    switch (actionType) {
      case ActionTypes.CLICK:
      case ActionTypes.DOUBLE_CLICK:
        return this.sampleClickParams(behaviors.clicking);
      
      case ActionTypes.TYPE_TEXT:
      case ActionTypes.TYPE_CHAR:
        return this.sampleTypingParams(behaviors.typing);
      
      case ActionTypes.READ_MESSAGE:
      case ActionTypes.READ_LIST:
        return this.sampleReadingParams(behaviors.reading);
      
      case ActionTypes.SWIPE:
      case ActionTypes.SCROLL:
        return this.sampleSwipingParams(behaviors.swiping);
      
      case ActionTypes.THINK:
      case ActionTypes.PAUSE:
        return this.sampleThinkingParams();
      
      case ActionTypes.BROWSE_CHATS:
        return this.sampleBrowsingParams(behaviors.browsing);
      
      default:
        return this.sampleGenericParams();
    }
  }

  /**
   * 采样点击行为参数
   */
  private sampleClickParams(clickBehavior: any): BehaviorParams {
    const thinkTime = this.sampler.sample(clickBehavior.thinkTime);
    const coordinateOffset = this.sampler.sampleCoordinateOffset(clickBehavior.coordinateOffset);
    
    return {
      baseDelay: thinkTime,
      delayVariance: thinkTime * 0.3,
      duration: this.sampler.sampleUniform(50, 150),
      extras: {
        coordinateOffset,
        doubleClickInterval: (actionType: string) => 
          actionType === ActionTypes.DOUBLE_CLICK 
            ? this.sampler.sample(clickBehavior.doubleClickInterval)
            : 0
      }
    };
  }

  /**
   * 采样输入行为参数
   */
  private sampleTypingParams(typingBehavior: any): BehaviorParams {
    const speed = this.sampler.sample(typingBehavior.speed); // 字符/分钟
    const charInterval = 60000 / speed; // 转换为毫秒间隔
    
    const errorRate = typingBehavior.errorRate * this.getErrorRateMultiplier();
    
    return {
      baseDelay: charInterval,
      delayVariance: charInterval * 0.5,
      errorRate,
      extras: {
        charInterval: this.sampler.sample(typingBehavior.charInterval),
        wordInterval: this.sampler.sample(typingBehavior.wordInterval),
        sentenceInterval: this.sampler.sample(typingBehavior.sentenceInterval),
        retryRate: typingBehavior.retryRate,
        shouldMakeError: this.sampler.sampleBoolean(errorRate)
      }
    };
  }

  /**
   * 采样阅读行为参数
   */
  private sampleReadingParams(readingBehavior: any): BehaviorParams {
    const timePerChar = this.sampler.sample(readingBehavior.timePerChar);
    const shouldPause = this.sampler.sampleBoolean(readingBehavior.pauseProbability);
    const pauseDuration = shouldPause ? this.sampler.sample(readingBehavior.pauseDuration) : 0;
    
    return {
      baseDelay: timePerChar,
      delayVariance: timePerChar * 0.4,
      extras: {
        timePerChar,
        shouldPause,
        pauseDuration,
        readingSpeed: this.getReadingSpeedMultiplier()
      }
    };
  }

  /**
   * 采样滑动行为参数
   */
  private sampleSwipingParams(swipingBehavior: any): BehaviorParams {
    const speed = this.sampler.sample(swipingBehavior.speed);
    const shouldPause = this.sampler.sampleBoolean(swipingBehavior.pauseProbability);
    
    return {
      baseDelay: 100,
      delayVariance: 50,
      duration: 300,
      intensity: speed,
      extras: {
        speed,
        jitterLevel: swipingBehavior.jitterLevel,
        shouldPause,
        trajectory: (startX: number, startY: number, endX: number, endY: number) =>
          this.sampler.sampleTrajectory(startX, startY, endX, endY, swipingBehavior.jitterLevel)
      }
    };
  }

  /**
   * 采样思考行为参数
   */
  private sampleThinkingParams(): BehaviorParams {
    if (!this.activeProfile) {
      throw new Error('No active profile set');
    }

    const baseThinkTime = this.isInWorkingHours() 
      ? this.sampler.sample(this.activeProfile.rhythm.activeResponseDelay)
      : this.sampler.sample(this.activeProfile.rhythm.inactiveResponseDelay);
    
    // 根据紧急程度调整思考时间
    const urgencyMultiplier = Math.max(0.2, 2 - this.context.urgency * 0.3);
    const adjustedThinkTime = baseThinkTime * urgencyMultiplier;
    
    return {
      baseDelay: adjustedThinkTime,
      delayVariance: adjustedThinkTime * 0.5,
      extras: {
        urgencyMultiplier,
        isWorkingHours: this.isInWorkingHours()
      }
    };
  }

  /**
   * 采样浏览行为参数
   */
  private sampleBrowsingParams(browsingBehavior: any): BehaviorParams {
    const dwellTime = this.sampler.sample(browsingBehavior.dwellTime);
    const scrollFrequency = this.sampler.sample(browsingBehavior.scrollFrequency);
    const shouldGoBack = this.sampler.sampleBoolean(browsingBehavior.backProbability);
    
    return {
      baseDelay: dwellTime,
      delayVariance: dwellTime * 0.3,
      extras: {
        dwellTime,
        scrollFrequency,
        shouldGoBack,
        scrollCount: Math.floor(dwellTime / scrollFrequency)
      }
    };
  }

  /**
   * 采样通用行为参数
   */
  private sampleGenericParams(): BehaviorParams {
    return {
      baseDelay: this.sampler.sampleUniform(200, 1000),
      delayVariance: 300,
      duration: this.sampler.sampleUniform(100, 500)
    };
  }

  /**
   * 记录行为到历史
   */
  private recordAction(actionType: string): void {
    const now = Date.now();
    this.actionHistory.push({ action: actionType, timestamp: now });
    
    // 保留最近100个行为
    if (this.actionHistory.length > 100) {
      this.actionHistory = this.actionHistory.slice(-100);
    }
    
    // 更新上下文中的最近行为
    this.context.recentActions = this.actionHistory
      .slice(-10)
      .map(item => item.action);
    
    this.lastActivityTime = now;
  }

  /**
   * 更新疲劳度
   */
  private updateFatigueLevel(): void {
    const now = Date.now();
    const timeSinceLastActivity = now - this.lastActivityTime;
    
    // 如果长时间无活动，疲劳度降低
    if (timeSinceLastActivity > 300000) { // 5分钟
      this.fatigueAccumulator = Math.max(0, this.fatigueAccumulator - 0.1);
    } else {
      // 根据活动频率增加疲劳度
      const recentActivityCount = this.actionHistory.filter(
        item => now - item.timestamp < 300000
      ).length;
      
      if (recentActivityCount > 20) {
        this.fatigueAccumulator = Math.min(1, this.fatigueAccumulator + 0.05);
      }
    }
    
    this.context.fatigueLevel = this.fatigueAccumulator;
  }

  /**
   * 判断是否在工作时间
   */
  private isInWorkingHours(): boolean {
    if (!this.activeProfile) return true;
    
    const now = new Date();
    const currentTime = now.getHours() * 60 + now.getMinutes();
    
    const workingHours = this.activeProfile.rhythm.workingHours;
    const [startHour, startMin] = workingHours.start.split(':').map(Number);
    const [endHour, endMin] = workingHours.end.split(':').map(Number);
    
    const startTime = startHour * 60 + startMin;
    const endTime = endHour * 60 + endMin;
    
    return currentTime >= startTime && currentTime <= endTime;
  }

  /**
   * 获取错误率倍数(基于疲劳度)
   */
  private getErrorRateMultiplier(): number {
    return 1 + this.context.fatigueLevel * 2; // 疲劳时错误率增加
  }

  /**
   * 获取阅读速度倍数
   */
  private getReadingSpeedMultiplier(): number {
    const urgencyFactor = this.context.urgency / 3; // 紧急程度影响
    const fatigueFactor = 1 - this.context.fatigueLevel * 0.3; // 疲劳影响
    return urgencyFactor * fatigueFactor;
  }

  /**
   * 获取行为统计信息
   */
  getStatistics(): {
    totalActions: number;
    recentActions: number;
    fatigueLevel: number;
    activeProfile: string | null;
    isWorkingHours: boolean;
  } {
    const now = Date.now();
    const recentActions = this.actionHistory.filter(
      item => now - item.timestamp < 3600000 // 最近1小时
    ).length;

    return {
      totalActions: this.actionHistory.length,
      recentActions,
      fatigueLevel: this.context.fatigueLevel,
      activeProfile: this.activeProfile?.id || null,
      isWorkingHours: this.isInWorkingHours()
    };
  }

  /**
   * 重置引擎状态
   */
  reset(): void {
    this.actionHistory = [];
    this.fatigueAccumulator = 0;
    this.lastActivityTime = Date.now();
    this.context = {
      timestamp: Date.now(),
      appState: 'UNKNOWN',
      recentActions: [],
      urgency: 3,
      fatigueLevel: 0
    };
    
    this.emit('reset');
  }

  /**
   * 销毁引擎
   */
  destroy(): void {
    this.removeAllListeners();
    this.reset();
  }
}
