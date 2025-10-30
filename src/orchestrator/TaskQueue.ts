/**
 * 任务队列管理器
 * 负责任务的存储、排序和检索
 */

import { Task, TaskPriority, TaskStatus, ITaskQueue } from './types';

export class TaskQueue implements ITaskQueue {
  private tasks: Map<string, Task> = new Map();
  private priorityQueues: Map<TaskPriority, Task[]> = new Map();
  private maxSize: number;

  constructor(maxSize: number = 1000) {
    this.maxSize = maxSize;
    
    // 初始化优先级队列
    Object.values(TaskPriority).forEach(priority => {
      if (typeof priority === 'number') {
        this.priorityQueues.set(priority, []);
      }
    });
  }

  /**
   * 添加任务到队列
   */
  enqueue(task: Task): void {
    if (this.tasks.size >= this.maxSize) {
      throw new Error(`Task queue is full (max size: ${this.maxSize})`);
    }

    if (this.tasks.has(task.id)) {
      throw new Error(`Task with id ${task.id} already exists`);
    }

    // 添加到主存储
    this.tasks.set(task.id, task);

    // 添加到优先级队列
    const priorityQueue = this.priorityQueues.get(task.priority);
    if (priorityQueue) {
      this.insertByScheduleTime(priorityQueue, task);
    }

    console.log(`Task ${task.id} enqueued with priority ${task.priority}`);
  }

  /**
   * 获取下一个任务(FIFO)
   */
  dequeue(): Task | null {
    // 按创建时间顺序获取最早的任务
    let earliestTask: Task | null = null;
    let earliestTime = Infinity;

    for (const task of this.tasks.values()) {
      if (task.status === TaskStatus.PENDING && task.createdAt < earliestTime) {
        earliestTask = task;
        earliestTime = task.createdAt;
      }
    }

    if (earliestTask) {
      this.removeFromPriorityQueue(earliestTask);
      return earliestTask;
    }

    return null;
  }

  /**
   * 按优先级获取任务
   */
  dequeueByPriority(): Task | null {
    // 从高优先级到低优先级遍历
    const priorities = [
      TaskPriority.CRITICAL,
      TaskPriority.URGENT,
      TaskPriority.HIGH,
      TaskPriority.NORMAL,
      TaskPriority.LOW
    ];

    for (const priority of priorities) {
      const queue = this.priorityQueues.get(priority);
      if (queue && queue.length > 0) {
        // 获取最早应该执行的任务
        const now = Date.now();
        for (let i = 0; i < queue.length; i++) {
          const task = queue[i];
          if (task.status === TaskStatus.PENDING && task.scheduledAt <= now) {
            queue.splice(i, 1);
            return task;
          }
        }
      }
    }

    return null;
  }

  /**
   * 获取指定任务
   */
  getTask(taskId: string): Task | null {
    return this.tasks.get(taskId) || null;
  }

  /**
   * 移除任务
   */
  removeTask(taskId: string): boolean {
    const task = this.tasks.get(taskId);
    if (!task) {
      return false;
    }

    // 从主存储移除
    this.tasks.delete(taskId);

    // 从优先级队列移除
    this.removeFromPriorityQueue(task);

    console.log(`Task ${taskId} removed from queue`);
    return true;
  }

  /**
   * 获取队列大小
   */
  size(): number {
    return this.tasks.size;
  }

  /**
   * 获取所有任务
   */
  getAllTasks(): Task[] {
    return Array.from(this.tasks.values());
  }

  /**
   * 获取指定状态的任务
   */
  getTasksByStatus(status: TaskStatus): Task[] {
    return Array.from(this.tasks.values()).filter(task => task.status === status);
  }

  /**
   * 获取指定优先级的任务
   */
  getTasksByPriority(priority: TaskPriority): Task[] {
    return this.priorityQueues.get(priority) || [];
  }

  /**
   * 获取可执行的任务
   */
  getExecutableTasks(): Task[] {
    const now = Date.now();
    return Array.from(this.tasks.values()).filter(task => 
      task.status === TaskStatus.PENDING && 
      task.scheduledAt <= now &&
      this.areDependenciesSatisfied(task)
    );
  }

  /**
   * 更新任务状态
   */
  updateTaskStatus(taskId: string, status: TaskStatus): boolean {
    const task = this.tasks.get(taskId);
    if (!task) {
      return false;
    }

    const oldStatus = task.status;
    task.status = status;

    // 更新时间戳
    switch (status) {
      case TaskStatus.RUNNING:
        task.startedAt = Date.now();
        break;
      case TaskStatus.COMPLETED:
      case TaskStatus.FAILED:
      case TaskStatus.CANCELLED:
        task.completedAt = Date.now();
        break;
    }

    console.log(`Task ${taskId} status changed from ${oldStatus} to ${status}`);
    return true;
  }

