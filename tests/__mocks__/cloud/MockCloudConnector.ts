/**
 * Mock Cloud Connector
 * 模拟云端连接和通信
 */

import { EventEmitter } from 'events';

export interface Intent {
  id: string;
  type: string;
  payload: any;
  priority: number;
  constraints: any;
  metadata: any;
}

export interface IntentFeedback {
  intentId: string;
  status: 'success' | 'failed' | 'partial';
  result: any;
  timestamp: number;
}

export interface IntentAck {
  intentId: string;
  status: string;
  timestamp: number;
}

export interface CloudConfig {
  url: string;
  token?: string;
  timeout?: number;
}

/**
 * Mock云端连接器
 */
export class MockCloudConnector extends EventEmitter {
  private isConnectedFlag = false;
  private config: CloudConfig;
  private messageQueue: any[] = [];
  private sentMessages: any[] = [];
  private receivedMessages: any[] = [];
  
  // 模拟网络延迟
  private networkDelay = 100;
  
  constructor(config: CloudConfig) {
    super();
    this.config = config;
  }
  
  /**
   * 连接到云端
   */
  async connect(): Promise<void> {
    // 模拟连接延迟
    await this.sleep(this.networkDelay);
    
    this.isConnectedFlag = true;
    this.emit('connected');
    
    // 开始处理消息队列
    this.processMessageQueue();
  }
  
  /**
   * 发送Intent到云端
   */
  async send(intent: Intent): Promise<void> {
    if (!this.isConnectedFlag) {
      throw new Error('Not connected to cloud');
    }
    
    // 记录发送的消息
    this.sentMessages.push({
      type: 'intent',
      data: intent,
      timestamp: Date.now(),
    });
    
    // 模拟网络延迟
    await this.sleep(this.networkDelay);
    
    // 自动回复ACK（模拟云端确认）
    setTimeout(() => {
      this.emit('ack', {
        intentId: intent.id,
        status: 'received',
        timestamp: Date.now(),
      });
    }, this.networkDelay);
  }
  
  /**
   * 发送反馈
   */
  async sendFeedback(feedback: IntentFeedback): Promise<void> {
    if (!this.isConnectedFlag) {
      return;
    }
    
    this.sentMessages.push({
      type: 'feedback',
      data: feedback,
      timestamp: Date.now(),
    });
    
    await this.sleep(this.networkDelay);
  }
  
  /**
   * 发送ACK
   */
  async sendAck(ack: IntentAck): Promise<void> {
    if (!this.isConnectedFlag) {
      return;
    }
    
    this.sentMessages.push({
      type: 'ack',
      data: ack,
      timestamp: Date.now(),
    });
    
    await this.sleep(this.networkDelay);
  }
  
  /**
   * 检查连接状态
   */
  isConnected(): boolean {
    return this.isConnectedFlag;
  }
  
  /**
   * 断开连接
   */
  disconnect(): void {
    this.isConnectedFlag = false;
    this.emit('disconnect');
  }
  
  // ========== Mock控制方法 ==========
  
  /**
   * 模拟接收云端Intent
   */
  simulateReceiveIntent(intent: Intent): void {
    if (!this.isConnectedFlag) {
      return;
    }
    
    this.receivedMessages.push({
      type: 'intent',
      data: intent,
      timestamp: Date.now(),
    });
    
    // 异步触发事件（模拟网络延迟）
    setTimeout(() => {
      this.emit('intent', intent);
    }, this.networkDelay);
  }
  
  /**
   * 模拟网络断开
   */
  simulateDisconnect(): void {
    this.isConnectedFlag = false;
    this.emit('disconnect');
  }
  
  /**
   * 模拟网络重连
   */
  simulateReconnect(): void {
    this.isConnectedFlag = true;
    this.emit('reconnected');
  }
  
  /**
   * 设置网络延迟
   */
  setNetworkDelay(delay: number): void {
    this.networkDelay = delay;
  }
  
  /**
   * 获取发送的消息
   */
  getSentMessages(): any[] {
    return [...this.sentMessages];
  }
  
  /**
   * 获取接收的消息
   */
  getReceivedMessages(): any[] {
    return [...this.receivedMessages];
  }
  
  /**
   * 清空消息历史
   */
  clearMessageHistory(): void {
    this.sentMessages = [];
    this.receivedMessages = [];
  }
  
  /**
   * 检查是否发送了特定消息
   */
  hasSentMessage(type: string, predicate?: (data: any) => boolean): boolean {
    return this.sentMessages.some(msg => 
      msg.type === type && (predicate ? predicate(msg.data) : true)
    );
  }
  
  /**
   * 获取发送的Intent数量
   */
  getSentIntentCount(): number {
    return this.sentMessages.filter(msg => msg.type === 'intent').length;
  }
  
  /**
   * 获取最后发送的Intent
   */
  getLastSentIntent(): Intent | null {
    const intents = this.sentMessages.filter(msg => msg.type === 'intent');
    return intents.length > 0 ? intents[intents.length - 1].data : null;
  }
  
  /**
   * 批量发送测试Intent
   */
  sendTestIntents(intents: Intent[]): void {
    intents.forEach((intent, index) => {
      setTimeout(() => {
        this.simulateReceiveIntent(intent);
      }, index * this.networkDelay);
    });
  }
  
  // ========== 私有方法 ==========
  
  private processMessageQueue(): void {
    // 处理排队的消息
    while (this.messageQueue.length > 0 && this.isConnectedFlag) {
      const message = this.messageQueue.shift();
      this.emit(message.type, message.data);
    }
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  
  /**
   * 创建测试Intent
   */
  static createTestIntent(overrides: Partial<Intent> = {}): Intent {
    return {
      id: `test_intent_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: 'SEND_MESSAGE',
      payload: {
        contact: { name: '测试联系人' },
        message: { type: 'text', text: '测试消息' }
      },
      priority: 2,
      constraints: {},
      metadata: {
        timestamp: Date.now(),
        source: 'test',
        traceId: `trace_${Date.now()}`,
      },
      ...overrides,
    };
  }
}
