/**
 * Orchestrator编排调度层类型定义
 */

import { Intent } from '../intent/types';
import { BehaviorContext } from '../hbm/types';

/**
 * 任务优先级
 */
export enum TaskPriority {
  LOW = 1,
  NORMAL = 2,
  HIGH = 3,
  URGENT = 4,
  CRITICAL = 5
}

/**
 * 任务状态
 */
export enum TaskStatus {
  PENDING = 'pending',
  SCHEDULED = 'scheduled',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled'
}

/**
 * 调度策略
 */
export enum ScheduleStrategy {
  IMMEDIATE = 'immediate',      // 立即执行
  DELAYED = 'delayed',          // 延迟执行
  RHYTHM_BASED = 'rhythm_based', // 基于节律
  HUMAN_LIKE = 'human_like'     // 拟人化调度
}

/**
 * 任务定义
 */
export interface Task {
  /** 任务ID */
  id: string;
  /** 任务类型 */
  type: string;
  /** 关联的Intent */
  intent: Intent;
  /** 优先级 */
  priority: TaskPriority;
  /** 当前状态 */
  status: TaskStatus;
  /** 调度策略 */
  scheduleStrategy: ScheduleStrategy;
  /** 创建时间 */
  createdAt: number;
  /** 计划执行时间 */
  scheduledAt: number;
  /** 实际开始时间 */
  startedAt?: number;
  /** 完成时间 */
  completedAt?: number;
  /** 最大重试次数 */
  maxRetries: number;
  /** 当前重试次数 */
  retryCount: number;
  /** 超时时间(ms) */
  timeout: number;
  /** 任务依赖 */
  dependencies: string[];
  /** 任务标签 */
  tags: string[];
  /** 执行上下文 */
  context: BehaviorContext;
  /** 额外元数据 */
  metadata?: Record<string, any>;
}

/**
 * 任务执行结果
 */
export interface TaskResult {
  /** 任务ID */
  taskId: string;
  /** 执行状态 */
  status: TaskStatus;
  /** 执行结果数据 */
  result?: any;
  /** 错误信息 */
  error?: Error;
  /** 执行时长(ms) */
  duration: number;
  /** 执行时间戳 */
  executedAt: number;
  /** 额外信息 */
  extras?: Record<string, any>;
}

/**
 * 调度规则
 */
export interface ScheduleRule {
  /** 规则ID */
  id: string;
  /** 规则名称 */
  name: string;
  /** 规则描述 */
  description: string;
  /** 匹配条件 */
  condition: (task: Task, context: ScheduleContext) => boolean;
  /** 调度动作 */
  action: (task: Task, context: ScheduleContext) => ScheduleAction;
  /** 规则优先级 */
  priority: number;
  /** 是否启用 */
  enabled: boolean;
}

/**
 * 调度上下文
 */
export interface ScheduleContext {
  /** 当前时间 */
  currentTime: number;
  /** 队列中的任务数量 */
  queueSize: number;
  /** 正在执行的任务数量 */
  runningTasks: number;
  /** 系统负载 */
  systemLoad: number;
  /** 用户活跃状态 */
  userActive: boolean;
  /** 工作时间状态 */
  isWorkingHours: boolean;
  /** 最近执行的任务 */
  recentTasks: Task[];
  /** 当前应用状态 */
  appState: string;
}

/**
 * 调度动作
 */
export interface ScheduleAction {
  /** 动作类型 */
  type: 'execute' | 'delay' | 'skip' | 'reschedule' | 'cancel';
  /** 延迟时间(ms) */
  delay?: number;
  /** 新的调度时间 */
  rescheduleAt?: number;
  /** 动作原因 */
  reason?: string;
  /** 额外参数 */
  params?: Record<string, any>;
}

/**
 * 节律控制配置
 */
export interface RhythmConfig {
  /** 工作时段 */
  workingHours: {
    start: string;
    end: string;
  };
  /** 活跃时段响应延迟范围 */
  activeDelayRange: {
    min: number;
    max: number;
  };
  /** 非活跃时段响应延迟范围 */
  inactiveDelayRange: {
    min: number;
    max: number;
  };
  /** 休息间隔配置 */
  breakConfig: {
    /** 休息间隔(分钟) */
    intervalMinutes: number;
    /** 休息时长(分钟) */
    durationMinutes: number;
    /** 休息概率 */
    probability: number;
  };
  /** 频率限制 */
  rateLimits: {
    /** 每分钟最大任务数 */
    maxTasksPerMinute: number;
    /** 每小时最大任务数 */
    maxTasksPerHour: number;
    /** 同类型任务最小间隔(ms) */
    minIntervalBetweenSameType: number;
  };
}

