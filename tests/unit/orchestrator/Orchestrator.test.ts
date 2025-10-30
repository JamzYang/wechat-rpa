/**
 * Orchestrator单元测试
 */

import { Orchestrator } from '../../../src/orchestrator/Orchestrator';
import { TaskQueue } from '../../../src/orchestrator/TaskQueue';
import { Scheduler } from '../../../src/orchestrator/Scheduler';
import { RhythmController } from '../../../src/orchestrator/RhythmController';
import { 
  OrchestratorConfig, 
  TaskPriority, 
  TaskStatus,
  ScheduleStrategy 
} from '../../../src/orchestrator/types';
import { Intent, IntentType, Priority } from '../../../src/intent/types';

// Mock子模块
jest.mock('../../../src/orchestrator/TaskQueue');
jest.mock('../../../src/orchestrator/Scheduler');
jest.mock('../../../src/orchestrator/RhythmController');

const MockTaskQueue = TaskQueue as jest.MockedClass<typeof TaskQueue>;
const MockScheduler = Scheduler as jest.MockedClass<typeof Scheduler>;
const MockRhythmController = RhythmController as jest.MockedClass<typeof RhythmController>;

describe('Orchestrator', () => {
  let orchestrator: Orchestrator;
  let mockTaskQueue: jest.Mocked<TaskQueue>;
  let mockScheduler: jest.Mocked<Scheduler>;
  let mockRhythmController: jest.Mocked<RhythmController>;
  let testConfig: OrchestratorConfig;
  let mockIntent: Intent;

  beforeEach(() => {
    jest.clearAllMocks();

    testConfig = {
      maxConcurrentTasks: 3,
      maxQueueSize: 100,
      defaultTimeout: 30000,
      defaultMaxRetries: 3,
      scheduleInterval: 1000,
      rhythm: {
        workingHours: { start: '09:00', end: '18:00' },
        activeDelayRange: { min: 1000, max: 5000 },
        inactiveDelayRange: { min: 10000, max: 60000 },
        breakConfig: { intervalMinutes: 60, durationMinutes: 5, probability: 0.3 },
        rateLimits: { maxTasksPerMinute: 10, maxTasksPerHour: 100, minIntervalBetweenSameType: 5000 }
      },
      cooldown: {
        global: 1000,
        byTaskType: {},
        byPriority: {
          [TaskPriority.LOW]: 1000,
          [TaskPriority.NORMAL]: 800,
          [TaskPriority.HIGH]: 500,
          [TaskPriority.URGENT]: 200,
          [TaskPriority.CRITICAL]: 100
        },
        onError: 5000
      },
      handover: {
        detectionInterval: 1000,
        handoverTimeout: 30000,
        resumeDelay: 5000,
        requireConfirmation: []
      },
      enableHumanLikeScheduling: true
    };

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

    // 设置mock实例
    mockTaskQueue = new MockTaskQueue() as jest.Mocked<TaskQueue>;
    mockScheduler = new MockScheduler() as jest.Mocked<Scheduler>;
    mockRhythmController = new MockRhythmController({} as any) as jest.Mocked<RhythmController>;

    // 设置默认mock行为
    mockTaskQueue.enqueue.mockImplementation();
    mockTaskQueue.size.mockReturnValue(0);
    mockTaskQueue.getStatistics.mockReturnValue({
      total: 0,
      byStatus: {} as any,
      byPriority: {} as any,
      oldestTask: null,
      newestTask: null
    });

    mockScheduler.schedule.mockReturnValue({ type: 'execute', reason: 'Test execution' });
    mockScheduler.getRules.mockReturnValue([]);

    mockRhythmController.shouldTakeBreak.mockReturnValue(false);
    mockRhythmController.checkRateLimit.mockReturnValue(true);
    mockRhythmController.getStatistics.mockReturnValue({
      isWorkingHours: true,
      isOnBreak: false,
      breakEndTime: null,
      timeSinceLastBreak: 0,
      taskExecutionCounts: {},
      currentResponseDelay: 1000
    });

    orchestrator = new Orchestrator(testConfig);
    
    // 手动设置mock实例
    (orchestrator as any).taskQueue = mockTaskQueue;
    (orchestrator as any).scheduler = mockScheduler;
    (orchestrator as any).rhythmController = mockRhythmController;
  });

  describe('构造函数', () => {
    it('应该使用提供的配置创建Orchestrator', () => {
      expect(orchestrator).toBeInstanceOf(Orchestrator);
      expect(MockTaskQueue).toHaveBeenCalledWith(testConfig.maxQueueSize);
      expect(MockRhythmController).toHaveBeenCalledWith(testConfig.rhythm);
    });
  });

  describe('submitTask', () => {
    it('应该成功提交任务', async () => {
      const taskId = await orchestrator.submitTask(mockIntent);

      expect(taskId).toBeDefined();
      expect(typeof taskId).toBe('string');
      expect(mockTaskQueue.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          id: taskId,
          type: mockIntent.type,
          intent: mockIntent,
          priority: TaskPriority.NORMAL,
          status: TaskStatus.PENDING
        })
      );
    });

    it('应该使用提供的选项', async () => {
      const options = {
        priority: TaskPriority.HIGH,
        scheduleStrategy: ScheduleStrategy.IMMEDIATE,
        maxRetries: 5,
        timeout: 60000,
        tags: ['test', 'urgent']
      };

      const taskId = await orchestrator.submitTask(mockIntent, options);

      expect(mockTaskQueue.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: TaskPriority.HIGH,
          scheduleStrategy: ScheduleStrategy.IMMEDIATE,
          maxRetries: 5,
          timeout: 60000,
          tags: ['test', 'urgent']
        })
      );
    });

    it('应该在队列满时抛出错误', async () => {
      mockTaskQueue.enqueue.mockImplementation(() => {
        throw new Error('Task queue is full');
      });

      await expect(orchestrator.submitTask(mockIntent)).rejects.toThrow('Task queue is full');
    });

    it('应该发出taskSubmitted事件', async () => {
      const eventSpy = jest.fn();
      orchestrator.on('taskSubmitted', eventSpy);

      await orchestrator.submitTask(mockIntent);

      expect(eventSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          intent: mockIntent
        })
      );
    });
  });

  describe('cancelTask', () => {
    it('应该取消存在的任务', async () => {
      const mockTask = {
        id: 'task-1',
        status: TaskStatus.PENDING
      };

      mockTaskQueue.getTask.mockReturnValue(mockTask as any);
      mockTaskQueue.updateTaskStatus.mockReturnValue(true);

      const result = await orchestrator.cancelTask('task-1');

      expect(result).toBe(true);
      expect(mockTaskQueue.updateTaskStatus).toHaveBeenCalledWith('task-1', TaskStatus.CANCELLED);
    });

    it('应该在任务不存在时返回false', async () => {
      mockTaskQueue.getTask.mockReturnValue(null);

      const result = await orchestrator.cancelTask('nonexistent');

      expect(result).toBe(false);
    });

    it('应该停止正在运行的任务', async () => {
      const mockTask = {
        id: 'task-1',
        status: TaskStatus.RUNNING
      };

      mockTaskQueue.getTask.mockReturnValue(mockTask as any);
      mockTaskQueue.updateTaskStatus.mockReturnValue(true);

      const result = await orchestrator.cancelTask('task-1');

      expect(result).toBe(true);
    });

    it('应该发出taskCancelled事件', async () => {
      const mockTask = { id: 'task-1', status: TaskStatus.PENDING };
      mockTaskQueue.getTask.mockReturnValue(mockTask as any);
      mockTaskQueue.updateTaskStatus.mockReturnValue(true);

      const eventSpy = jest.fn();
      orchestrator.on('taskCancelled', eventSpy);

      await orchestrator.cancelTask('task-1');

      expect(eventSpy).toHaveBeenCalledWith(mockTask);
    });
  });

  describe('pauseTask', () => {
    it('应该暂停正在运行的任务', async () => {
      const mockTask = {
        id: 'task-1',
        status: TaskStatus.RUNNING
      };

      mockTaskQueue.getTask.mockReturnValue(mockTask as any);
      mockTaskQueue.updateTaskStatus.mockReturnValue(true);

      const result = await orchestrator.pauseTask('task-1');

      expect(result).toBe(true);
      expect(mockTaskQueue.updateTaskStatus).toHaveBeenCalledWith('task-1', TaskStatus.PAUSED);
    });

    it('应该在任务不是运行状态时返回false', async () => {
      const mockTask = {
        id: 'task-1',
        status: TaskStatus.PENDING
      };

      mockTaskQueue.getTask.mockReturnValue(mockTask as any);

      const result = await orchestrator.pauseTask('task-1');

      expect(result).toBe(false);
    });
  });

  describe('resumeTask', () => {
    it('应该恢复暂停的任务', async () => {
      const mockTask = {
        id: 'task-1',
        status: TaskStatus.PAUSED
      };

      mockTaskQueue.getTask.mockReturnValue(mockTask as any);
      mockTaskQueue.updateTaskStatus.mockReturnValue(true);

      const result = await orchestrator.resumeTask('task-1');

      expect(result).toBe(true);
      expect(mockTaskQueue.updateTaskStatus).toHaveBeenCalledWith('task-1', TaskStatus.PENDING);
    });

    it('应该在任务不是暂停状态时返回false', async () => {
      const mockTask = {
        id: 'task-1',
        status: TaskStatus.RUNNING
      };

      mockTaskQueue.getTask.mockReturnValue(mockTask as any);

      const result = await orchestrator.resumeTask('task-1');

      expect(result).toBe(false);
    });
  });

  describe('getTaskStatus', () => {
    it('应该返回任务状态', () => {
      const mockTask = {
        id: 'task-1',
        status: TaskStatus.RUNNING
      };

      mockTaskQueue.getTask.mockReturnValue(mockTask as any);

      const status = orchestrator.getTaskStatus('task-1');

      expect(status).toBe(TaskStatus.RUNNING);
    });

    it('应该在任务不存在时返回null', () => {
      mockTaskQueue.getTask.mockReturnValue(null);

      const status = orchestrator.getTaskStatus('nonexistent');

      expect(status).toBeNull();
    });
  });

  describe('getTaskResult', () => {
    it('应该返回任务结果', () => {
      const mockResult = {
        taskId: 'task-1',
        status: TaskStatus.COMPLETED,
        duration: 1000,
        executedAt: Date.now()
      };

      // 模拟内部结果存储
      (orchestrator as any).taskResults.set('task-1', mockResult);

      const result = orchestrator.getTaskResult('task-1');

      expect(result).toBe(mockResult);
    });

    it('应该在结果不存在时返回null', () => {
      const result = orchestrator.getTaskResult('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('start和stop', () => {
    it('应该启动调度器', async () => {
      const eventSpy = jest.fn();
      orchestrator.on('started', eventSpy);

      await orchestrator.start();

      expect(eventSpy).toHaveBeenCalled();
      expect((orchestrator as any).isRunning).toBe(true);
    });

    it('应该在已运行时不重复启动', async () => {
      await orchestrator.start();
      
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      await orchestrator.start();

      expect(consoleSpy).toHaveBeenCalledWith('Orchestrator is already running');
      consoleSpy.mockRestore();
    });

    it('应该停止调度器', async () => {
      await orchestrator.start();

      const eventSpy = jest.fn();
      orchestrator.on('stopped', eventSpy);

      await orchestrator.stop();

      expect(eventSpy).toHaveBeenCalled();
      expect((orchestrator as any).isRunning).toBe(false);
    });

    it('应该在未运行时不执行停止', async () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      await orchestrator.stop();

      expect(consoleSpy).toHaveBeenCalledWith('Orchestrator is not running');
      consoleSpy.mockRestore();
    });
  });

  describe('pauseAll和resumeAll', () => {
    it('应该暂停所有任务', async () => {
      const eventSpy = jest.fn();
      orchestrator.on('pausedAll', eventSpy);

      await orchestrator.pauseAll();

      expect(eventSpy).toHaveBeenCalled();
      expect((orchestrator as any).isPaused).toBe(true);
    });

    it('应该恢复所有任务', async () => {
      await orchestrator.pauseAll();

      const eventSpy = jest.fn();
      orchestrator.on('resumedAll', eventSpy);

      await orchestrator.resumeAll();

      expect(eventSpy).toHaveBeenCalled();
      expect((orchestrator as any).isPaused).toBe(false);
    });
  });

  describe('getStatistics', () => {
    it('应该返回统计信息', () => {
      const stats = orchestrator.getStatistics();

      expect(stats).toHaveProperty('totalTasks');
      expect(stats).toHaveProperty('completedTasks');
      expect(stats).toHaveProperty('failedTasks');
      expect(stats).toHaveProperty('queueSize');
      expect(stats).toHaveProperty('runningTasks');
      expect(stats).toHaveProperty('averageExecutionTime');
      expect(stats).toHaveProperty('successRate');
      expect(stats).toHaveProperty('systemLoad');

      expect(typeof stats.totalTasks).toBe('number');
      expect(typeof stats.successRate).toBe('number');
    });

    it('应该计算正确的成功率', () => {
      // 模拟一些统计数据
      (orchestrator as any).statistics = {
        totalTasks: 10,
        completedTasks: 8,
        failedTasks: 2,
        totalExecutionTime: 10000
      };

      const stats = orchestrator.getStatistics();

      expect(stats.successRate).toBe(0.8); // 8/10
      expect(stats.averageExecutionTime).toBe(1250); // 10000/8
    });

    it('应该处理零除法情况', () => {
      // 模拟没有任务的情况
      (orchestrator as any).statistics = {
        totalTasks: 0,
        completedTasks: 0,
        failedTasks: 0,
        totalExecutionTime: 0
      };

      const stats = orchestrator.getStatistics();

      expect(stats.successRate).toBe(0);
      expect(stats.averageExecutionTime).toBe(0);
    });
  });

  describe('调度循环', () => {
    beforeEach(async () => {
      await orchestrator.start();
    });

    afterEach(async () => {
      try {
        await orchestrator.stop();
      } catch (error) {
        // 忽略停止时的错误
      }
    }, 15000);

    it('应该在休息时跳过调度', () => {
      mockRhythmController.shouldTakeBreak.mockReturnValue(true);

      // 触发调度循环
      (orchestrator as any).scheduleLoop();

      // 不应该尝试获取任务
      expect(mockTaskQueue.dequeueByPriority).not.toHaveBeenCalled();
    });

    it('应该在达到并发限制时跳过调度', async () => {
      // 模拟达到最大并发数
      (orchestrator as any).runningTasks.set('task1', {});
      (orchestrator as any).runningTasks.set('task2', {});
      (orchestrator as any).runningTasks.set('task3', {});

      // 触发调度循环
      (orchestrator as any).scheduleLoop();

      // 不应该尝试获取任务
      expect(mockTaskQueue.dequeueByPriority).not.toHaveBeenCalled();
      
      // 清理运行中的任务，避免 afterEach 超时
      (orchestrator as any).runningTasks.clear();
    });

    it('应该在暂停时跳过调度', async () => {
      await orchestrator.pauseAll();

      // 触发调度循环
      (orchestrator as any).scheduleLoop();

      // 不应该尝试获取任务
      expect(mockTaskQueue.dequeueByPriority).not.toHaveBeenCalled();
    });
  });

  describe('任务执行', () => {
    it('应该模拟任务执行', async () => {
      const mockTask = {
        id: 'task-1',
        type: 'test_task',
        intent: mockIntent,
        status: TaskStatus.PENDING
      };

      // 模拟任务执行
      const result = await (orchestrator as any).simulateTaskExecution(mockTask);

      expect(result).toHaveProperty('taskId', 'task-1');
      expect(result).toHaveProperty('success', true);
      expect(result).toHaveProperty('executedAt');
    });

    it('应该处理任务执行错误', async () => {
      const mockTask = {
        id: 'task-1',
        type: 'test_task',
        intent: mockIntent,
        status: TaskStatus.PENDING,
        retryCount: 0,
        maxRetries: 3
      };

      // 模拟执行错误
      const error = new Error('Execution failed');
      jest.spyOn(orchestrator as any, 'simulateTaskExecution').mockRejectedValue(error);

      await (orchestrator as any).handleTaskError(mockTask, error);

      expect(mockTask.retryCount).toBe(1);
    });

    it('应该在重试次数用完后标记任务失败', async () => {
      const mockTask = {
        id: 'task-1',
        type: 'test_task',
        intent: mockIntent,
        status: TaskStatus.PENDING,
        retryCount: 3,
        maxRetries: 3
      };

      const error = new Error('Execution failed');
      mockTaskQueue.updateTaskStatus.mockReturnValue(true);

      await (orchestrator as any).handleTaskError(mockTask, error);

      expect(mockTaskQueue.updateTaskStatus).toHaveBeenCalledWith('task-1', TaskStatus.FAILED);
    });
  });

  describe('重试延迟计算', () => {
    it('应该使用指数退避策略', () => {
      const delay1 = (orchestrator as any).calculateRetryDelay(1);
      const delay2 = (orchestrator as any).calculateRetryDelay(2);
      const delay3 = (orchestrator as any).calculateRetryDelay(3);

      expect(delay2).toBeGreaterThan(delay1);
      expect(delay3).toBeGreaterThan(delay2);
      expect(delay3).toBeLessThanOrEqual(60000); // 最大1分钟
    });
  });

  describe('系统负载计算', () => {
    it('应该正确计算系统负载', () => {
      // 模拟2个运行中的任务，最大并发3个
      (orchestrator as any).runningTasks.set('task1', {});
      (orchestrator as any).runningTasks.set('task2', {});

      const load = (orchestrator as any).calculateSystemLoad();

      expect(load).toBeCloseTo(2/3, 2);
    });

    it('应该在没有运行任务时返回0', () => {
      const load = (orchestrator as any).calculateSystemLoad();

      expect(load).toBe(0);
    });
  });

  describe('事件处理', () => {
    it('应该在调度错误时发出事件', async () => {
      await orchestrator.start();

      const errorSpy = jest.fn();
      orchestrator.on('scheduleError', errorSpy);

      // 模拟调度错误
      mockTaskQueue.dequeueByPriority.mockImplementation(() => {
        throw new Error('Queue error');
      });

      // 触发调度循环
      await (orchestrator as any).scheduleLoop();

      expect(errorSpy).toHaveBeenCalledWith(expect.any(Error));

      await orchestrator.stop();
    });
  });
});