  /**
   * 重新调度任务
   */
  rescheduleTask(taskId: string, newScheduleTime: number): boolean {
    const task = this.tasks.get(taskId);
    if (!task) {
      return false;
    }

    // 从当前优先级队列移除
    this.removeFromPriorityQueue(task);

    // 更新调度时间
    task.scheduledAt = newScheduleTime;
    task.status = TaskStatus.SCHEDULED;

    // 重新插入优先级队列
    const priorityQueue = this.priorityQueues.get(task.priority);
    if (priorityQueue) {
      this.insertByScheduleTime(priorityQueue, task);
    }

    console.log(`Task ${taskId} rescheduled to ${new Date(newScheduleTime).toISOString()}`);
    return true;
  }

  /**
   * 清空队列
   */
  clear(): void {
    this.tasks.clear();
    this.priorityQueues.forEach(queue => queue.length = 0);
    console.log('Task queue cleared');
  }

  /**
   * 获取队列统计信息
   */
  getStatistics(): {
    total: number;
    byStatus: Record<TaskStatus, number>;
    byPriority: Record<TaskPriority, number>;
    oldestTask: number | null;
    newestTask: number | null;
  } {
    const byStatus: Record<TaskStatus, number> = {
      [TaskStatus.PENDING]: 0,
      [TaskStatus.SCHEDULED]: 0,
      [TaskStatus.RUNNING]: 0,
      [TaskStatus.PAUSED]: 0,
      [TaskStatus.COMPLETED]: 0,
      [TaskStatus.FAILED]: 0,
      [TaskStatus.CANCELLED]: 0
    };

    const byPriority: Record<TaskPriority, number> = {
      [TaskPriority.LOW]: 0,
      [TaskPriority.NORMAL]: 0,
      [TaskPriority.HIGH]: 0,
      [TaskPriority.URGENT]: 0,
      [TaskPriority.CRITICAL]: 0
    };

    let oldestTask: number | null = null;
    let newestTask: number | null = null;

    for (const task of this.tasks.values()) {
      byStatus[task.status]++;
      byPriority[task.priority]++;

      if (oldestTask === null || task.createdAt < oldestTask) {
        oldestTask = task.createdAt;
      }
      if (newestTask === null || task.createdAt > newestTask) {
        newestTask = task.createdAt;
      }
    }

    return {
      total: this.tasks.size,
      byStatus,
      byPriority,
      oldestTask,
      newestTask
    };
  }

  /**
   * 按调度时间插入任务到优先级队列
   */
  private insertByScheduleTime(queue: Task[], task: Task): void {
    let insertIndex = 0;
    while (insertIndex < queue.length && queue[insertIndex].scheduledAt <= task.scheduledAt) {
      insertIndex++;
    }
    queue.splice(insertIndex, 0, task);
  }

  /**
   * 从优先级队列中移除任务
   */
  private removeFromPriorityQueue(task: Task): void {
    const queue = this.priorityQueues.get(task.priority);
    if (queue) {
      const index = queue.findIndex(t => t.id === task.id);
      if (index !== -1) {
        queue.splice(index, 1);
      }
    }
  }

  /**
   * 检查任务依赖是否满足
   */
  private areDependenciesSatisfied(task: Task): boolean {
    if (!task.dependencies || task.dependencies.length === 0) {
      return true;
    }

    return task.dependencies.every(depId => {
      const depTask = this.tasks.get(depId);
      return depTask && depTask.status === TaskStatus.COMPLETED;
    });
  }

  /**
   * 获取等待中的任务数量
   */
  getPendingCount(): number {
    return this.getTasksByStatus(TaskStatus.PENDING).length;
  }

  /**
   * 获取运行中的任务数量
   */
  getRunningCount(): number {
    return this.getTasksByStatus(TaskStatus.RUNNING).length;
  }

  /**
   * 检查队列是否已满
   */
  isFull(): boolean {
    return this.tasks.size >= this.maxSize;
  }

  /**
   * 检查队列是否为空
   */
  isEmpty(): boolean {
    return this.tasks.size === 0;
  }

  /**
   * 获取下一个应该执行的任务
   */
  getNextScheduledTask(): Task | null {
    let nextTask: Task | null = null;
    let earliestTime = Infinity;

    for (const task of this.tasks.values()) {
      if (task.status === TaskStatus.PENDING && 
          task.scheduledAt < earliestTime &&
          this.areDependenciesSatisfied(task)) {
        nextTask = task;
        earliestTime = task.scheduledAt;
      }
    }

    return nextTask;
  }
}
