/**
 * 任务调度器
 * 负责根据规则和策略决定任务的执行时机
 */

import { IScheduler, ScheduleRule, Task, ScheduleContext, ScheduleAction, ScheduleStrategy, TaskPriority } from './types';

export class Scheduler implements IScheduler {
  private rules: Map<string, ScheduleRule> = new Map();

  constructor() {
    this.initializeDefaultRules();
  }

  /**
   * 调度任务
   */
  schedule(task: Task, context: ScheduleContext): ScheduleAction {
    // 按优先级排序规则
    const sortedRules = Array.from(this.rules.values())
      .filter(rule => rule.enabled)
      .sort((a, b) => b.priority - a.priority);

    // 应用第一个匹配的规则
    for (const rule of sortedRules) {
      if (rule.condition(task, context)) {
        const action = rule.action(task, context);
        console.log(`Applied rule "${rule.name}" to task ${task.id}: ${action.type}`);
        return action;
      }
    }

    // 如果没有规则匹配，使用默认策略
    return this.getDefaultAction(task, context);
  }

  /**
   * 添加调度规则
   */
  addRule(rule: ScheduleRule): void {
    this.rules.set(rule.id, rule);
    console.log(`Added schedule rule: ${rule.name}`);
  }

  /**
   * 移除调度规则
   */
  removeRule(ruleId: string): boolean {
    const removed = this.rules.delete(ruleId);
    if (removed) {
      console.log(`Removed schedule rule: ${ruleId}`);
    }
    return removed;
  }

  /**
   * 获取所有规则
   */
  getRules(): ScheduleRule[] {
    return Array.from(this.rules.values());
  }

  /**
   * 初始化默认调度规则
   */
  private initializeDefaultRules(): void {
    // 规则1: 紧急任务立即执行
    this.addRule({
      id: 'urgent-immediate',
      name: '紧急任务立即执行',
      description: '优先级为URGENT或CRITICAL的任务立即执行',
      condition: (task) => task.priority >= TaskPriority.URGENT,
      action: () => ({ type: 'execute', reason: 'Urgent priority' }),
      priority: 100,
      enabled: true
    });

    // 规则2: 非工作时间延迟执行
    this.addRule({
      id: 'non-working-hours-delay',
      name: '非工作时间延迟执行',
      description: '非工作时间的普通任务延迟到工作时间执行',
      condition: (task, context) => 
        !context.isWorkingHours && 
        task.priority <= TaskPriority.NORMAL &&
        task.scheduleStrategy === ScheduleStrategy.RHYTHM_BASED,
      action: (task, context) => {
        const nextWorkingHour = this.getNextWorkingHour();
        const delay = Math.random() * 30 * 60 * 1000; // 0-30分钟随机延迟
        return {
          type: 'reschedule',
          rescheduleAt: nextWorkingHour + delay,
          reason: 'Outside working hours'
        };
      },
      priority: 80,
      enabled: true
    });

    // 规则3: 用户活跃时暂停
    this.addRule({
      id: 'user-active-pause',
      name: '用户活跃时暂停',
      description: '检测到用户活跃时暂停任务执行',
      condition: (task, context) => 
        context.userActive && 
        task.scheduleStrategy === ScheduleStrategy.HUMAN_LIKE,
      action: () => ({
        type: 'delay',
        delay: 30000 + Math.random() * 60000, // 30-90秒延迟
        reason: 'User is active'
      }),
      priority: 90,
      enabled: true
    });

    // 规则4: 系统负载过高时延迟
    this.addRule({
      id: 'high-load-delay',
      name: '高负载延迟',
      description: '系统负载过高时延迟低优先级任务',
      condition: (task, context) => 
        context.systemLoad > 0.8 && 
        task.priority <= TaskPriority.NORMAL,
      action: (task, context) => ({
        type: 'delay',
        delay: (1 - context.systemLoad) * 60000, // 根据负载动态延迟
        reason: 'High system load'
      }),
      priority: 70,
      enabled: true
    });

    // 规则5: 队列拥堵时跳过低优先级任务
    this.addRule({
      id: 'queue-congestion-skip',
      name: '队列拥堵跳过',
      description: '队列过长时跳过低优先级任务',
      condition: (task, context) => 
        context.queueSize > 50 && 
        task.priority === TaskPriority.LOW,
      action: () => ({
        type: 'skip',
        reason: 'Queue congestion'
      }),
      priority: 60,
      enabled: true
    });

    // 规则6: 拟人化随机延迟
    this.addRule({
      id: 'human-like-random-delay',
      name: '拟人化随机延迟',
      description: '为拟人化任务添加随机延迟',
      condition: (task) => task.scheduleStrategy === ScheduleStrategy.HUMAN_LIKE,
      action: (task, context) => {
        const baseDelay = this.calculateHumanLikeDelay(task, context);
        return {
          type: 'delay',
          delay: baseDelay,
          reason: 'Human-like behavior simulation'
        };
      },
      priority: 50,
      enabled: true
    });

    // 规则7: 同类型任务间隔控制
    this.addRule({
      id: 'same-type-interval',
      name: '同类型任务间隔',
      description: '控制同类型任务之间的执行间隔',
      condition: (task, context) => {
        const recentSameTypeTasks = context.recentTasks.filter(
          t => t.type === task.type && 
          Date.now() - t.createdAt < 5 * 60 * 1000 // 最近5分钟
        );
        return recentSameTypeTasks.length > 0;
      },
      action: (task, context) => {
        const recentSameTypeTasks = context.recentTasks.filter(
          t => t.type === task.type && 
          Date.now() - t.createdAt < 5 * 60 * 1000
        );
        const lastTaskTime = Math.max(...recentSameTypeTasks.map(t => t.createdAt));
        const minInterval = this.getMinIntervalForTaskType(task.type);
        const timeSinceLastTask = Date.now() - lastTaskTime;
        
        if (timeSinceLastTask < minInterval) {
          return {
            type: 'delay',
            delay: minInterval - timeSinceLastTask,
            reason: 'Minimum interval between same type tasks'
          };
        }
        
        return { type: 'execute', reason: 'Interval requirement met' };
      },
      priority: 40,
      enabled: true
    });

    // 规则8: 立即执行策略
    this.addRule({
      id: 'immediate-strategy',
      name: '立即执行策略',
      description: '标记为立即执行的任务',
      condition: (task) => task.scheduleStrategy === ScheduleStrategy.IMMEDIATE,
      action: () => ({ type: 'execute', reason: 'Immediate execution strategy' }),
      priority: 95,
      enabled: true
    });

    console.log(`Initialized ${this.rules.size} default schedule rules`);
  }

