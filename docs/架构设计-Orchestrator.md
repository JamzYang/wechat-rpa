# Orchestrator 编排调度层

## 一、核心职责

Orchestrator 是系统的"大脑中枢"，负责：

1. **任务队列管理**：接收Intent，按优先级排队
2. **时序调度**：决定"何时"执行任务（昼夜节律 + 微节奏）
3. **资源仲裁**：处理任务冲突和资源竞争
4. **人工接管协调**：用户操作时立即让位
5. **风控集成**：调用Risk Guard检查是否可执行

---

## 二、核心数据结构

```typescript
// orchestrator/types.ts

export interface Task {
  id: string;
  intent: Intent;
  status: TaskStatus;
  scheduledAt: number;        // 计划执行时间
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  retryCount: number;
  error?: string;
}

export enum TaskStatus {
  PENDING = 'pending',        // 待执行
  SCHEDULED = 'scheduled',    // 已调度
  RUNNING = 'running',        // 执行中
  PAUSED = 'paused',          // 暂停（人工接管）
  COMPLETED = 'completed',    // 已完成
  FAILED = 'failed',          // 失败
  CANCELLED = 'cancelled',    // 取消
}

export interface ScheduleResult {
  task: Task;
  estimatedStartTime: number;
  reason?: string;            // 延迟原因
}
```

---

## 三、Orchestrator 实现

