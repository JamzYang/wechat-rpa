/**
 * 节律控制器
 * 负责控制任务执行的时间节律，模拟人类的作息和行为模式
 */

import { IRhythmController, RhythmConfig } from './types';

export class RhythmController implements IRhythmController {
  private config: RhythmConfig;
  private taskExecutionHistory: Map<string, number[]> = new Map(); // 任务类型 -> 执行时间戳数组
  private lastBreakTime: number = 0;
  private isOnBreak: boolean = false;
  private breakEndTime: number = 0;

  constructor(config: RhythmConfig) {
    this.config = config;
  }

  /**
   * 检查是否在工作时间
   */
  isWorkingHours(): boolean {
    const now = new Date();
    const currentTime = now.getHours() * 60 + now.getMinutes();
    
    const [startHour, startMin] = this.config.workingHours.start.split(':').map(Number);
    const [endHour, endMin] = this.config.workingHours.end.split(':').map(Number);
    
    const startTime = startHour * 60 + startMin;
    const endTime = endHour * 60 + endMin;
    
    return currentTime >= startTime && currentTime <= endTime;
  }

  /**
   * 获取当前应该的响应延迟
   */
  getCurrentResponseDelay(): number {
    const isWorking = this.isWorkingHours();
    const range = isWorking 
      ? this.config.activeDelayRange 
      : this.config.inactiveDelayRange;
    
    // 基础延迟 + 随机变化
    const baseDelay = range.min + Math.random() * (range.max - range.min);
    
    // 根据当前负载调整延迟
    const loadMultiplier = this.getLoadMultiplier();
    
    // 根据疲劳程度调整延迟
    const fatigueMultiplier = this.getFatigueMultiplier();
    
    return Math.round(baseDelay * loadMultiplier * fatigueMultiplier);
  }

  /**
   * 检查是否应该休息
   */
  shouldTakeBreak(): boolean {
    const now = Date.now();
    
    // 如果正在休息中
    if (this.isOnBreak) {
      if (now >= this.breakEndTime) {
        this.isOnBreak = false;
        console.log('Break ended, resuming normal operation');
        return false;
      }
      return true;
    }
    
    // 检查是否到了休息时间
    const timeSinceLastBreak = now - this.lastBreakTime;
    const breakIntervalMs = this.config.breakConfig.intervalMinutes * 60 * 1000;
    
    if (timeSinceLastBreak >= breakIntervalMs) {
      // 根据概率决定是否休息
      if (Math.random() < this.config.breakConfig.probability) {
        this.startBreak();
        return true;
      }
    }
    
    return false;
  }

  /**
   * 检查频率限制
   */
  checkRateLimit(taskType: string): boolean {
    const now = Date.now();
    const history = this.taskExecutionHistory.get(taskType) || [];
    
    // 清理过期的历史记录
    const oneHourAgo = now - 60 * 60 * 1000;
    const oneMinuteAgo = now - 60 * 1000;
    
    const recentHistory = history.filter(timestamp => timestamp > oneHourAgo);
    this.taskExecutionHistory.set(taskType, recentHistory);
    
    // 检查每分钟限制
    const lastMinuteCount = recentHistory.filter(timestamp => timestamp > oneMinuteAgo).length;
    if (lastMinuteCount >= this.config.rateLimits.maxTasksPerMinute) {
      console.log(`Rate limit exceeded for ${taskType}: ${lastMinuteCount} tasks in last minute`);
      return false;
    }
    
    // 检查每小时限制
    if (recentHistory.length >= this.config.rateLimits.maxTasksPerHour) {
      console.log(`Rate limit exceeded for ${taskType}: ${recentHistory.length} tasks in last hour`);
      return false;
    }
    
    // 检查同类型任务最小间隔
    if (recentHistory.length > 0) {
      const lastExecution = Math.max(...recentHistory);
      const timeSinceLastExecution = now - lastExecution;
      
      if (timeSinceLastExecution < this.config.rateLimits.minIntervalBetweenSameType) {
        console.log(`Minimum interval not met for ${taskType}: ${timeSinceLastExecution}ms since last execution`);
        return false;
      }
    }
    
    return true;
  }

  /**
   * 获取下次可执行时间
   */
  getNextAvailableTime(taskType: string): number {
    const now = Date.now();
    
    // 如果正在休息，返回休息结束时间
    if (this.isOnBreak) {
      return this.breakEndTime;
    }
    
    // 检查频率限制
    const history = this.taskExecutionHistory.get(taskType) || [];
    
    if (history.length === 0) {
      return now;
    }
    
    // 计算基于最小间隔的下次可执行时间
    const lastExecution = Math.max(...history);
    const minIntervalTime = lastExecution + this.config.rateLimits.minIntervalBetweenSameType;
    
    // 计算基于每分钟限制的下次可执行时间
    const oneMinuteAgo = now - 60 * 1000;
    const lastMinuteExecutions = history.filter(timestamp => timestamp > oneMinuteAgo);
    
    let rateLimitTime = now;
    if (lastMinuteExecutions.length >= this.config.rateLimits.maxTasksPerMinute) {
      // 找到最早的执行时间，加上一分钟
      const earliestInLastMinute = Math.min(...lastMinuteExecutions);
      rateLimitTime = earliestInLastMinute + 60 * 1000;
    }
    
    // 返回最晚的时间
    return Math.max(now, minIntervalTime, rateLimitTime);
  }

