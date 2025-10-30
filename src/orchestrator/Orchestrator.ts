/**
 * Orchestrator核心实现
 * 编排调度层 - 负责任务的调度、执行和协调
 */

import { EventEmitter } from 'events';
import { 
  IOrchestrator, 
  Task, 
  TaskResult, 
  TaskStatus, 
  TaskPriority,
  ScheduleStrategy,
  ScheduleContext,
  OrchestratorConfig,
  OrchestratorStatistics
} from './types';
import { Intent } from '../intent/types';
import { BehaviorContext } from '../hbm/types';
import { TaskQueue } from './TaskQueue';
import { Scheduler } from './Scheduler';
import { RhythmController } from './RhythmController';

export class Orchestrator extends EventEmitter implements IOrchestrator {
  private config: OrchestratorConfig;
  private taskQueue: TaskQueue;
  private scheduler: Scheduler;
  private rhythmController: RhythmController;
  
  private isRunning: boolean = false;
  private isPaused: boolean = false;
  private runningTasks: Map<string, Task> = new Map();
  private taskResults: Map<string, TaskResult> = new Map();
  private scheduleTimer: NodeJS.Timeout | null = null;
  
  private statistics: {
    totalTasks: number;
    completedTasks: number;
    failedTasks: number;
    totalExecutionTime: number;
  } = {
    totalTasks: 0,
    completedTasks: 0,
    failedTasks: 0,
    totalExecutionTime: 0
  };

  constructor(config: OrchestratorConfig) {
    super();
    this.config = config;
    this.taskQueue = new TaskQueue(config.maxQueueSize);
    this.scheduler = new Scheduler();
    this.rhythmController = new RhythmController(config.rhythm);
  }

  /**
   * 提交任务
   */
  async submitTask(intent: Intent, options: Partial<Task> = {}): Promise<string> {
    const taskId = this.generateTaskId();
    const now = Date.now();
    
    const task: Task = {
      id: taskId,
      type: intent.type,
      intent,
      priority: options.priority || TaskPriority.NORMAL,
      status: TaskStatus.PENDING,
      scheduleStrategy: options.scheduleStrategy || ScheduleStrategy.HUMAN_LIKE,
      createdAt: now,
      scheduledAt: options.scheduledAt || now,
      maxRetries: options.maxRetries || this.config.defaultMaxRetries,
      retryCount: 0,
      timeout: options.timeout || this.config.defaultTimeout,
      dependencies: options.dependencies || [],
      tags: options.tags || [],
      context: options.context || this.createDefaultContext(),
      metadata: options.metadata
    };

    try {
      this.taskQueue.enqueue(task);
      this.statistics.totalTasks++;
      
      this.emit('taskSubmitted', task);
      console.log(`Task ${taskId} submitted: ${intent.type}`);
      
      return taskId;
    } catch (error) {
      console.error(`Failed to submit task ${taskId}:`, error);
      throw error;
    }
  }

  /**
   * 取消任务
   */
  async cancelTask(taskId: string): Promise<boolean> {
    const task = this.taskQueue.getTask(taskId);
    if (!task) {
      return false;
    }

    // 如果任务正在运行，需要停止执行
    if (task.status === TaskStatus.RUNNING) {
      this.runningTasks.delete(taskId);
    }

    this.taskQueue.updateTaskStatus(taskId, TaskStatus.CANCELLED);
    this.emit('taskCancelled', task);
    console.log(`Task ${taskId} cancelled`);
    
    return true;
  }

  /**
   * 暂停任务
   */
  async pauseTask(taskId: string): Promise<boolean> {
    const task = this.taskQueue.getTask(taskId);
    if (!task || task.status !== TaskStatus.RUNNING) {
      return false;
    }

    this.taskQueue.updateTaskStatus(taskId, TaskStatus.PAUSED);
    this.emit('taskPaused', task);
    console.log(`Task ${taskId} paused`);
    
    return true;
  }

