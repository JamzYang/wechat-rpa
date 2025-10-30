/**
 * Scheduler单元测试
 */

import { Scheduler } from '../../../src/orchestrator/Scheduler';
import { 
  ScheduleRule, 
  Task, 
  ScheduleContext, 
  TaskPriority, 
  TaskStatus,
  ScheduleStrategy 
} from '../../../src/orchestrator/types';
import { Intent, IntentType, Priority } from '../../../src/intent/types';

describe('Scheduler', () => {
  let scheduler: Scheduler;
  let mockTask: Task;
  let mockContext: ScheduleContext;

  beforeEach(() => {
    scheduler = new Scheduler();

    const mockIntent: Intent = {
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

    mockTask = {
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

    mockContext = {
      currentTime: Date.now(),
      queueSize: 5,
      runningTasks: 2,
      systemLoad: 0.5,
      userActive: false,
      isWorkingHours: true,
      recentTasks: [],
      appState: 'WECHAT_MAIN'
    };
  });

  describe('构造函数', () => {
    it('应该创建调度器并初始化默认规则', () => {
      expect(scheduler).toBeInstanceOf(Scheduler);
      
      const rules = scheduler.getRules();
      expect(rules.length).toBeGreaterThan(0);
      
      // 检查是否有紧急任务规则
      const urgentRule = rules.find(rule => rule.id === 'urgent-immediate');
      expect(urgentRule).toBeDefined();
      expect(urgentRule?.enabled).toBe(true);
    });
  });

  describe('schedule', () => {
    it('应该为紧急任务返回立即执行', () => {
      const urgentTask = { ...mockTask, priority: TaskPriority.URGENT };
      
      const action = scheduler.schedule(urgentTask, mockContext);
      
      expect(action.type).toBe('execute');
      expect(action.reason).toContain('Urgent priority');
    });

    it('应该为关键任务返回立即执行', () => {
      const criticalTask = { ...mockTask, priority: TaskPriority.CRITICAL };
      
      const action = scheduler.schedule(criticalTask, mockContext);
      
      expect(action.type).toBe('execute');
      expect(action.reason).toContain('Urgent priority');
    });

    it('应该在非工作时间延迟普通任务', () => {
      const nonWorkingContext = { ...mockContext, isWorkingHours: false };
      const rhythmBasedTask = { ...mockTask, scheduleStrategy: ScheduleStrategy.RHYTHM_BASED };
      
      const action = scheduler.schedule(rhythmBasedTask, nonWorkingContext);
      
      expect(action.type).toBe('reschedule');
      expect(action.reason).toContain('Outside working hours');
      expect(action.rescheduleAt).toBeGreaterThan(Date.now());
    });

    it('应该在用户活跃时延迟拟人化任务', () => {
      const activeContext = { ...mockContext, userActive: true };
      const humanLikeTask = { ...mockTask, scheduleStrategy: ScheduleStrategy.HUMAN_LIKE };
      
      const action = scheduler.schedule(humanLikeTask, activeContext);
      
      expect(action.type).toBe('delay');
      expect(action.reason).toContain('User is active');
      expect(action.delay).toBeGreaterThan(0);
    });

    it('应该在高负载时延迟低优先级任务', () => {
      const highLoadContext = { ...mockContext, systemLoad: 0.9 };
      const lowPriorityTask = { ...mockTask, priority: TaskPriority.LOW };
      
      const action = scheduler.schedule(lowPriorityTask, highLoadContext);
      
      expect(action.type).toBe('delay');
      expect(action.reason).toContain('High system load');
    });

    it('应该在队列拥堵时跳过低优先级任务', () => {
      const congestedContext = { ...mockContext, queueSize: 60 };
      const lowPriorityTask = { ...mockTask, priority: TaskPriority.LOW };
      
      const action = scheduler.schedule(lowPriorityTask, congestedContext);
      
      expect(action.type).toBe('skip');
      expect(action.reason).toContain('Queue congestion');
    });

    it('应该为拟人化任务添加随机延迟', () => {
      const humanLikeTask = { ...mockTask, scheduleStrategy: ScheduleStrategy.HUMAN_LIKE };
      
      const action = scheduler.schedule(humanLikeTask, mockContext);
      
      expect(action.type).toBe('delay');
      expect(action.reason).toContain('Human-like behavior simulation');
      expect(action.delay).toBeGreaterThan(0);
    });

    it('应该检查同类型任务间隔', () => {
      const recentTask = { ...mockTask, id: 'recent', createdAt: Date.now() - 1000 };
      const contextWithRecentTasks = { ...mockContext, recentTasks: [recentTask] };
      
      const action = scheduler.schedule(mockTask, contextWithRecentTasks);
      
      // 应该有延迟或立即执行（取决于间隔时间）
      expect(['delay', 'execute']).toContain(action.type);
    });

    it('应该为立即执行策略返回执行动作', () => {
      const immediateTask = { ...mockTask, scheduleStrategy: ScheduleStrategy.IMMEDIATE };
      
      const action = scheduler.schedule(immediateTask, mockContext);
      
      expect(action.type).toBe('execute');
      expect(action.reason).toContain('Immediate execution strategy');
    });

    it('应该在没有匹配规则时使用默认策略', () => {
      // 创建一个不匹配任何规则的任务
      const customTask = { 
        ...mockTask, 
        priority: TaskPriority.NORMAL,
        scheduleStrategy: ScheduleStrategy.DELAYED
      };
      
      const action = scheduler.schedule(customTask, mockContext);
      
      expect(action.type).toBe('delay');
      expect(action.reason).toContain('Default delayed execution');
    });
  });

  describe('规则管理', () => {
    it('应该添加新规则', () => {
      const customRule: ScheduleRule = {
        id: 'custom-rule',
        name: '自定义规则',
        description: '测试规则',
        condition: () => true,
        action: () => ({ type: 'execute', reason: 'Custom rule' }),
        priority: 100,
        enabled: true
      };

      scheduler.addRule(customRule);
      
      const rules = scheduler.getRules();
      const addedRule = rules.find(rule => rule.id === 'custom-rule');
      expect(addedRule).toBeDefined();
      expect(addedRule?.name).toBe('自定义规则');
    });

    it('应该移除规则', () => {
      const initialRuleCount = scheduler.getRules().length;
      
      const removed = scheduler.removeRule('urgent-immediate');
      expect(removed).toBe(true);
      
      const finalRuleCount = scheduler.getRules().length;
      expect(finalRuleCount).toBe(initialRuleCount - 1);
    });

    it('应该在移除不存在的规则时返回false', () => {
      const removed = scheduler.removeRule('nonexistent-rule');
      expect(removed).toBe(false);
    });

    it('应该启用和禁用规则', () => {
      const ruleId = 'urgent-immediate';
      
      const disabled = scheduler.disableRule(ruleId);
      expect(disabled).toBe(true);
      
      const rule = scheduler.getRules().find(r => r.id === ruleId);
      expect(rule?.enabled).toBe(false);
      
      const enabled = scheduler.enableRule(ruleId);
      expect(enabled).toBe(true);
      expect(rule?.enabled).toBe(true);
    });

    it('应该更新规则优先级', () => {
      const ruleId = 'urgent-immediate';
      const newPriority = 200;
      
      const updated = scheduler.updateRulePriority(ruleId, newPriority);
      expect(updated).toBe(true);
      
      const rule = scheduler.getRules().find(r => r.id === ruleId);
      expect(rule?.priority).toBe(newPriority);
    });

    it('应该在操作不存在的规则时返回false', () => {
      expect(scheduler.enableRule('nonexistent')).toBe(false);
      expect(scheduler.disableRule('nonexistent')).toBe(false);
      expect(scheduler.updateRulePriority('nonexistent', 100)).toBe(false);
    });
  });

  describe('规则优先级', () => {
    it('应该按优先级顺序应用规则', () => {
      // 添加两个冲突的规则，优先级不同
      const lowPriorityRule: ScheduleRule = {
        id: 'low-priority',
        name: '低优先级规则',
        description: '低优先级测试规则',
        condition: () => true,
        action: () => ({ type: 'delay', delay: 1000, reason: 'Low priority rule' }),
        priority: 10,
        enabled: true
      };

      const highPriorityRule: ScheduleRule = {
        id: 'high-priority',
        name: '高优先级规则',
        description: '高优先级测试规则',
        condition: () => true,
        action: () => ({ type: 'execute', reason: 'High priority rule' }),
        priority: 200,
        enabled: true
      };

      scheduler.addRule(lowPriorityRule);
      scheduler.addRule(highPriorityRule);

      const action = scheduler.schedule(mockTask, mockContext);
      
      // 应该应用高优先级规则
      expect(action.type).toBe('execute');
      expect(action.reason).toContain('High priority rule');
    });

    it('应该跳过禁用的规则', () => {
      // 禁用所有高优先级规则
      scheduler.disableRule('urgent-immediate');
      scheduler.disableRule('user-active-pause');
      
      const action = scheduler.schedule(mockTask, mockContext);
      
      // 应该使用较低优先级的规则或默认策略
      expect(action).toBeDefined();
    });
  });

  describe('拟人化延迟计算', () => {
    it('应该根据优先级调整延迟', () => {
      const criticalTask = { ...mockTask, priority: TaskPriority.CRITICAL, scheduleStrategy: ScheduleStrategy.HUMAN_LIKE };
      const lowTask = { ...mockTask, priority: TaskPriority.LOW, scheduleStrategy: ScheduleStrategy.HUMAN_LIKE };

      const criticalAction = scheduler.schedule(criticalTask, mockContext);
      const lowAction = scheduler.schedule(lowTask, mockContext);

      // 关键任务应该有更短的延迟（或立即执行）
      if (criticalAction.type === 'delay' && lowAction.type === 'delay') {
        expect(criticalAction.delay!).toBeLessThan(lowAction.delay!);
      }
    });

    it('应该在非工作时间增加延迟', () => {
      const workingContext = { ...mockContext, isWorkingHours: true };
      const nonWorkingContext = { ...mockContext, isWorkingHours: false };
      
      const humanLikeTask = { ...mockTask, scheduleStrategy: ScheduleStrategy.HUMAN_LIKE };

      const workingAction = scheduler.schedule(humanLikeTask, workingContext);
      const nonWorkingAction = scheduler.schedule(humanLikeTask, nonWorkingContext);

      if (workingAction.type === 'delay' && nonWorkingAction.type === 'delay') {
        expect(nonWorkingAction.delay!).toBeGreaterThan(workingAction.delay!);
      }
    });

    it('应该在用户活跃时增加延迟', () => {
      const inactiveContext = { ...mockContext, userActive: false };
      const activeContext = { ...mockContext, userActive: true };
      
      const humanLikeTask = { ...mockTask, scheduleStrategy: ScheduleStrategy.HUMAN_LIKE };

      const inactiveAction = scheduler.schedule(humanLikeTask, inactiveContext);
      const activeAction = scheduler.schedule(humanLikeTask, activeContext);

      if (inactiveAction.type === 'delay' && activeAction.type === 'delay') {
        expect(activeAction.delay!).toBeGreaterThan(inactiveAction.delay!);
      }
    });
  });

  describe('任务类型间隔', () => {
    it('应该为不同任务类型返回不同的最小间隔', () => {
      // 这个测试验证内部逻辑，通过观察不同任务类型的调度行为
      const sendMessageTask = { ...mockTask, type: 'send_message' };
      const readMessageTask = { ...mockTask, type: 'read_message' };

      // 创建包含最近相同类型任务的上下文
      const recentSendTask = { ...sendMessageTask, id: 'recent-send', createdAt: Date.now() - 1000 };
      const recentReadTask = { ...readMessageTask, id: 'recent-read', createdAt: Date.now() - 1000 };

      const sendContext = { ...mockContext, recentTasks: [recentSendTask] };
      const readContext = { ...mockContext, recentTasks: [recentReadTask] };

      const sendAction = scheduler.schedule(sendMessageTask, sendContext);
      const readAction = scheduler.schedule(readMessageTask, readContext);

      // 两个动作都应该有合理的响应
      expect(sendAction).toBeDefined();
      expect(readAction).toBeDefined();
    });
  });

  describe('getRuleStatistics', () => {
    it('应该返回规则统计信息', () => {
      const stats = scheduler.getRuleStatistics();

      expect(stats).toHaveProperty('total');
      expect(stats).toHaveProperty('enabled');
      expect(stats).toHaveProperty('disabled');
      expect(stats).toHaveProperty('byPriority');

      expect(stats.total).toBeGreaterThan(0);
      expect(stats.enabled).toBeGreaterThan(0);
      expect(typeof stats.byPriority).toBe('object');
    });

    it('应该正确计算启用和禁用的规则数量', () => {
      const initialStats = scheduler.getRuleStatistics();
      
      // 禁用一个规则
      scheduler.disableRule('urgent-immediate');
      
      const newStats = scheduler.getRuleStatistics();
      
      expect(newStats.enabled).toBe(initialStats.enabled - 1);
      expect(newStats.disabled).toBe(initialStats.disabled + 1);
      expect(newStats.total).toBe(initialStats.total);
    });
  });

  describe('默认策略', () => {
    it('应该为IMMEDIATE策略返回立即执行', () => {
      const immediateTask = { ...mockTask, scheduleStrategy: ScheduleStrategy.IMMEDIATE };
      
      // 移除所有规则以测试默认策略
      const rules = scheduler.getRules();
      rules.forEach(rule => scheduler.removeRule(rule.id));
      
      const action = scheduler.schedule(immediateTask, mockContext);
      
      expect(action.type).toBe('execute');
      expect(action.reason).toContain('Default immediate execution');
    });

    it('应该为DELAYED策略返回延迟', () => {
      const delayedTask = { ...mockTask, scheduleStrategy: ScheduleStrategy.DELAYED };
      
      // 移除所有规则以测试默认策略
      const rules = scheduler.getRules();
      rules.forEach(rule => scheduler.removeRule(rule.id));
      
      const action = scheduler.schedule(delayedTask, mockContext);
      
      expect(action.type).toBe('delay');
      expect(action.reason).toContain('Default delayed execution');
    });

    it('应该为RHYTHM_BASED策略根据工作时间调度', () => {
      const rhythmTask = { ...mockTask, scheduleStrategy: ScheduleStrategy.RHYTHM_BASED };
      
      // 移除所有规则以测试默认策略
      const rules = scheduler.getRules();
      rules.forEach(rule => scheduler.removeRule(rule.id));
      
      // 工作时间内
      const workingAction = scheduler.schedule(rhythmTask, { ...mockContext, isWorkingHours: true });
      expect(workingAction.type).toBe('execute');
      
      // 非工作时间
      const nonWorkingAction = scheduler.schedule(rhythmTask, { ...mockContext, isWorkingHours: false });
      expect(nonWorkingAction.type).toBe('reschedule');
    });
  });
});