  /**
   * 记录任务执行
   */
  recordTaskExecution(taskType: string): void {
    const now = Date.now();
    const history = this.taskExecutionHistory.get(taskType) || [];
    history.push(now);
    
    // 只保留最近1小时的记录
    const oneHourAgo = now - 60 * 60 * 1000;
    const recentHistory = history.filter(timestamp => timestamp > oneHourAgo);
    this.taskExecutionHistory.set(taskType, recentHistory);
  }

  /**
   * 开始休息
   */
  private startBreak(): void {
    const now = Date.now();
    const breakDurationMs = this.config.breakConfig.durationMinutes * 60 * 1000;
    
    this.isOnBreak = true;
    this.lastBreakTime = now;
    this.breakEndTime = now + breakDurationMs;
    
    console.log(`Starting break for ${this.config.breakConfig.durationMinutes} minutes`);
  }

  /**
   * 获取负载倍数
   */
  private getLoadMultiplier(): number {
    // 根据当前执行的任务数量调整延迟
    const totalRecentTasks = Array.from(this.taskExecutionHistory.values())
      .flat()
      .filter(timestamp => Date.now() - timestamp < 5 * 60 * 1000) // 最近5分钟
      .length;
    
    // 任务越多，延迟越长
    return 1 + totalRecentTasks * 0.1;
  }

  /**
   * 获取疲劳倍数
   */
  private getFatigueMultiplier(): number {
    const now = Date.now();
    const workingHoursStart = this.getWorkingHoursStartTime();
    const workingHoursEnd = this.getWorkingHoursEndTime();
    
    if (now < workingHoursStart || now > workingHoursEnd) {
      // 非工作时间，疲劳程度较高
      return 2.0;
    }
    
    // 工作时间内，根据时间段调整疲劳程度
    const workingDuration = now - workingHoursStart;
    const totalWorkingTime = workingHoursEnd - workingHoursStart;
    const workingProgress = workingDuration / totalWorkingTime;
    
    // 工作时间越长，疲劳程度越高
    return 1 + workingProgress * 0.5;
  }

  /**
   * 获取今日工作时间开始时间戳
   */
  private getWorkingHoursStartTime(): number {
    const now = new Date();
    const [startHour, startMin] = this.config.workingHours.start.split(':').map(Number);
    
    const startTime = new Date(now);
    startTime.setHours(startHour, startMin, 0, 0);
    
    return startTime.getTime();
  }

  /**
   * 获取今日工作时间结束时间戳
   */
  private getWorkingHoursEndTime(): number {
    const now = new Date();
    const [endHour, endMin] = this.config.workingHours.end.split(':').map(Number);
    
    const endTime = new Date(now);
    endTime.setHours(endHour, endMin, 0, 0);
    
    return endTime.getTime();
  }

  /**
   * 获取统计信息
   */
  getStatistics(): {
    isWorkingHours: boolean;
    isOnBreak: boolean;
    breakEndTime: number | null;
    timeSinceLastBreak: number;
    taskExecutionCounts: Record<string, number>;
    currentResponseDelay: number;
  } {
    const now = Date.now();
    const taskExecutionCounts: Record<string, number> = {};
    
    for (const [taskType, history] of this.taskExecutionHistory.entries()) {
      taskExecutionCounts[taskType] = history.length;
    }
    
    return {
      isWorkingHours: this.isWorkingHours(),
      isOnBreak: this.isOnBreak,
      breakEndTime: this.isOnBreak ? this.breakEndTime : null,
      timeSinceLastBreak: this.lastBreakTime === 0 ? 0 : now - this.lastBreakTime,
      taskExecutionCounts,
      currentResponseDelay: this.getCurrentResponseDelay()
    };
  }

  /**
   * 更新配置
   */
  updateConfig(newConfig: Partial<RhythmConfig>): void {
    this.config = { ...this.config, ...newConfig };
    console.log('Rhythm controller configuration updated');
  }

  /**
   * 重置状态
   */
  reset(): void {
    this.taskExecutionHistory.clear();
    this.lastBreakTime = 0;
    this.isOnBreak = false;
    this.breakEndTime = 0;
    console.log('Rhythm controller state reset');
  }

  /**
   * 强制开始休息
   */
  forceBreak(durationMinutes?: number): void {
    const duration = durationMinutes || this.config.breakConfig.durationMinutes;
    const now = Date.now();
    
    this.isOnBreak = true;
    this.lastBreakTime = now;
    this.breakEndTime = now + duration * 60 * 1000;
    
    console.log(`Forced break started for ${duration} minutes`);
  }

  /**
   * 强制结束休息
   */
  endBreak(): void {
    if (this.isOnBreak) {
      this.isOnBreak = false;
      this.breakEndTime = 0;
      console.log('Break ended manually');
    }
  }
}