  /**
   * 恢复任务
   */
  async resumeTask(taskId: string): Promise<boolean> {
    const task = this.taskQueue.getTask(taskId);
    if (!task || task.status !== TaskStatus.PAUSED) {
      return false;
    }

    this.taskQueue.updateTaskStatus(taskId, TaskStatus.PENDING);
    this.emit('taskResumed', task);
    console.log(`Task ${taskId} resumed`);
    
    return true;
  }

  /**
   * 获取任务状态
   */
  getTaskStatus(taskId: string): TaskStatus | null {
    const task = this.taskQueue.getTask(taskId);
    return task ? task.status : null;
  }

  /**
   * 获取任务结果
   */
  getTaskResult(taskId: string): TaskResult | null {
    return this.taskResults.get(taskId) || null;
  }

  /**
   * 启动调度器
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('Orchestrator is already running');
      return;
    }

    this.isRunning = true;
    this.isPaused = false;
    
    // 启动调度循环
    this.scheduleTimer = setInterval(() => {
      this.scheduleLoop();
    }, this.config.scheduleInterval);

    this.emit('started');
    console.log('Orchestrator started');
  }

  /**
   * 停止调度器
   */
  async stop(): Promise<void> {
    if (!this.isRunning) {
      console.log('Orchestrator is not running');
      return;
    }

    this.isRunning = false;
    
    if (this.scheduleTimer) {
      clearInterval(this.scheduleTimer);
      this.scheduleTimer = null;
    }

    // 等待正在运行的任务完成
    await this.waitForRunningTasks();

    this.emit('stopped');
    console.log('Orchestrator stopped');
  }

  /**
   * 暂停所有任务
   */
  async pauseAll(): Promise<void> {
    this.isPaused = true;
    this.emit('pausedAll');
    console.log('All tasks paused');
  }

  /**
   * 恢复所有任务
   */
  async resumeAll(): Promise<void> {
    this.isPaused = false;
    this.emit('resumedAll');
    console.log('All tasks resumed');
  }

  /**
   * 获取统计信息
   */
  getStatistics(): OrchestratorStatistics {
    const queueStats = this.taskQueue.getStatistics();
    const rhythmStats = this.rhythmController.getStatistics();
    
    return {
      totalTasks: this.statistics.totalTasks,
      completedTasks: this.statistics.completedTasks,
      failedTasks: this.statistics.failedTasks,
      queueSize: queueStats.total,
      runningTasks: this.runningTasks.size,
      averageExecutionTime: this.statistics.completedTasks > 0 
        ? this.statistics.totalExecutionTime / this.statistics.completedTasks 
        : 0,
      successRate: this.statistics.totalTasks > 0 
        ? this.statistics.completedTasks / this.statistics.totalTasks 
        : 0,
      systemLoad: this.calculateSystemLoad()
    };
  }

  /**
   * 调度循环
   */
  private async scheduleLoop(): Promise<void> {
    if (!this.isRunning || this.isPaused) {
      return;
    }

    try {
      // 检查是否应该休息
      if (this.rhythmController.shouldTakeBreak()) {
        console.log('Taking a break...');
        return;
      }

      // 检查并发限制
      if (this.runningTasks.size >= this.config.maxConcurrentTasks) {
        return;
      }

      // 获取下一个可执行的任务
      const task = this.getNextExecutableTask();
      if (!task) {
        return;
      }

      // 创建调度上下文
      const context = this.createScheduleContext();
      
      // 调度任务
      const action = this.scheduler.schedule(task, context);
      
      // 执行调度动作
      await this.executeScheduleAction(task, action);
      
    } catch (error) {
      console.error('Error in schedule loop:', error);
      this.emit('scheduleError', error);
    }
  }

