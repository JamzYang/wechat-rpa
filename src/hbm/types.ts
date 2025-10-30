/**
 * HBM引擎类型定义
 * 人类行为模型的核心数据结构
 */

/**
 * 行为参数 - 描述一个具体行为的时序和随机性参数
 */
export interface BehaviorParams {
  /** 基础延迟时间(ms) */
  baseDelay: number;
  /** 延迟随机范围(ms) */
  delayVariance: number;
  /** 动作持续时间(ms) */
  duration?: number;
  /** 动作强度/速度 */
  intensity?: number;
  /** 错误概率(0-1) */
  errorRate?: number;
  /** 额外的行为特征参数 */
  extras?: Record<string, any>;
}

/**
 * 行为分布配置 - 定义某类行为的统计分布
 */
export interface BehaviorDistribution {
  /** 分布类型 */
  type: 'normal' | 'uniform' | 'exponential' | 'custom';
  /** 均值 */
  mean: number;
  /** 标准差(正态分布) 或 范围(均匀分布) */
  variance: number;
  /** 最小值 */
  min: number;
  /** 最大值 */
  max: number;
  /** 自定义分布函数(可选) */
  customSampler?: () => number;
}

/**
 * 用户画像 - 定义一个数字人的行为特征
 */
export interface UserProfile {
  /** 画像ID */
  id: string;
  /** 画像名称 */
  name: string;
  /** 画像描述 */
  description: string;
  
  /** 基础特征 */
  characteristics: {
    /** 反应速度等级 1-5 (1=很慢, 5=很快) */
    reactionSpeed: number;
    /** 谨慎程度 1-5 (1=冲动, 5=谨慎) */
    cautiousness: number;
    /** 活跃程度 1-5 (1=被动, 5=主动) */
    activeness: number;
    /** 专注程度 1-5 (1=容易分心, 5=专注) */
    focus: number;
  };
  
  /** 行为分布配置 */
  behaviors: {
    /** 阅读行为 */
    reading: {
      /** 每字阅读时间分布(ms) */
      timePerChar: BehaviorDistribution;
      /** 停顿概率(句末、段末) */
      pauseProbability: number;
      /** 停顿时长分布 */
      pauseDuration: BehaviorDistribution;
    };
    
    /** 输入行为 */
    typing: {
      /** 打字速度分布(字符/分钟) */
      speed: BehaviorDistribution;
      /** 字符间停顿分布 */
      charInterval: BehaviorDistribution;
      /** 词间停顿分布 */
      wordInterval: BehaviorDistribution;
      /** 句间停顿分布 */
      sentenceInterval: BehaviorDistribution;
      /** 打错字概率 */
      errorRate: number;
      /** 回删重试概率 */
      retryRate: number;
    };
    
    /** 点击行为 */
    clicking: {
      /** 点击前思考时间 */
      thinkTime: BehaviorDistribution;
      /** 点击坐标偏移范围(像素) */
      coordinateOffset: number;
      /** 双击间隔时间 */
      doubleClickInterval: BehaviorDistribution;
    };
    
    /** 滑动行为 */
    swiping: {
      /** 滑动速度分布(像素/秒) */
      speed: BehaviorDistribution;
      /** 滑动轨迹抖动程度 */
      jitterLevel: number;
      /** 滑动停顿概率 */
      pauseProbability: number;
    };
    
    /** 浏览行为 */
    browsing: {
      /** 页面停留时间分布 */
      dwellTime: BehaviorDistribution;
      /** 滚动频率分布 */
      scrollFrequency: BehaviorDistribution;
      /** 返回概率(浏览后返回上级) */
      backProbability: number;
    };
  };
  
