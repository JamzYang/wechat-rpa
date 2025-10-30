/**
 * Intent Bus - 意图总线
 * 系统的通信枢纽，负责Intent的双向传递和处理
 */

import { EventEmitter } from 'events';
import { Intent, IntentType, Priority, generateIntentId, generateTraceId, validateIntent } from './types';
import { CloudConnector, IntentFeedback, IntentAck } from './CloudConnector';

export interface IntentBusConfig {
  historyLimit: number;
  heartbeatInterval: number;
  enableTracing: boolean;
}

interface IntentRecord {
  intent: Intent;
  direction: 'upstream' | 'downstream';
  status: 'received' | 'scheduled' | 'executing' | 'completed' | 'failed' | 'cancelled';
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  result?: any;
  error?: string;
}

/**
 * Intent Bus
 * 系统的通信枢纽
 */
export class IntentBus extends EventEmitter {
  private cloudConnector: CloudConnector;
  private config: IntentBusConfig;
  
  // Intent 队列和历史
  private upstreamQueue: Intent[] = [];      // 上行队列（边→云）
  private downstreamQueue: Intent[] = [];    // 下行队列（云→边）
  private intentHistory: Map<string, IntentRecord> = new Map();
  
  // 状态管理
  private isInitialized: boolean = false;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  
  constructor(cloudConnector: CloudConnector, config?: Partial<IntentBusConfig>) {
    super();
    this.cloudConnector = cloudConnector;
    this.config = {
      historyLimit: 1000,
      heartbeatInterval: 60000,
      enableTracing: true,
      ...config,
    };
    
    this.initCloudListener();
  }
  
  /**
   * 初始化Intent Bus
   */
  async init(): Promise<void> {
    if (this.isInitialized) {
      return;
    }
    
    console.log('[IntentBus] Initializing...');
    
    try {
      // 连接云端
      await this.cloudConnector.connect();
      
      // 启动心跳
      this.startHeartbeat();
      
      this.isInitialized = true;
      console.log('[IntentBus] Initialized successfully');
      this.emit('initialized');
      
    } catch (error) {
      console.error('[IntentBus] Initialization failed:', error);
      throw error;
    }
  }
  
  /**
   * 停止Intent Bus
   */
  async stop(): Promise<void> {
    console.log('[IntentBus] Stopping...');
    
    // 停止心跳
    this.stopHeartbeat();
    
    // 断开云端连接
    this.cloudConnector.disconnect();
    
    this.isInitialized = false;
    this.emit('stopped');
  }
  
  /**
   * 初始化云端监听
   */
  private initCloudListener(): void {
    // 监听云端Intent
    this.cloudConnector.on('intent', async (intent: Intent) => {
      await this.handleDownstreamIntent(intent);
    });
    
    // 监听连接状态
    this.cloudConnector.on('connected', () => {
      console.log('[IntentBus] Cloud connected');
      this.emit('cloud-connected');
    });
    
    this.cloudConnector.on('disconnect', () => {
      console.warn('[IntentBus] Cloud disconnected');
      this.emit('cloud-disconnected');
    });
    
    this.cloudConnector.on('reconnected', () => {
      console.log('[IntentBus] Cloud reconnected');
      this.emit('cloud-reconnected');
      // 重新同步状态
      this.syncState();
    });
    
    this.cloudConnector.on('error', (error) => {
      console.error('[IntentBus] Cloud connection error:', error);
      this.emit('cloud-error', error);
    });
  }
  
  /**
   * 接收下行 Intent（云端 → 边端）
   */
  private async handleDownstreamIntent(intent: Intent): Promise<void> {
    console.log(`[IntentBus] Received downstream intent: ${intent.type} (${intent.id})`);
    
    // 验证 Intent
    if (!validateIntent(intent)) {
      console.error(`[IntentBus] Invalid intent: ${intent.id}`);
      await this.sendFeedback(intent.id, 'failed', { error: 'Invalid intent format' });
      return;
    }
    
    // 记录到历史
    this.recordIntent(intent, 'downstream', 'received');
    
    // 发送 ACK
    await this.sendAck(intent.id, 'received');
    
    // 触发事件，让Orchestrator处理
    this.emit('intent-received', intent);
  }
  