  /**
   * 获取下一个可执行的任务
   */
  private getNextExecutableTask(): Task | null {
    // 优先获取高优先级任务
    let task = this.taskQueue.dequeueByPriority();
    
    if (!task) {
      // 如果没有高优先级任务，获取普通任务
      task = this.taskQueue.dequeue();
    }

    // 检查任务是否可以执行
    if (task && this.canExecuteTask(task)) {
      return task;
    }

    return null;
  }

  /**
   * 检查任务是否可以执行
   */
  private canExecuteTask(task: Task): boolean {
    // 检查频率限制
    if (!this.rhythmController.checkRateLimit(task.type)) {
      return false;
    }

    // 检查冷却时间
    if (!this.checkCooldown(task)) {
      return false;
    }

    // 检查依赖
    if (!this.checkDependencies(task)) {
      return false;
    }

    return true;
  }

  /**
   * 执行调度动作
   */
  private async executeScheduleAction(task: Task, action: any): Promise<void> {
    switch (action.type) {
      case 'execute':
        await this.executeTask(task);
        break;
        
      case 'delay':
        this.delayTask(task, action.delay);
        break;
        
      case 'reschedule':
        this.rescheduleTask(task, action.rescheduleAt);
        break;
        
      case 'skip':
        this.skipTask(task, action.reason);
        break;
        
      case 'cancel':
        await this.cancelTask(task.id);
        break;
        
      default:
        console.warn(`Unknown schedule action: ${action.type}`);
    }
  }

  /**
   * 执行任务
   */
  private async executeTask(task: Task): Promise<void> {
    try {
      // 更新任务状态
      this.taskQueue.updateTaskStatus(task.id, TaskStatus.RUNNING);
      this.runningTasks.set(task.id, task);
      
      // 记录任务执行
      this.rhythmController.recordTaskExecution(task.type);
      
      this.emit('taskStarted', task);
      console.log(`Executing task ${task.id}: ${task.type}`);
      
      const startTime = Date.now();
      
      // 这里应该调用具体的任务执行器
      // 目前先模拟执行
      const result = await this.simulateTaskExecution(task);
      
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      // 创建任务结果
      const taskResult: TaskResult = {
        taskId: task.id,
        status: TaskStatus.COMPLETED,
        result,
        duration,
        executedAt: endTime
      };
      
      // 保存结果
      this.taskResults.set(task.id, taskResult);
      this.taskQueue.updateTaskStatus(task.id, TaskStatus.COMPLETED);
      this.runningTasks.delete(task.id);
      
      // 更新统计信息
      this.statistics.completedTasks++;
      this.statistics.totalExecutionTime += duration;
      
      this.emit('taskCompleted', task, taskResult);
      console.log(`Task ${task.id} completed in ${duration}ms`);
      
    } catch (error) {
      await this.handleTaskError(task, error as Error);
    }
  }

  /**
   * 模拟任务执行
   */
  private async simulateTaskExecution(task: Task): Promise<any> {
    // 模拟执行时间
    const executionTime = 1000 + Math.random() * 3000; // 1-4秒
    await new Promise(resolve => setTimeout(resolve, executionTime));
    
    // 模拟执行结果
    return {
      taskId: task.id,
      intentType: task.intent.type,
      executedAt: Date.now(),
      success: true
    };
  }

  /**
   * 处理任务错误
   */
  private async handleTaskError(task: Task, error: Error): Promise<void> {
    console.error(`Task ${task.id} failed:`, error);
    
    task.retryCount++;
    
    if (task.retryCount < task.maxRetries) {
      // 重试任务
      const retryDelay = this.calculateRetryDelay(task.retryCount);
      this.delayTask(task, retryDelay);
      
      console.log(`Task ${task.id} will retry in ${retryDelay}ms (attempt ${task.retryCount + 1}/${task.maxRetries})`);
    } else {
      // 任务失败
      const taskResult: TaskResult = {
        taskId: task.id,
        status: TaskStatus.FAILED,
        error,
        duration: 0,
        executedAt: Date.now()
      };
      
      this.taskResults.set(task.id, taskResult);
      this.taskQueue.updateTaskStatus(task.id, TaskStatus.FAILED);
      this.runningTasks.delete(task.id);
      
      this.statistics.failedTasks++;
      
      this.emit('taskFailed', task, taskResult);
      console.log(`Task ${task.id} failed permanently after ${task.retryCount} retries`);
    }
  }