```typescript
// orchestrator/Orchestrator.ts

export class Orchestrator extends EventEmitter {
  private taskQueue: PriorityQueue<Task>;
  private runningTask: Task | null = null;
  private isPaused: boolean = false;
  private isManualControlActive: boolean = false;
  
  private hbm: HBMEngine;
  private fsm: FSM;
  private behaviorSynth: BehaviorSynthesizer;
  private riskGuard: RiskGuard;
  private rhythmController: RhythmController;
  
  constructor(deps: OrchestratorDeps) {
    super();
    this.taskQueue = new PriorityQueue<Task>((a, b) => {
      return a.intent.priority - b.intent.priority;
    });
    
    this.hbm = deps.hbm;
    this.fsm = deps.fsm;
    this.behaviorSynth = deps.behaviorSynth;
    this.riskGuard = deps.riskGuard;
    this.rhythmController = new RhythmController(this.hbm);
    
    this.startProcessLoop();
    this.startManualDetection();
  }
  
  /**
   * 接收Intent并调度
   */
  async schedule(intent: Intent): Promise<ScheduleResult> {
    console.log(`[Orchestrator] Scheduling intent: ${intent.type}`);
    
    // 创建任务
    const task: Task = {
      id: this.generateTaskId(),
      intent,
      status: TaskStatus.PENDING,
      scheduledAt: 0,
      createdAt: Date.now(),
      retryCount: 0,
    };
    
    // 风控检查
    const riskCheck = await this.riskGuard.check(intent);
    if (!riskCheck.passed) {
      console.warn(`[Orchestrator] Risk check failed: ${riskCheck.reason}`);
      task.status = TaskStatus.CANCELLED;
      task.error = riskCheck.reason;
      return { task, estimatedStartTime: -1, reason: riskCheck.reason };
    }
    
    // 节律检查
    if (!this.rhythmController.shouldExecute(intent)) {
      const nextAvailableTime = this.rhythmController.getNextAvailableTime();
      console.log(`[Orchestrator] Delayed by rhythm control until ${new Date(nextAvailableTime)}`);
      task.scheduledAt = nextAvailableTime;
    } else {
      // 计算延迟
      const delay = this.calculateDelay(intent);
      task.scheduledAt = Date.now() + delay;
    }
    
    // 加入队列
    task.status = TaskStatus.SCHEDULED;
    this.taskQueue.enqueue(task);
    
    this.emit('task-scheduled', task);
    
    return {
      task,
      estimatedStartTime: task.scheduledAt,
    };
  }
  
  /**
   * 计算任务延迟
   */
  private calculateDelay(intent: Intent): number {
    let delay = 0;
    
    // 1. 使用云端hint
    if (intent.hints?.suggestedDelay) {
      delay = intent.hints.suggestedDelay;
    } else {
      // 2. 根据HBM计算
      delay = this.rhythmController.calculateDelay(intent);
    }
    
    // 3. 添加随机抖动（避免固定模式）
    const jitter = Math.random() * delay * 0.2;  // ±10%
    delay += jitter - (delay * 0.1);
    
    // 4. 检查冷却时间
    if (intent.constraints.cooldown) {
      const lastExecution = this.getLastExecutionTime(intent.type);
      const cooldownRemaining = (lastExecution + intent.constraints.cooldown) - Date.now();
      if (cooldownRemaining > 0) {
        delay = Math.max(delay, cooldownRemaining);
      }
    }
    
    return Math.max(0, delay);
  }
  
  /**
   * 主处理循环
   */
  private startProcessLoop(): void {
    setInterval(async () => {
      // 暂停或人工控制时不处理
      if (this.isPaused || this.isManualControlActive) {
        return;
      }
      
      // 已有任务在执行
      if (this.runningTask) {
        return;
      }
      
      // 获取下一个可执行任务
      const task = this.getNextExecutableTask();
      if (!task) {
        return;
      }
      
      // 执行任务
      await this.executeTask(task);
      
    }, 500);  // 每500ms检查一次
  }
  
  /**
   * 获取下一个可执行任务
   */
  private getNextExecutableTask(): Task | null {
    const now = Date.now();
    
    // 从队列头部开始查找
    while (!this.taskQueue.isEmpty()) {
      const task = this.taskQueue.peek();
      
      if (!task) break;
      
      // 检查是否到了执行时间
      if (task.scheduledAt <= now) {
        return this.taskQueue.dequeue()!;
      }
      
      // 队列是按优先级排序的，但scheduledAt可能不同
      // 如果队首任务未到时间，检查是否有其他高优先级且已到时间的任务
      break;
    }
    
    return null;
  }
  
  /**
   * 执行任务
   */
  private async executeTask(task: Task): Promise<void> {
    this.runningTask = task;
    task.status = TaskStatus.RUNNING;
    task.startedAt = Date.now();
    
    console.log(`[Orchestrator] Executing task: ${task.intent.type} (${task.id})`);
    this.emit('task-started', task);
    
    try {
      // 检查前置状态
      if (task.intent.constraints.requiredState) {
        const currentState = this.fsm.getCurrentState();
        if (!task.intent.constraints.requiredState.includes(currentState)) {
          throw new Error(`Invalid state: expected ${task.intent.constraints.requiredState}, got ${currentState}`);
        }
      }
      
      // 交给 BehaviorSynthesizer 执行
      const result = await this.behaviorSynth.execute(task.intent);
      
      // 执行成功
      task.status = TaskStatus.COMPLETED;
      task.completedAt = Date.now();
      
      console.log(`[Orchestrator] Task completed: ${task.id}`);
      this.emit('task-completed', task, result);
      
      // 发送反馈到云端
      await this.sendFeedback(task, 'success', result);
      
    } catch (error) {
      console.error(`[Orchestrator] Task failed: ${task.id}`, error);
      
      // 重试逻辑
      const maxRetry = task.intent.constraints.maxRetry || 3;
      if (task.retryCount < maxRetry) {
        task.retryCount++;
        task.status = TaskStatus.SCHEDULED;
        task.scheduledAt = Date.now() + 5000 * task.retryCount;  // 指数退避
        this.taskQueue.enqueue(task);
        
        console.log(`[Orchestrator] Retry scheduled: ${task.id} (attempt ${task.retryCount})`);
      } else {
        task.status = TaskStatus.FAILED;
        task.error = error.message;
        task.completedAt = Date.now();
        
        this.emit('task-failed', task, error);
        await this.sendFeedback(task, 'failed', { error: error.message });
      }
    } finally {
      this.runningTask = null;
    }
  }
  
  /**
   * 人工操作检测
   */
  private startManualDetection(): void {
    setInterval(() => {
      const isManual = this.detectManualActivity();
      
      if (isManual && !this.isManualControlActive) {
        // 检测到人工操作
        this.handleManualTakeover();
      } else if (!isManual && this.isManualControlActive) {
        // 人工操作结束
        this.handleManualRelease();
      }
    }, 1000);
  }
  
  /**
   * 检测人工操作
   * 通过触摸事件、输入法状态等判断
   */
  private detectManualActivity(): boolean {
    // TODO: 实现检测逻辑
    // 1. 检查是否有触摸事件（非RPA产生）
    // 2. 检查输入法是否激活
    // 3. 检查屏幕方向是否变化
    return false;
  }
  
  /**
   * 人工接管处理
   */
  private handleManualTakeover(): void {
    console.log('[Orchestrator] Manual takeover detected');
    this.isManualControlActive = true;
    
    // 暂停当前任务
    if (this.runningTask) {
      this.runningTask.status = TaskStatus.PAUSED;
      this.saveTaskContext(this.runningTask);
    }
    
    this.emit('manual-takeover');
  }
  
  /**
   * 人工释放处理
   */
  private handleManualRelease(): void {
    console.log('[Orchestrator] Manual control released');
    this.isManualControlActive = false;
    
    // 恢复暂停的任务
    if (this.runningTask && this.runningTask.status === TaskStatus.PAUSED) {
      this.runningTask.status = TaskStatus.SCHEDULED;
      this.runningTask.scheduledAt = Date.now() + 3000;  // 3秒后恢复
      this.taskQueue.enqueue(this.runningTask);
      this.runningTask = null;
    }
    
    this.emit('manual-released');
  }
  
  /**
   * 暂停所有任务
   */
  pause(): void {
    this.isPaused = true;
    console.log('[Orchestrator] Paused');
    this.emit('paused');
  }
  
  /**
   * 恢复任务执行
   */
  resume(): void {
    this.isPaused = false;
    console.log('[Orchestrator] Resumed');
    this.emit('resumed');
  }
  
  /**
   * 取消任务
   */
  cancelTask(taskId: string): boolean {
    // 从队列中移除
    const removed = this.taskQueue.remove((task) => task.id === taskId);
    
    if (removed) {
      removed.status = TaskStatus.CANCELLED;
      this.emit('task-cancelled', removed);
      return true;
    }
    
    return false;
  }
  
  /**
   * 获取运行时状态
   */
  async getRuntimeState(): Promise<RuntimeState> {
    const fsmContext = this.fsm.getContext();
    
    return {
      currentFSMState: fsmContext.currentState,
      batteryLevel: await this.getBatteryLevel(),
      networkStatus: await this.getNetworkStatus(),
      activeConversation: undefined,  // TODO
      queueLength: this.taskQueue.size(),
      lastActivity: Date.now(),
      isPaused: this.isPaused,
      isManualControl: this.isManualControlActive,
      runningTask: this.runningTask?.id,
    };
  }
  
  /**
   * 发送反馈到云端
   */
  private async sendFeedback(
    task: Task,
    status: 'success' | 'failed',
    result: any
  ): Promise<void> {
    // 通过 IntentBus 发送
    this.emit('feedback', {
      intentId: task.intent.id,
      status,
      result,
      duration: task.completedAt! - task.startedAt!,
    });
  }
  
  private saveTaskContext(task: Task): void {
    // TODO: 保存任务上下文，用于恢复
  }
  
  private getLastExecutionTime(intentType: IntentType): number {
    // TODO: 查询上次执行时间
    return 0;
  }
  
  private async getBatteryLevel(): Promise<number> {
    // TODO: 获取电量
    return 100;
  }
  
  private async getNetworkStatus(): Promise<string> {
    // TODO: 获取网络状态
    return 'wifi';
  }
  
  private generateTaskId(): string {
    return `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