  /**
   * 发送上行 Intent（边端 → 云端）
   */
  async sendUpstreamIntent(intent: Intent): Promise<void> {
    console.log(`[IntentBus] Sending upstream intent: ${intent.type} (${intent.id})`);
    
    // 验证Intent
    if (!validateIntent(intent)) {
      throw new Error(`Invalid intent: ${intent.id}`);
    }
    
    this.upstreamQueue.push(intent);
    this.recordIntent(intent, 'upstream', 'sending');
    
    try {
      await this.cloudConnector.send(intent);
      this.recordIntent(intent, 'upstream', 'completed');
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[IntentBus] Failed to send intent: ${errorMessage}`);
      this.recordIntent(intent, 'upstream', 'failed', undefined, errorMessage);
      throw error;
    }
  }
  
  /**
   * 同步状态到云端
   */
  async syncState(runtimeState?: any): Promise<void> {
    const syncIntent: Intent = {
      id: generateIntentId(),
      type: IntentType.SYNC_STATE,
      payload: { state: runtimeState || this.getCurrentState() },
      priority: Priority.HIGH,
      constraints: {},
      metadata: {
        timestamp: Date.now(),
        source: 'local',
        traceId: generateTraceId(),
      },
    };
    
    await this.sendUpstreamIntent(syncIntent);
  }
  
  /**
   * 发送执行反馈
   */
  async sendFeedback(
    intentId: string,
    status: 'success' | 'failed' | 'partial',
    result: any,
    duration?: number
  ): Promise<void> {
    const feedback: IntentFeedback = {
      intentId,
      status,
      result,
      timestamp: Date.now(),
      duration,
    };
    
    await this.cloudConnector.sendFeedback(feedback);
    
    // 更新历史记录
    const record = this.intentHistory.get(intentId);
    if (record) {
      record.status = status === 'success' ? 'completed' : 'failed';
      record.result = result;
      record.completedAt = Date.now();
      record.updatedAt = Date.now();
    }
  }
  
  /**
   * 发送 ACK
   */
  private async sendAck(intentId: string, status: string): Promise<void> {
    const ack: IntentAck = {
      intentId,
      status,
      timestamp: Date.now(),
    };
    
    await this.cloudConnector.sendAck(ack);
  }
  
  /**
   * 记录 Intent 到历史
   */
  private recordIntent(
    intent: Intent,
    direction: 'upstream' | 'downstream',
    status: string,
    result?: any,
    error?: string
  ): void {
    const existing = this.intentHistory.get(intent.id);
    
    if (existing) {
      existing.status = status as any;
      existing.updatedAt = Date.now();
      if (result !== undefined) existing.result = result;
      if (error !== undefined) existing.error = error;
    } else {
      this.intentHistory.set(intent.id, {
        intent,
        direction,
        status: status as any,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        result,
        error,
      });
    }
    
    // 限制历史记录数量
    if (this.intentHistory.size > this.config.historyLimit) {
      const oldestKey = this.intentHistory.keys().next().value;
      if (oldestKey) {
        this.intentHistory.delete(oldestKey);
      }
    }
  }
  
  /**
   * 启动心跳检测
   */
  private startHeartbeat(): void {
    this.stopHeartbeat(); // 先停止之前的心跳
    
    this.heartbeatTimer = setInterval(async () => {
      if (this.cloudConnector.isConnected()) {
        try {
          await this.sendUpstreamIntent({
            id: generateIntentId(),
            type: IntentType.HEALTH_CHECK,
            payload: {},
            priority: Priority.IDLE,
            constraints: {},
            metadata: {
              timestamp: Date.now(),
              source: 'local',
              traceId: generateTraceId(),
            },
          });
        } catch (error) {
          console.error('[IntentBus] Heartbeat failed:', error);
        }
      }
    }, this.config.heartbeatInterval);
  }
  
  /**
   * 停止心跳检测
   */
  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
  
  /**
   * 获取当前状态
   */
  private getCurrentState(): any {
    return {
      isInitialized: this.isInitialized,
      cloudConnected: this.cloudConnector.isConnected(),
      upstreamQueueLength: this.upstreamQueue.length,
      downstreamQueueLength: this.downstreamQueue.length,
      historySize: this.intentHistory.size,
      timestamp: Date.now(),
    };
  }
  
  /**
   * 获取 Intent 历史
   */
  getIntentHistory(limit: number = 100): IntentRecord[] {
    const records = Array.from(this.intentHistory.values());
    return records
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  }
  
  /**
   * 获取统计信息
   */
  getStats(): {
    upstreamCount: number;
    downstreamCount: number;
    successRate: number;
    avgProcessingTime: number;
  } {
    const records = Array.from(this.intentHistory.values());
    const completed = records.filter(r => r.completedAt);
    
    const upstreamCount = records.filter(r => r.direction === 'upstream').length;
    const downstreamCount = records.filter(r => r.direction === 'downstream').length;
    const successCount = records.filter(r => r.status === 'completed').length;
    
    const successRate = records.length > 0 ? successCount / records.length : 0;
    
    const avgProcessingTime = completed.length > 0 
      ? completed.reduce((sum, r) => sum + (r.completedAt! - r.createdAt), 0) / completed.length
      : 0;
    
    return {
      upstreamCount,
      downstreamCount,
      successRate,
      avgProcessingTime,
    };
  }
  
  /**
   * 清理历史记录
   */
  clearHistory(): void {
    this.intentHistory.clear();
    console.log('[IntentBus] History cleared');
  }
  
  /**
   * 检查是否已初始化
   */
  isReady(): boolean {
    return this.isInitialized && this.cloudConnector.isConnected();
  }
}