  /**
   * 延迟任务
   */
  private delayTask(task: Task, delay: number): void {
    const newScheduleTime = Date.now() + delay;
    this.taskQueue.rescheduleTask(task.id, newScheduleTime);
    console.log(`Task ${task.id} delayed by ${delay}ms`);
  }

  /**
   * 重新调度任务
   */
  private rescheduleTask(task: Task, scheduleTime: number): void {
    this.taskQueue.rescheduleTask(task.id, scheduleTime);
    console.log(`Task ${task.id} rescheduled to ${new Date(scheduleTime).toISOString()}`);
  }

  /**
   * 跳过任务
   */
  private skipTask(task: Task, reason: string): void {
    this.taskQueue.updateTaskStatus(task.id, TaskStatus.CANCELLED);
    console.log(`Task ${task.id} skipped: ${reason}`);
  }

  /**
   * 创建调度上下文
   */
  private createScheduleContext(): ScheduleContext {
    const queueStats = this.taskQueue.getStatistics();
    const rhythmStats = this.rhythmController.getStatistics();
    
    return {
      currentTime: Date.now(),
      queueSize: queueStats.total,
      runningTasks: this.runningTasks.size,
      systemLoad: this.calculateSystemLoad(),
      userActive: false, // TODO: 实现用户活跃检测
      isWorkingHours: rhythmStats.isWorkingHours,
      recentTasks: this.getRecentTasks(),
      appState: 'UNKNOWN' // TODO: 从FSM获取应用状态
    };
  }

  /**
   * 创建默认上下文
   */
  private createDefaultContext(): BehaviorContext {
    return {
      timestamp: Date.now(),
      appState: 'UNKNOWN',
      recentActions: [],
      urgency: 3,
      fatigueLevel: 0
    };
  }

  /**
   * 检查冷却时间
   */
  private checkCooldown(task: Task): boolean {
    // TODO: 实现冷却时间检查
    return true;
  }

  /**
   * 检查依赖
   */
  private checkDependencies(task: Task): boolean {
    if (!task.dependencies || task.dependencies.length === 0) {
      return true;
    }

    return task.dependencies.every(depId => {
      const depTask = this.taskQueue.getTask(depId);
      return depTask && depTask.status === TaskStatus.COMPLETED;
    });
  }

  /**
   * 计算系统负载
   */
  private calculateSystemLoad(): number {
    const maxConcurrent = this.config.maxConcurrentTasks;
    const currentRunning = this.runningTasks.size;
    return currentRunning / maxConcurrent;
  }

  /**
   * 获取最近的任务
   */
  private getRecentTasks(): Task[] {
    const now = Date.now();
    const recentThreshold = 10 * 60 * 1000; // 最近10分钟
    
    return this.taskQueue.getAllTasks().filter(
      task => now - task.createdAt < recentThreshold
    );
  }

  /**
   * 计算重试延迟
   */
  private calculateRetryDelay(retryCount: number): number {
    // 指数退避策略
    return Math.min(1000 * Math.pow(2, retryCount), 60000); // 最大1分钟
  }

  /**
   * 等待正在运行的任务完成
   */
  private async waitForRunningTasks(): Promise<void> {
    const timeout = 30000; // 30秒超时
    const startTime = Date.now();
    
    while (this.runningTasks.size > 0 && Date.now() - startTime < timeout) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    if (this.runningTasks.size > 0) {
      console.warn(`${this.runningTasks.size} tasks still running after timeout`);
    }
  }

  /**
   * 生成任务ID
   */
  private generateTaskId(): string {
    return `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