```

---

## 四、优先级队列实现

```typescript
// orchestrator/PriorityQueue.ts

export class PriorityQueue<T> {
  private items: T[] = [];
  private comparator: (a: T, b: T) => number;
  
  constructor(comparator: (a: T, b: T) => number) {
    this.comparator = comparator;
  }
  
  enqueue(item: T): void {
    this.items.push(item);
    this.items.sort(this.comparator);
  }
  
  dequeue(): T | undefined {
    return this.items.shift();
  }
  
  peek(): T | undefined {
    return this.items[0];
  }
  
  size(): number {
    return this.items.length;
  }
  
  isEmpty(): boolean {
    return this.items.length === 0;
  }
  
  remove(predicate: (item: T) => boolean): T | undefined {
    const index = this.items.findIndex(predicate);
    if (index >= 0) {
      return this.items.splice(index, 1)[0];
    }
    return undefined;
  }
  
  clear(): void {
    this.items = [];
  }
  
  toArray(): T[] {
    return [...this.items];
  }
}
```

---

## 五、节律控制器

```typescript
// orchestrator/RhythmController.ts

export class RhythmController {
  private hbm: HBMEngine;
  
  constructor(hbm: HBMEngine) {
    this.hbm = hbm;
  }
  
  /**
   * 判断是否应该执行
   */
  shouldExecute(intent: Intent): boolean {
    // 紧急任务：总是执行
    if (intent.priority === Priority.URGENT) {
      return true;
    }
    
    // 睡眠时段：拒绝
    if (this.hbm.isSleepingHours()) {
      console.log('[Rhythm] Rejected: sleeping hours');
      return false;
    }
    
    // 工作时段：执行
    if (this.hbm.isWorkingHours()) {
      return true;
    }
    
    // 非工作时段：仅高优先级
    return intent.priority <= Priority.HIGH;
  }
  
