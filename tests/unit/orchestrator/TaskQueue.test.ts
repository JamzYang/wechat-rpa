/**
 * TaskQueue单元测试
 */

import { TaskQueue } from '../../../src/orchestrator/TaskQueue';
import { Task, TaskStatus, TaskPriority, ScheduleStrategy } from '../../../src/orchestrator/types';
import { Intent, IntentType, Priority } from '../../../src/intent/types';

describe('TaskQueue', () => {
  let taskQueue: TaskQueue;
  let mockIntent: Intent;
  let baseTask: Task;

  beforeEach(() => {
    taskQueue = new TaskQueue(100); // 最大100个任务

    mockIntent = {
      id: 'intent-1',
      type: IntentType.SEND_MESSAGE,
      payload: { 
        contact: { name: 'test-contact' },
        message: { type: 'text', text: 'test message' }
      },
      priority: Priority.NORMAL,
      constraints: {},
      metadata: { 
        timestamp: Date.now(), 
        source: 'cloud',
        traceId: 'test-trace-id'
      }
    };

    baseTask = {
      id: 'task-1',
      type: 'send_message',
      intent: mockIntent,
      priority: TaskPriority.NORMAL,
      status: TaskStatus.PENDING,
      scheduleStrategy: ScheduleStrategy.HUMAN_LIKE,
      createdAt: Date.now(),
      scheduledAt: Date.now(),
      maxRetries: 3,
      retryCount: 0,
      timeout: 30000,
      dependencies: [],
      tags: [],
      context: {
        timestamp: Date.now(),
        appState: 'UNKNOWN',
        recentActions: [],
        urgency: 3,
        fatigueLevel: 0
      }
    };
  });

  describe('构造函数', () => {
    it('应该创建指定大小的队列', () => {
      const queue = new TaskQueue(50);
      expect(queue.size()).toBe(0);
      expect(queue.isEmpty()).toBe(true);
    });

    it('应该使用默认大小', () => {
      const queue = new TaskQueue();
      expect(queue.size()).toBe(0);
    });
  });

  describe('enqueue', () => {
    it('应该添加任务到队列', () => {
      taskQueue.enqueue(baseTask);

      expect(taskQueue.size()).toBe(1);
      expect(taskQueue.getTask('task-1')).toBe(baseTask);
    });

    it('应该在队列满时抛出错误', () => {
      const smallQueue = new TaskQueue(1);
      smallQueue.enqueue(baseTask);

      const task2 = { ...baseTask, id: 'task-2' };
      expect(() => smallQueue.enqueue(task2)).toThrow('Task queue is full');
    });

    it('应该在任务ID重复时抛出错误', () => {
      taskQueue.enqueue(baseTask);
      const duplicateTask = { ...baseTask };

      expect(() => taskQueue.enqueue(duplicateTask)).toThrow('Task with id task-1 already exists');
    });

    it('应该按优先级组织任务', () => {
      const highPriorityTask = { ...baseTask, id: 'high', priority: TaskPriority.HIGH };
      const lowPriorityTask = { ...baseTask, id: 'low', priority: TaskPriority.LOW };

      taskQueue.enqueue(lowPriorityTask);
      taskQueue.enqueue(highPriorityTask);

      const highTasks = taskQueue.getTasksByPriority(TaskPriority.HIGH);
      const lowTasks = taskQueue.getTasksByPriority(TaskPriority.LOW);

      expect(highTasks).toHaveLength(1);
      expect(lowTasks).toHaveLength(1);
      expect(highTasks[0].id).toBe('high');
    });
  });

  describe('dequeue', () => {
    it('应该返回最早的任务', () => {
      const task1 = { ...baseTask, id: 'task-1', createdAt: 1000 };
      const task2 = { ...baseTask, id: 'task-2', createdAt: 2000 };

      taskQueue.enqueue(task2);
      taskQueue.enqueue(task1);

      const dequeuedTask = taskQueue.dequeue();
      expect(dequeuedTask?.id).toBe('task-1');
    });

    it('应该在队列为空时返回null', () => {
      const dequeuedTask = taskQueue.dequeue();
      expect(dequeuedTask).toBeNull();
    });

    it('应该只返回PENDING状态的任务', () => {
      const runningTask = { ...baseTask, id: 'running', status: TaskStatus.RUNNING };
      const pendingTask = { ...baseTask, id: 'pending', status: TaskStatus.PENDING };

      taskQueue.enqueue(runningTask);
      taskQueue.enqueue(pendingTask);

      const dequeuedTask = taskQueue.dequeue();
      expect(dequeuedTask?.id).toBe('pending');
    });
  });

  describe('dequeueByPriority', () => {
    it('应该按优先级返回任务', () => {
      const now = Date.now();
      const lowTask = { ...baseTask, id: 'low', priority: TaskPriority.LOW, scheduledAt: now };
      const highTask = { ...baseTask, id: 'high', priority: TaskPriority.HIGH, scheduledAt: now };
      const criticalTask = { ...baseTask, id: 'critical', priority: TaskPriority.CRITICAL, scheduledAt: now };

      taskQueue.enqueue(lowTask);
      taskQueue.enqueue(highTask);
      taskQueue.enqueue(criticalTask);

      const firstTask = taskQueue.dequeueByPriority();
      expect(firstTask?.id).toBe('critical');

      const secondTask = taskQueue.dequeueByPriority();
      expect(secondTask?.id).toBe('high');
    });

    it('应该检查调度时间', () => {
      const now = Date.now();
      const futureTask = { ...baseTask, id: 'future', priority: TaskPriority.HIGH, scheduledAt: now + 10000 };
      const readyTask = { ...baseTask, id: 'ready', priority: TaskPriority.NORMAL, scheduledAt: now - 1000 };

      taskQueue.enqueue(futureTask);
      taskQueue.enqueue(readyTask);

      const dequeuedTask = taskQueue.dequeueByPriority();
      expect(dequeuedTask?.id).toBe('ready');
    });

    it('应该在没有可执行任务时返回null', () => {
      const futureTask = { ...baseTask, id: 'future', scheduledAt: Date.now() + 10000 };
      taskQueue.enqueue(futureTask);

      const dequeuedTask = taskQueue.dequeueByPriority();
      expect(dequeuedTask).toBeNull();
    });
  });

  describe('removeTask', () => {
    it('应该移除指定任务', () => {
      taskQueue.enqueue(baseTask);
      expect(taskQueue.size()).toBe(1);

      const removed = taskQueue.removeTask('task-1');
      expect(removed).toBe(true);
      expect(taskQueue.size()).toBe(0);
      expect(taskQueue.getTask('task-1')).toBeNull();
    });

    it('应该在任务不存在时返回false', () => {
      const removed = taskQueue.removeTask('nonexistent');
      expect(removed).toBe(false);
    });
  });

  describe('updateTaskStatus', () => {
    it('应该更新任务状态', () => {
      taskQueue.enqueue(baseTask);

      const updated = taskQueue.updateTaskStatus('task-1', TaskStatus.RUNNING);
      expect(updated).toBe(true);

      const task = taskQueue.getTask('task-1');
      expect(task?.status).toBe(TaskStatus.RUNNING);
      expect(task?.startedAt).toBeDefined();
    });

    it('应该在任务完成时设置完成时间', () => {
      taskQueue.enqueue(baseTask);

      taskQueue.updateTaskStatus('task-1', TaskStatus.COMPLETED);

      const task = taskQueue.getTask('task-1');
      expect(task?.completedAt).toBeDefined();
    });

    it('应该在任务不存在时返回false', () => {
      const updated = taskQueue.updateTaskStatus('nonexistent', TaskStatus.RUNNING);
      expect(updated).toBe(false);
    });
  });

  describe('rescheduleTask', () => {
    it('应该重新调度任务', () => {
      taskQueue.enqueue(baseTask);
      const newTime = Date.now() + 5000;

      const rescheduled = taskQueue.rescheduleTask('task-1', newTime);
      expect(rescheduled).toBe(true);

      const task = taskQueue.getTask('task-1');
      expect(task?.scheduledAt).toBe(newTime);
      expect(task?.status).toBe(TaskStatus.SCHEDULED);
    });

    it('应该在任务不存在时返回false', () => {
      const rescheduled = taskQueue.rescheduleTask('nonexistent', Date.now());
      expect(rescheduled).toBe(false);
    });
  });

  describe('getTasksByStatus', () => {
    it('应该返回指定状态的任务', () => {
      const pendingTask = { ...baseTask, id: 'pending', status: TaskStatus.PENDING };
      const runningTask = { ...baseTask, id: 'running', status: TaskStatus.RUNNING };

      taskQueue.enqueue(pendingTask);
      taskQueue.enqueue(runningTask);

      const pendingTasks = taskQueue.getTasksByStatus(TaskStatus.PENDING);
      const runningTasks = taskQueue.getTasksByStatus(TaskStatus.RUNNING);

      expect(pendingTasks).toHaveLength(1);
      expect(runningTasks).toHaveLength(1);
      expect(pendingTasks[0].id).toBe('pending');
      expect(runningTasks[0].id).toBe('running');
    });
  });

  describe('getExecutableTasks', () => {
    it('应该返回可执行的任务', () => {
      const now = Date.now();
      const readyTask = { ...baseTask, id: 'ready', scheduledAt: now - 1000 };
      const futureTask = { ...baseTask, id: 'future', scheduledAt: now + 1000 };
      const runningTask = { ...baseTask, id: 'running', status: TaskStatus.RUNNING, scheduledAt: now - 1000 };

      taskQueue.enqueue(readyTask);
      taskQueue.enqueue(futureTask);
      taskQueue.enqueue(runningTask);

      const executableTasks = taskQueue.getExecutableTasks();

      expect(executableTasks).toHaveLength(1);
      expect(executableTasks[0].id).toBe('ready');
    });

    it('应该检查任务依赖', () => {
      const dependentTask = { ...baseTask, id: 'dependent', dependencies: ['dependency'] };
      const dependencyTask = { ...baseTask, id: 'dependency', status: TaskStatus.PENDING };

      taskQueue.enqueue(dependentTask);
      taskQueue.enqueue(dependencyTask);

      let executableTasks = taskQueue.getExecutableTasks();
      expect(executableTasks).toHaveLength(1);
      expect(executableTasks[0].id).toBe('dependency');

      // 完成依赖任务
      taskQueue.updateTaskStatus('dependency', TaskStatus.COMPLETED);

      executableTasks = taskQueue.getExecutableTasks();
      expect(executableTasks).toHaveLength(1);
      expect(executableTasks[0].id).toBe('dependent');
    });
  });

  describe('getStatistics', () => {
    it('应该返回队列统计信息', () => {
      const pendingTask = { ...baseTask, id: 'pending', status: TaskStatus.PENDING };
      const runningTask = { ...baseTask, id: 'running', status: TaskStatus.RUNNING };
      const highPriorityTask = { ...baseTask, id: 'high', priority: TaskPriority.HIGH };

      taskQueue.enqueue(pendingTask);
      taskQueue.enqueue(runningTask);
      taskQueue.enqueue(highPriorityTask);

      const stats = taskQueue.getStatistics();

      expect(stats.total).toBe(3);
      expect(stats.byStatus[TaskStatus.PENDING]).toBe(2);
      expect(stats.byStatus[TaskStatus.RUNNING]).toBe(1);
      expect(stats.byPriority[TaskPriority.NORMAL]).toBe(2);
      expect(stats.byPriority[TaskPriority.HIGH]).toBe(1);
      expect(stats.oldestTask).toBeDefined();
      expect(stats.newestTask).toBeDefined();
    });
  });

  describe('getNextScheduledTask', () => {
    it('应该返回下一个应该执行的任务', () => {
      const now = Date.now();
      const task1 = { ...baseTask, id: 'task1', scheduledAt: now + 1000 };
      const task2 = { ...baseTask, id: 'task2', scheduledAt: now + 500 };
      const task3 = { ...baseTask, id: 'task3', scheduledAt: now + 2000 };

      taskQueue.enqueue(task1);
      taskQueue.enqueue(task2);
      taskQueue.enqueue(task3);

      const nextTask = taskQueue.getNextScheduledTask();
      expect(nextTask?.id).toBe('task2');
    });

    it('应该在没有待执行任务时返回null', () => {
      const runningTask = { ...baseTask, id: 'running', status: TaskStatus.RUNNING };
      taskQueue.enqueue(runningTask);

      const nextTask = taskQueue.getNextScheduledTask();
      expect(nextTask).toBeNull();
    });
  });

  describe('clear', () => {
    it('应该清空队列', () => {
      taskQueue.enqueue(baseTask);
      expect(taskQueue.size()).toBe(1);

      taskQueue.clear();
      expect(taskQueue.size()).toBe(0);
      expect(taskQueue.isEmpty()).toBe(true);
    });
  });

  describe('状态检查方法', () => {
    it('应该正确报告队列状态', () => {
      expect(taskQueue.isEmpty()).toBe(true);
      expect(taskQueue.isFull()).toBe(false);

      taskQueue.enqueue(baseTask);
      expect(taskQueue.isEmpty()).toBe(false);

      // 填满队列
      const smallQueue = new TaskQueue(1);
      smallQueue.enqueue(baseTask);
      expect(smallQueue.isFull()).toBe(true);
    });

    it('应该正确计算不同状态的任务数量', () => {
      const pendingTask = { ...baseTask, id: 'pending', status: TaskStatus.PENDING };
      const runningTask = { ...baseTask, id: 'running', status: TaskStatus.RUNNING };

      taskQueue.enqueue(pendingTask);
      taskQueue.enqueue(runningTask);

      expect(taskQueue.getPendingCount()).toBe(1);
      expect(taskQueue.getRunningCount()).toBe(1);
    });
  });
});
