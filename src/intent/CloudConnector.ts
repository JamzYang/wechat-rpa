/**
 * 云端连接器
 * 负责与云端大脑的通信
 * 支持 WebSocket 连接
 */

import { EventEmitter } from 'events';
import { Intent } from './types';

export interface CloudConfig {
  url: string;
  token?: string;
  timeout?: number;
  reconnect?: {
    enabled: boolean;
    maxAttempts: number;
    backoff: 'fixed' | 'exponential';
    baseDelay: number;
  };
}

export interface IntentFeedback {
  intentId: string;
  status: 'success' | 'failed' | 'partial';
  result: any;
  timestamp: number;
  duration?: number;
}

export interface IntentAck {
  intentId: string;
  status: string;
  timestamp: number;
}

interface CloudMessage {
  type: 'intent' | 'ack' | 'ping' | 'pong' | 'feedback';
  data: any;
  timestamp?: number;
}

/**
 * 云端连接器
 * 管理与云端大脑的WebSocket连接
 */
export class CloudConnector extends EventEmitter {
  private ws: any = null;  // WebSocket实例
  private config: CloudConfig;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 10;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private pingTimer: NodeJS.Timeout | null = null;
  private isConnecting: boolean = false;
  private messageQueue: CloudMessage[] = [];
  
  constructor(config: CloudConfig) {
    super();
    this.config = config;
    this.maxReconnectAttempts = config.reconnect?.maxAttempts || 10;
  }
  
  /**
   * 连接到云端
   */
  async connect(): Promise<void> {
    if (this.isConnecting || this.isConnected()) {
      return;
    }
    
    this.isConnecting = true;
    console.log(`[CloudConnector] Connecting to ${this.config.url}...`);
    
    return new Promise((resolve, reject) => {
      try {
        // 动态导入ws模块（避免在测试环境中出错）
        const WebSocket = require('ws');
        
        const wsOptions: any = {};
        if (this.config.token) {
          wsOptions.headers = {
            'Authorization': `Bearer ${this.config.token}`
          };
        }
        
        this.ws = new WebSocket(this.config.url, wsOptions);
        
        // 连接成功
        this.ws.onopen = () => {
          console.log('[CloudConnector] Connected successfully');
          this.isConnecting = false;
          this.reconnectAttempts = 0;
          this.startHeartbeat();
          this.processMessageQueue();
          this.emit('connected');
          resolve();
        };
        
        // 接收消息
        this.ws.onmessage = (event: any) => {
          this.handleMessage(event.data);
        };
        
        // 连接错误
        this.ws.onerror = (error: any) => {
          console.error('[CloudConnector] Connection error:', error);
          this.isConnecting = false;
          this.emit('error', error);
          reject(error);
        };
        
        // 连接关闭
        this.ws.onclose = (event: any) => {
          console.warn(`[CloudConnector] Connection closed: ${event.code} ${event.reason}`);
          this.isConnecting = false;
          this.stopHeartbeat();
          this.emit('disconnect', event);
          
          // 自动重连
          if (this.config.reconnect?.enabled !== false) {
            this.scheduleReconnect();
          }
        };
        
        // 连接超时
        if (this.config.timeout) {
          setTimeout(() => {
            if (this.isConnecting) {
              this.ws?.close();
              reject(new Error('Connection timeout'));
            }
          }, this.config.timeout);
        }
        
      } catch (error) {
        this.isConnecting = false;
        console.error('[CloudConnector] Failed to create WebSocket:', error);
        reject(error);
      }
    });
  }
  
  /**
   * 处理云端消息
   */
  private handleMessage(data: string): void {
    try {
      const message: CloudMessage = JSON.parse(data);
      
      switch (message.type) {
        case 'intent':
          console.log(`[CloudConnector] Received intent: ${message.data.type}`);
          this.emit('intent', message.data as Intent);
          break;
        
        case 'ack':
          this.emit('ack', message.data);
          break;
        
        case 'ping':
          // 回复pong
          this.sendMessage({ type: 'pong', data: {} });
          break;
        
        case 'pong':
          // 心跳响应，不需要处理
          break;
        
        default:
          console.warn(`[CloudConnector] Unknown message type: ${message.type}`);
      }
      
    } catch (error) {
      console.error('[CloudConnector] Failed to parse message:', error);
    }
  }
  