  /**
   * 计算延迟
   */
  calculateDelay(intent: Intent): number {
    const now = new Date().getHours();
    const schedule = this.hbm.currentProfile.schedule;
    
    // 高峰时段：快速响应
    if (schedule.peakActivityHours.includes(now)) {
      return this.hbm.getResponseDelay('vip') * 0.5;
    }
    
    // 普通时段：正常响应
    if (this.hbm.isWorkingHours()) {
      return this.hbm.getResponseDelay('normal');
    }
    
    // 非工作时段：延迟响应
    return this.hbm.getResponseDelay('low');
  }
  
  /**
   * 获取下次可用时间
   */
  getNextAvailableTime(): number {
    const now = new Date();
    const schedule = this.hbm.currentProfile.schedule;
    
    // 如果在睡眠时段，返回起床时间
    if (this.hbm.isSleepingHours()) {
      const [_, wakeHour] = schedule.sleepHours;
      const tomorrow = new Date(now);
      tomorrow.setHours(wakeHour, 0, 0, 0);
      
      if (tomorrow <= now) {
        tomorrow.setDate(tomorrow.getDate() + 1);
      }
      
      return tomorrow.getTime();
    }
    
    // 如果在非工作日，返回下个工作日
    if (!schedule.workDays.includes(now.getDay())) {
      const nextWorkDay = this.getNextWorkDay();
      nextWorkDay.setHours(schedule.workHours[0], 0, 0, 0);
      return nextWorkDay.getTime();
    }
    
    // 默认：1小时后
    return now.getTime() + 3600000;
  }
  
  private getNextWorkDay(): Date {
    const now = new Date();
    const schedule = this.hbm.currentProfile.schedule;
    
    for (let i = 1; i <= 7; i++) {
      const candidate = new Date(now);
      candidate.setDate(candidate.getDate() + i);
      
      if (schedule.workDays.includes(candidate.getDay())) {
        return candidate;
      }
    }
    
    return now;  // Fallback
  }
}
```

---

## 六、使用示例

### 6.1 初始化

```typescript
const orchestrator = new Orchestrator({
  hbm,
  fsm,
  behaviorSynth,
  riskGuard,
});

// 监听事件
orchestrator.on('task-started', (task) => {
  console.log(`Task started: ${task.id}`);
});

orchestrator.on('task-completed', (task, result) => {
  console.log(`Task completed: ${task.id}`);
});

orchestrator.on('manual-takeover', () => {
  console.log('User took control');
});
```

### 6.2 调度任务

```typescript
const intent: Intent = {
  id: 'intent_001',
  type: IntentType.SEND_MESSAGE,
  payload: { /* ... */ },
  priority: Priority.NORMAL,
  constraints: {
    cooldown: 60000,
    maxRetry: 3,
  },
  metadata: { /* ... */ },
};

const result = await orchestrator.schedule(intent);
console.log(`Task will execute at: ${new Date(result.estimatedStartTime)}`);
```

### 6.3 手动控制

```typescript
// 暂停
orchestrator.pause();

// 恢复
orchestrator.resume();

// 取消任务
orchestrator.cancelTask('task_123');
```

---

## 七、配置文件

```json
{
  "orchestrator": {
    "processInterval": 500,
    "manualDetectionInterval": 1000,
    "defaultRetry": 3,
    "retryBackoff": "exponential",
    "maxQueueSize": 100,
    "taskTimeout": 300000
  },
  "rhythm": {
    "enableRhythmControl": true,
    "respectSleepHours": true,
    "respectWorkHours": true
  }
}
```

---

## 八、阶段3预留

### 8.1 智能调度

```typescript
// 基于历史数据优化调度策略
interface Orchestrator {
  optimizeSchedule(history: TaskHistory[]): void;
}
```

### 8.2 任务依赖

```typescript
// 支持任务依赖关系
const task2 = await orchestrator.schedule(intent2, {
  dependsOn: ['task_001'],
});
```

### 8.3 并发控制

```typescript
// 支持多任务并发执行（需要资源隔离）
orchestrator.setMaxConcurrency(2);
```

---

## 九、总结

Orchestrator是系统的"指挥中心"：

- **优先级管理**：高优先级任务优先执行
- **时序控制**：遵循节律，避免固定模式
- **人工接管**：最高优先级，立即让位
- **风控集成**：执行前检查，保证安全
- **可观测**：丰富的事件和状态反馈