  /**
   * 获取默认调度动作
   */
  private getDefaultAction(task: Task, context: ScheduleContext): ScheduleAction {
    // 根据任务的调度策略返回默认动作
    switch (task.scheduleStrategy) {
      case ScheduleStrategy.IMMEDIATE:
        return { type: 'execute', reason: 'Default immediate execution' };
      
      case ScheduleStrategy.DELAYED:
        return {
          type: 'delay',
          delay: 5000, // 默认5秒延迟
          reason: 'Default delayed execution'
        };
      
      case ScheduleStrategy.RHYTHM_BASED:
        if (context.isWorkingHours) {
          return { type: 'execute', reason: 'Default rhythm-based execution' };
        } else {
          return {
            type: 'reschedule',
            rescheduleAt: this.getNextWorkingHour(),
            reason: 'Default rhythm-based rescheduling'
          };
        }
      
      case ScheduleStrategy.HUMAN_LIKE:
        return {
          type: 'delay',
          delay: this.calculateHumanLikeDelay(task, context),
          reason: 'Default human-like delay'
        };
      
      default:
        return { type: 'execute', reason: 'Default execution' };
    }
  }

  /**
   * 计算拟人化延迟
   */
  private calculateHumanLikeDelay(task: Task, context: ScheduleContext): number {
    // 基础延迟范围
    let baseMin = 1000;  // 1秒
    let baseMax = 10000; // 10秒

    // 根据优先级调整
    switch (task.priority) {
      case TaskPriority.CRITICAL:
        baseMin = 200;
        baseMax = 2000;
        break;
      case TaskPriority.URGENT:
        baseMin = 500;
        baseMax = 5000;
        break;
      case TaskPriority.HIGH:
        baseMin = 1000;
        baseMax = 8000;
        break;
      case TaskPriority.NORMAL:
        baseMin = 2000;
        baseMax = 15000;
        break;
      case TaskPriority.LOW:
        baseMin = 5000;
        baseMax = 30000;
        break;
    }

    // 根据上下文调整
    if (!context.isWorkingHours) {
      baseMin *= 2;
      baseMax *= 3;
    }

    if (context.userActive) {
      baseMin *= 1.5;
      baseMax *= 2;
    }

    // 添加随机性
    const delay = baseMin + Math.random() * (baseMax - baseMin);
    
    // 添加一些"人性化"的延迟模式
    if (Math.random() < 0.1) {
      // 10%的概率有较长的"思考"时间
      return delay * (2 + Math.random() * 3);
    }

    return Math.round(delay);
  }

  /**
   * 获取任务类型的最小间隔
   */
  private getMinIntervalForTaskType(taskType: string): number {
    const intervals: Record<string, number> = {
      'send_message': 30000,    // 发送消息间隔30秒
      'read_message': 10000,    // 读取消息间隔10秒
      'browse_chats': 60000,    // 浏览聊天间隔1分钟
      'click': 5000,            // 点击操作间隔5秒
      'scroll': 3000,           // 滚动操作间隔3秒
      'type': 2000,             // 输入操作间隔2秒
    };

    return intervals[taskType] || 5000; // 默认5秒间隔
  }

  /**
   * 获取下一个工作时间
   */
  private getNextWorkingHour(): number {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0); // 假设工作时间从9点开始
    
    return tomorrow.getTime();
  }

  /**
   * 启用规则
   */
  enableRule(ruleId: string): boolean {
    const rule = this.rules.get(ruleId);
    if (rule) {
      rule.enabled = true;
      console.log(`Enabled rule: ${rule.name}`);
      return true;
    }
    return false;
  }

  /**
   * 禁用规则
   */
  disableRule(ruleId: string): boolean {
    const rule = this.rules.get(ruleId);
    if (rule) {
      rule.enabled = false;
      console.log(`Disabled rule: ${rule.name}`);
      return true;
    }
    return false;
  }

  /**
   * 更新规则优先级
   */
  updateRulePriority(ruleId: string, newPriority: number): boolean {
    const rule = this.rules.get(ruleId);
    if (rule) {
      rule.priority = newPriority;
      console.log(`Updated rule "${rule.name}" priority to ${newPriority}`);
      return true;
    }
    return false;
  }

  /**
   * 获取规则统计信息
   */
  getRuleStatistics(): {
    total: number;
    enabled: number;
    disabled: number;
    byPriority: Record<number, number>;
  } {
    const rules = Array.from(this.rules.values());
    const byPriority: Record<number, number> = {};

    rules.forEach(rule => {
      byPriority[rule.priority] = (byPriority[rule.priority] || 0) + 1;
    });

    return {
      total: rules.length,
      enabled: rules.filter(r => r.enabled).length,
      disabled: rules.filter(r => !r.enabled).length,
      byPriority
    };
  }
}