  /**
   * 发送Intent到云端
   */
  async send(intent: Intent): Promise<void> {
    const message: CloudMessage = {
      type: 'intent',
      data: intent,
      timestamp: Date.now(),
    };
    
    await this.sendMessage(message);
  }
  
  /**
   * 发送反馈
   */
  async sendFeedback(feedback: IntentFeedback): Promise<void> {
    const message: CloudMessage = {
      type: 'feedback',
      data: feedback,
      timestamp: Date.now(),
    };
    
    await this.sendMessage(message);
  }
  
  /**
   * 发送ACK
   */
  async sendAck(ack: IntentAck): Promise<void> {
    const message: CloudMessage = {
      type: 'ack',
      data: ack,
      timestamp: Date.now(),
    };
    
    await this.sendMessage(message);
  }
  
  /**
   * 发送消息（内部方法）
   */
  private async sendMessage(message: CloudMessage): Promise<void> {
    if (!this.isConnected()) {
      // 连接断开时，将消息加入队列
      this.messageQueue.push(message);
      console.warn('[CloudConnector] Connection lost, message queued');
      return;
    }
    
    try {
      const data = JSON.stringify(message);
      this.ws.send(data);
    } catch (error) {
      console.error('[CloudConnector] Failed to send message:', error);
      throw error;
    }
  }
  
  /**
   * 检查连接状态
   */
  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === 1; // WebSocket.OPEN
  }
  
  /**
   * 断开连接
   */
  disconnect(): void {
    console.log('[CloudConnector] Disconnecting...');
    
    // 停止重连
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    
    // 停止心跳
    this.stopHeartbeat();
    
    // 关闭连接
    if (this.ws) {
      this.ws.close(1000, 'Normal closure');
      this.ws = null;
    }
    
    this.emit('disconnected');
  }
  
  /**
   * 开始心跳检测
   */
  private startHeartbeat(): void {
    this.stopHeartbeat(); // 先停止之前的心跳
    
    this.pingTimer = setInterval(() => {
      if (this.isConnected()) {
        this.sendMessage({ type: 'ping', data: {} });
      }
    }, 30000); // 每30秒发送一次心跳
  }
  
  /**
   * 停止心跳检测
   */
  private stopHeartbeat(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }
  
  /**
   * 安排重连
   */
  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('[CloudConnector] Max reconnect attempts reached');
      this.emit('reconnect-failed');
      return;
    }
    
    this.reconnectAttempts++;
    
    // 计算重连延迟
    let delay: number;
    const baseDelay = this.config.reconnect?.baseDelay || 1000;
    
    switch (this.config.reconnect?.backoff) {
      case 'exponential':
        delay = Math.min(baseDelay * Math.pow(2, this.reconnectAttempts - 1), 30000);
        break;
      case 'fixed':
        delay = baseDelay;
        break;
      default:
        delay = baseDelay * this.reconnectAttempts;
    }
    
    console.log(`[CloudConnector] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);
    
    this.reconnectTimer = setTimeout(async () => {
      try {
        await this.connect();
        this.emit('reconnected');
      } catch (error) {
        console.error('[CloudConnector] Reconnect failed:', error);
        // 继续尝试重连
        this.scheduleReconnect();
      }
    }, delay);
  }
  
  /**
   * 处理消息队列
   */
  private processMessageQueue(): void {
    console.log(`[CloudConnector] Processing ${this.messageQueue.length} queued messages`);
    
    while (this.messageQueue.length > 0 && this.isConnected()) {
      const message = this.messageQueue.shift();
      if (message) {
        this.sendMessage(message).catch(error => {
          console.error('[CloudConnector] Failed to send queued message:', error);
        });
      }
    }
  }
  
  /**
   * 获取连接统计信息
   */
  getStats(): {
    connected: boolean;
    reconnectAttempts: number;
    queuedMessages: number;
  } {
    return {
      connected: this.isConnected(),
      reconnectAttempts: this.reconnectAttempts,
      queuedMessages: this.messageQueue.length,
    };
  }
}
