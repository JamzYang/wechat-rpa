/**
 * IntentBus 单元测试
 */

import { IntentBus } from '../../../src/intent/IntentBus';
import { MockCloudConnector } from '../../__mocks__/cloud/MockCloudConnector';
import { Intent, IntentType, Priority, generateIntentId, generateTraceId } from '../../../src/intent/types';

describe('IntentBus', () => {
  let intentBus: IntentBus;
  let mockCloudConnector: MockCloudConnector;

  beforeEach(() => {
    mockCloudConnector = new MockCloudConnector({
      url: 'ws://test.example.com',
    });
    
    intentBus = new IntentBus(mockCloudConnector as any, {
      historyLimit: 100,
      heartbeatInterval: 30000,
      enableTracing: true,
    });
  });

  afterEach(() => {
    intentBus.removeAllListeners();
  });

  describe('初始化', () => {
    test('应该正确初始化', async () => {
      await intentBus.init();
      expect(intentBus.isReady()).toBe(true);
    });

    test('重复初始化应该被忽略', async () => {
      await intentBus.init();
      await intentBus.init(); // 第二次调用应该被忽略
      expect(intentBus.isReady()).toBe(true);
    });
  });

  describe('上行Intent处理', () => {
    beforeEach(async () => {
      await intentBus.init();
    });

    test('应该能发送上行Intent', async () => {
      const intent: Intent = createTestIntent();
      
      await intentBus.sendUpstreamIntent(intent);
      
      expect(mockCloudConnector.hasSentMessage('intent')).toBe(true);
      expect(mockCloudConnector.getLastSentIntent()?.id).toBe(intent.id);
    });

    test('发送无效Intent应该抛出错误', async () => {
      const invalidIntent = {
        id: '',
        type: 'INVALID_TYPE',
        payload: {},
      } as any;

      await expect(intentBus.sendUpstreamIntent(invalidIntent)).rejects.toThrow();
    });

    test('应该记录Intent历史', async () => {
      const intent: Intent = createTestIntent();
      
      await intentBus.sendUpstreamIntent(intent);
      
      const history = intentBus.getIntentHistory(10);
      expect(history).toHaveLength(1);
      expect(history[0].intent.id).toBe(intent.id);
      expect(history[0].direction).toBe('upstream');
    });
  });

  describe('下行Intent处理', () => {
    beforeEach(async () => {
      await intentBus.init();
    });

    test('应该能接收下行Intent', (done) => {
      const intent: Intent = createTestIntent();
      
      intentBus.on('intent-received', (receivedIntent: Intent) => {
        expect(receivedIntent.id).toBe(intent.id);
        expect(receivedIntent.type).toBe(intent.type);
        done();
      });
      
      mockCloudConnector.simulateReceiveIntent(intent);
    });

    test('接收无效Intent应该发送失败反馈', async () => {
      const invalidIntent = {
        id: 'test_123',
        type: '',
        payload: {},
      } as any;
      
      mockCloudConnector.simulateReceiveIntent(invalidIntent);
      
      // 等待处理完成
      await new Promise(resolve => setTimeout(resolve, 100));
      
      expect(mockCloudConnector.hasSentMessage('feedback', 
        (data) => data.status === 'failed'
      )).toBe(true);
    });
  });

  describe('状态同步', () => {
    beforeEach(async () => {
      await intentBus.init();
    });

    test('应该能同步状态', async () => {
      const testState = { test: 'data' };
      
      await intentBus.syncState(testState);
      
      expect(mockCloudConnector.hasSentMessage('intent', 
        (data) => data.type === IntentType.SYNC_STATE
      )).toBe(true);
    });
  });

  describe('反馈处理', () => {
    beforeEach(async () => {
      await intentBus.init();
    });

    test('应该能发送执行反馈', async () => {
      const intentId = 'test_intent_123';
      const result = { success: true, data: 'test' };
      
      await intentBus.sendFeedback(intentId, 'success', result, 1000);
      
      expect(mockCloudConnector.hasSentMessage('feedback')).toBe(true);
      
      const sentFeedback = mockCloudConnector.getSentMessages()
        .find(msg => msg.type === 'feedback')?.data;
      
      expect(sentFeedback.intentId).toBe(intentId);
      expect(sentFeedback.status).toBe('success');
      expect(sentFeedback.result).toEqual(result);
      expect(sentFeedback.duration).toBe(1000);
    });
  });

  describe('统计信息', () => {
    beforeEach(async () => {
      await intentBus.init();
    });

    test('应该正确统计Intent数量', async () => {
      // 发送几个上行Intent
      await intentBus.sendUpstreamIntent(createTestIntent());
      await intentBus.sendUpstreamIntent(createTestIntent());
      
      // 模拟接收下行Intent
      mockCloudConnector.simulateReceiveIntent(createTestIntent());
      
      // 等待处理完成
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const stats = intentBus.getStats();
      expect(stats.upstreamCount).toBe(2);
      expect(stats.downstreamCount).toBe(1);
    });
  });

  describe('云端连接处理', () => {
    test('应该处理云端断开连接', (done) => {
      intentBus.on('cloud-disconnected', () => {
        done();
      });
      
      mockCloudConnector.simulateDisconnect();
    });

    test('应该处理云端重连', (done) => {
      // 设置较短的超时时间
      const timeout = setTimeout(() => {
        done(new Error('Test timeout'));
      }, 5000);

      intentBus.on('cloud-reconnected', () => {
        clearTimeout(timeout);
        done();
      });
      
      // 先断开再重连
      mockCloudConnector.simulateDisconnect();
      setTimeout(() => {
        mockCloudConnector.simulateReconnect();
      }, 100);
    });
  });

  describe('历史记录管理', () => {
    beforeEach(async () => {
      await intentBus.init();
    });

    test('应该限制历史记录数量', async () => {
      // 创建一个历史限制很小的IntentBus
      const smallIntentBus = new IntentBus(mockCloudConnector as any, {
        historyLimit: 2,
        heartbeatInterval: 30000,
        enableTracing: true,
      });
      
      await smallIntentBus.init();
      
      // 发送3个Intent
      await smallIntentBus.sendUpstreamIntent(createTestIntent());
      await smallIntentBus.sendUpstreamIntent(createTestIntent());
      await smallIntentBus.sendUpstreamIntent(createTestIntent());
      
      const history = smallIntentBus.getIntentHistory();
      expect(history.length).toBeLessThanOrEqual(2);
    });

    test('应该能清理历史记录', async () => {
      await intentBus.sendUpstreamIntent(createTestIntent());
      
      intentBus.clearHistory();
      
      const history = intentBus.getIntentHistory();
      expect(history).toHaveLength(0);
    });
  });
});

// 测试工具函数
function createTestIntent(overrides: Partial<Intent> = {}): Intent {
  return {
    id: generateIntentId(),
    type: IntentType.SEND_MESSAGE,
    payload: {
      contact: { name: '测试联系人' },
      message: { type: 'text', text: '测试消息' },
    },
    priority: Priority.NORMAL,
    constraints: {},
    metadata: {
      timestamp: Date.now(),
      source: 'local',
      traceId: generateTraceId(),
    },
    ...overrides,
  };
}