  /** 节律配置 */
  rhythm: {
    /** 工作时段 */
    workingHours: {
      start: string; // "09:00"
      end: string;   // "18:00"
    };
    /** 活跃时段内的响应延迟分布 */
    activeResponseDelay: BehaviorDistribution;
    /** 非活跃时段的响应延迟分布 */
    inactiveResponseDelay: BehaviorDistribution;
    /** 休息间隔分布(分钟) */
    breakInterval: BehaviorDistribution;
    /** 休息时长分布(分钟) */
    breakDuration: BehaviorDistribution;
  };
}

/**
 * 行为上下文 - 影响行为参数的环境因素
 */
export interface BehaviorContext {
  /** 当前时间 */
  timestamp: number;
  /** 当前应用状态 */
  appState: string;
  /** 最近行为历史 */
  recentActions: string[];
  /** 任务紧急程度 1-5 */
  urgency: number;
  /** 用户疲劳程度 0-1 */
  fatigueLevel: number;
  /** 额外上下文信息 */
  extras?: Record<string, any>;
}

/**
 * 采样结果 - HBM引擎输出的行为参数
 */
export interface SamplingResult {
  /** 行为类型 */
  actionType: string;
  /** 采样得到的行为参数 */
  params: BehaviorParams;
  /** 采样时的上下文 */
  context: BehaviorContext;
  /** 采样时间戳 */
  sampledAt: number;
  /** 使用的画像ID */
  profileId: string;
}

/**
 * HBM引擎接口
 */
export interface IHBMEngine {
  /** 加载用户画像 */
  loadProfile(profile: UserProfile): void;
  
  /** 设置当前画像 */
  setActiveProfile(profileId: string): void;
  
  /** 获取当前画像 */
  getActiveProfile(): UserProfile | null;
  
  /** 为指定行为类型采样参数 */
  sample(actionType: string, context?: Partial<BehaviorContext>): SamplingResult;
  
  /** 批量采样多个行为 */
  sampleBatch(actionTypes: string[], context?: Partial<BehaviorContext>): SamplingResult[];
  
  /** 更新行为上下文 */
  updateContext(context: Partial<BehaviorContext>): void;
  
  /** 获取当前上下文 */
  getContext(): BehaviorContext;
  
  // 阶段3预留接口
  /** 自校准接口(阶段3) */
  calibrate?(feedback: any[]): void;
  
  /** 参数优化接口(阶段3) */
  optimize?(metrics: any): void;
}

/**
 * 采样器接口
 */
export interface ISampler {
  /** 从分布中采样一个值 */
  sample(distribution: BehaviorDistribution): number;
  
  /** 采样坐标偏移 */
  sampleCoordinateOffset(maxOffset: number): { x: number; y: number };
  
  /** 采样布尔值(基于概率) */
  sampleBoolean(probability: number): boolean;
  
  /** 采样枚举值 */
  sampleEnum<T>(options: T[], weights?: number[]): T;
}

/**
 * 预定义的行为类型常量
 */
export const ActionTypes = {
  // 基础交互
  CLICK: 'click',
  DOUBLE_CLICK: 'double_click',
  LONG_PRESS: 'long_press',
  SWIPE: 'swipe',
  SCROLL: 'scroll',
  
  // 输入相关
  TYPE_TEXT: 'type_text',
  TYPE_CHAR: 'type_char',
  BACKSPACE: 'backspace',
  ENTER: 'enter',
  
  // 阅读相关
  READ_MESSAGE: 'read_message',
  READ_LIST: 'read_list',
  SCAN_PAGE: 'scan_page',
  
  // 导航相关
  NAVIGATE_BACK: 'navigate_back',
  SWITCH_TAB: 'switch_tab',
  OPEN_CHAT: 'open_chat',
  
  // 等待相关
  THINK: 'think',
  PAUSE: 'pause',
  IDLE: 'idle',
  
  // 复合行为
  SEND_MESSAGE: 'send_message',
  READ_AND_REPLY: 'read_and_reply',
  BROWSE_CHATS: 'browse_chats',
} as const;

export type ActionType = typeof ActionTypes[keyof typeof ActionTypes];
