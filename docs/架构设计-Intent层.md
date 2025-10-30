# Intent 层架构设计

## 一、Intent Bus 核心职责

Intent Bus 是云端大脑和边端执行之间的**标准化通信层**，负责：
1. 双向通信（上行报告状态，下行接收指令）
2. Intent 标准化（统一数据格式）
3. 解耦云端决策与边端执行
4. 可靠性保证（确认、重试、超时）

---

## 二、Intent 数据结构

```typescript
// intent/types.ts

export interface Intent {
  id: string;                    // 唯一标识
  type: IntentType;              // 意图类型
  payload: IntentPayload;        // 具体参数
  priority: Priority;            // 优先级 0-4
  constraints: Constraints;      // 约束条件
  hints?: ExecutionHints;        // 执行提示（可选）
  metadata: IntentMetadata;      // 元数据
}

export enum IntentType {
  // 消息相关
  READ_MESSAGE = 'READ_MESSAGE',
  SEND_MESSAGE = 'SEND_MESSAGE',
  FORWARD_MESSAGE = 'FORWARD_MESSAGE',
  
  // 会话相关
  OPEN_CONVERSATION = 'OPEN_CONVERSATION',
  SEARCH_CONTACT = 'SEARCH_CONTACT',
  
  // 空闲行为
  IDLE_BROWSE = 'IDLE_BROWSE',
  IDLE_WAIT = 'IDLE_WAIT',
  
  // 系统控制
  PAUSE = 'PAUSE',
  RESUME = 'RESUME',
  SYNC_STATE = 'SYNC_STATE',
}

export enum Priority {
  URGENT = 0,      // 紧急
  HIGH = 1,        // 高
  NORMAL = 2,      // 正常
  LOW = 3,         // 低
  IDLE = 4,        // 空闲填充
}

export interface Constraints {
  deadline?: number;              // 截止时间戳
  cooldown?: number;              // 冷却时间（毫秒）
  maxRetry?: number;              // 最大重试次数
  requiredState?: FSMState[];     // 要求的前置状态
}

export interface ExecutionHints {
  suggestedDelay?: number;        // 建议延迟（毫秒）
  urgency?: number;               // 紧急度 0-1
  personality?: string;           // 建议人格画像ID
  skipTypingSimulation?: boolean; // 是否跳过打字模拟
}

export interface IntentMetadata {
  timestamp: number;
  source: 'cloud' | 'local';
  traceId: string;                // 链路追踪ID
  conversationContext?: {
    contactName: string;
    recentMessages: Message[];
  };
}
```

## 三、核心Payload定义

```typescript
// 发送消息
export interface SendMessagePayload {
  contact: {
    name?: string;
    wxid?: string;
  };
  message: {
    type: 'text' | 'image' | 'voice';
    text?: string;
    filePath?: string;
  };
}

// 读取消息
export interface ReadMessagePayload {
  conversationId?: string;
  markAsRead?: boolean;
}

// 状态同步
export interface SyncStatePayload {
  state: {
    currentFSMState: FSMState;
    batteryLevel: number;
    queueLength: number;
    lastActivity: number;
  };
}
```

## 四、Intent Bus 实现

```typescript
// intent/IntentBus.ts

export class IntentBus extends EventEmitter {
  private orchestrator: Orchestrator;
  private cloudConnector: CloudConnector;
  private intentHistory: Map<string, IntentRecord> = new Map();
  
  constructor(orchestrator: Orchestrator, cloudConnector: CloudConnector) {
    super();
    this.orchestrator = orchestrator;
    this.cloudConnector = cloudConnector;
    this.initCloudListener();
  }
  
  // 接收云端Intent
  private async handleDownstreamIntent(intent: Intent): Promise<void> {
    console.log(`[IntentBus] Received: ${intent.type}`);
    
    if (!this.validateIntent(intent)) {
      return;
    }
    
    await this.sendAck(intent.id, 'received');
    await this.orchestrator.schedule(intent);
  }
  
  // 发送Intent到云端
  async sendUpstreamIntent(intent: Intent): Promise<void> {
    await this.cloudConnector.send(intent);
  }
  
  // 同步状态
  async syncState(): Promise<void> {
    const state = await this.orchestrator.getRuntimeState();
    const syncIntent: Intent = {
      id: this.generateId(),
      type: IntentType.SYNC_STATE,
      payload: { state },
      priority: Priority.HIGH,
      constraints: {},
      metadata: {
        timestamp: Date.now(),
        source: 'local',
        traceId: this.generateTraceId(),
      },
    };
    await this.sendUpstreamIntent(syncIntent);
  }
  
  // 发送反馈
  async sendFeedback(intentId: string, status: string, result: any) {
    await this.cloudConnector.sendFeedback({
      intentId, status, result, timestamp: Date.now()
    });
  }
}
```

## 五、Cloud Connector

```typescript
// intent/CloudConnector.ts

export class CloudConnector extends EventEmitter {
  private ws: WebSocket | null = null;
  
  async connect(url: string): Promise<void> {
    this.ws = new WebSocket(url);
    
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === 'intent') {
        this.emit('intent', message.data);
      }
    };
    
    this.ws.onclose = () => {
      this.emit('disconnect');
      this.attemptReconnect();
    };
  }
  
  async send(intent: Intent): Promise<void> {
    if (!this.isConnected()) {
      throw new Error('Not connected');
    }
    this.ws!.send(JSON.stringify({ type: 'intent', data: intent }));
  }
  
  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}
```

## 六、使用示例

### 云端下发消息

```typescript
const intent: Intent = {
  id: 'intent_12345',
  type: IntentType.SEND_MESSAGE,
  payload: {
    contact: { name: '张三' },
    message: { type: 'text', text: '你好' },
  },
  priority: Priority.HIGH,
  constraints: {
    deadline: Date.now() + 3600000,
  },
  hints: {
    suggestedDelay: 5000,
    personality: 'professional',
  },
  metadata: {
    timestamp: Date.now(),
    source: 'cloud',
    traceId: 'trace_abc',
  },
};
```

### 边端上报状态

```typescript
await intentBus.syncState();
```

## 七、配置文件

```json
{
  "cloud": {
    "url": "wss://brain.example.com/ws",
    "token": "your-token",
    "timeout": 30000
  },
  "intentBus": {
    "historyLimit": 1000,
    "heartbeatInterval": 60000
  }
}
```

## 八、阶段3预留

- Intent依赖关系（dependsOn字段）
- 工作流编排（Workflow）
- 重试策略（RetryPolicy）
- 分布式追踪增强