/**
 * 冷却时间配置
 */
export interface CooldownConfig {
  /** 全局冷却时间(ms) */
  global: number;
  /** 按任务类型的冷却时间 */
  byTaskType: Record<string, number>;
  /** 按优先级的冷却时间 */
  byPriority: Record<TaskPriority, number>;
  /** 错误后的冷却时间 */
  onError: number;
}

/**
 * 人工接管配置
 */
export interface HandoverConfig {
  /** 检测间隔(ms) */
  detectionInterval: number;
  /** 接管超时时间(ms) */
  handoverTimeout: number;
  /** 恢复延迟时间(ms) */
  resumeDelay: number;
  /** 需要人工确认的任务类型 */
  requireConfirmation: string[];
}

/**
 * Orchestrator配置
 */
export interface OrchestratorConfig {
  /** 最大并发任务数 */
  maxConcurrentTasks: number;
  /** 任务队列最大长度 */
  maxQueueSize: number;
  /** 默认任务超时时间(ms) */
  defaultTimeout: number;
  /** 默认重试次数 */
  defaultMaxRetries: number;
  /** 调度间隔(ms) */
  scheduleInterval: number;
  /** 节律控制配置 */
  rhythm: RhythmConfig;
  /** 冷却时间配置 */
  cooldown: CooldownConfig;
  /** 人工接管配置 */
  handover: HandoverConfig;
  /** 是否启用拟人化调度 */
  enableHumanLikeScheduling: boolean;
}

/**
 * 任务队列接口
 */
export interface ITaskQueue {
  /** 添加任务 */
  enqueue(task: Task): void;
  /** 获取下一个任务 */
  dequeue(): Task | null;
  /** 按优先级获取任务 */
  dequeueByPriority(): Task | null;
  /** 获取指定任务 */
  getTask(taskId: string): Task | null;
  /** 移除任务 */
  removeTask(taskId: string): boolean;
  /** 获取队列大小 */
  size(): number;
  /** 获取所有任务 */
  getAllTasks(): Task[];
  /** 清空队列 */
  clear(): void;
}

/**
 * 调度器接口
 */
export interface IScheduler {
  /** 调度任务 */
  schedule(task: Task, context: ScheduleContext): ScheduleAction;
  /** 添加调度规则 */
  addRule(rule: ScheduleRule): void;
  /** 移除调度规则 */
  removeRule(ruleId: string): boolean;
  /** 获取所有规则 */
  getRules(): ScheduleRule[];
}

/**
 * 节律控制器接口
 */
export interface IRhythmController {
  /** 检查是否在工作时间 */
  isWorkingHours(): boolean;
  /** 获取当前应该的响应延迟 */
  getCurrentResponseDelay(): number;
  /** 检查是否应该休息 */
  shouldTakeBreak(): boolean;
  /** 检查频率限制 */
  checkRateLimit(taskType: string): boolean;
  /** 获取下次可执行时间 */
  getNextAvailableTime(taskType: string): number;
}

/**
 * Orchestrator主接口
 */
export interface IOrchestrator {
  /** 提交任务 */
  submitTask(intent: Intent, options?: Partial<Task>): Promise<string>;
  /** 取消任务 */
  cancelTask(taskId: string): Promise<boolean>;
  /** 暂停任务 */
  pauseTask(taskId: string): Promise<boolean>;
  /** 恢复任务 */
  resumeTask(taskId: string): Promise<boolean>;
  /** 获取任务状态 */
  getTaskStatus(taskId: string): TaskStatus | null;
  /** 获取任务结果 */
  getTaskResult(taskId: string): TaskResult | null;
  /** 启动调度器 */
  start(): Promise<void>;
  /** 停止调度器 */
  stop(): Promise<void>;
  /** 暂停所有任务 */
  pauseAll(): Promise<void>;
  /** 恢复所有任务 */
  resumeAll(): Promise<void>;
  /** 获取统计信息 */
  getStatistics(): OrchestratorStatistics;
}

/**
 * Orchestrator统计信息
 */
export interface OrchestratorStatistics {
  /** 总任务数 */
  totalTasks: number;
  /** 已完成任务数 */
  completedTasks: number;
  /** 失败任务数 */
  failedTasks: number;
  /** 当前队列大小 */
  queueSize: number;
  /** 正在执行的任务数 */
  runningTasks: number;
  /** 平均执行时间 */
  averageExecutionTime: number;
  /** 成功率 */
  successRate: number;
  /** 系统负载 */
  systemLoad: number;
}
