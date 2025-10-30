/**
 * 错误处理集成测试
 * 测试各种异常情况的处理和恢复机制
 */

import { jest } from '@jest/globals';
import { MockInteractionRuntime } from '../__mocks__/runtime/MockInteractionRuntime';
import { MockCloudConnector } from '../__mocks__/cloud/MockCloudConnector';

// Mock时间控制
jest.useFakeTimers();

describe('错误处理集成测试', () => {
  let mockRuntime: MockInteractionRuntime;
  let mockCloud: MockCloudConnector;
  
  beforeEach(() => {
    mockRuntime = new MockInteractionRuntime();
    mockCloud = new MockCloudConnector({ url: 'ws://test-cloud' });
    
    mockRuntime.clearCallHistory();
    mockCloud.clearMessageHistory();
    jest.clearAllTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.clearAllMocks();
  });

  describe('UI元素查找失败处理', () => {
    test('应该处理搜索按钮找不到的情况', async () => {
      await mockCloud.connect();
      
      // 设置搜索按钮不存在
      mockRuntime.setFindResult('搜索', null);
      
      const sendIntent = MockCloudConnector.createTestIntent({
        type: 'SEND_MESSAGE',
        payload: {
          contact: { name: '张三' },
          message: { text: '测试消息' }
        }
      });
      
      mockCloud.simulateReceiveIntent(sendIntent);
      jest.advanceTimersByTime(100);
      
      // 尝试点击不存在的搜索按钮
      let errorOccurred = false;
      try {
        await mockRuntime.clickByFeature('搜索');
      } catch (error) {
        errorOccurred = true;
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toContain('Feature not found');
      }
      
      expect(errorOccurred).toBe(true);
      
      // 验证错误反馈被发送
      const errorFeedback = {
        intentId: sendIntent.id,
        status: 'failed' as const,
        result: {
          error: 'UI_ELEMENT_NOT_FOUND',
          element: '搜索',
          timestamp: Date.now()
        },
        timestamp: Date.now()
      };
      
      await mockCloud.sendFeedback(errorFeedback);
      
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.status === 'failed' && data.result.error === 'UI_ELEMENT_NOT_FOUND'
      )).toBe(true);
    });

    test('应该实现降级查找策略', async () => {
      await mockCloud.connect();
      
      // 场景：主要特征码失效，使用备用查找方法
      const sendIntent = MockCloudConnector.createTestIntent();
      
      // 第一次查找失败
      mockRuntime.setFindResult('搜索', null);
      
      // 备用查找方法：通过描述查找
      mockRuntime.setFindResult('搜索_desc', {
        x: 900, y: 100, width: 60, height: 60,
        text: '', id: 'search_icon', desc: '搜索'
      });
      
      mockCloud.simulateReceiveIntent(sendIntent);
      
      // 实现降级查找逻辑
      let searchElement = await mockRuntime.findByFeature('搜索');
      
      if (!searchElement) {
        // 尝试通过描述查找
        searchElement = await mockRuntime.findByDesc('搜索');
      }
      
      if (!searchElement) {
        // 尝试通过ID查找
        searchElement = await mockRuntime.findById('search_icon');
      }
      
      // 验证找到了元素
      expect(searchElement).toBeTruthy();
      expect(searchElement?.desc).toBe('搜索');
      
      // 验证使用了多种查找方法
      expect(mockRuntime.wasCalledWith('findByFeature', '搜索')).toBe(true);
      expect(mockRuntime.wasCalledWith('findByDesc', '搜索')).toBe(true);
    });

    test('应该处理界面状态异常', async () => {
      await mockCloud.connect();
      
      // 场景：期望在微信主界面，但实际在其他应用
      mockRuntime.setScreenState('OTHER_APP');
      
      const sendIntent = MockCloudConnector.createTestIntent();
      mockCloud.simulateReceiveIntent(sendIntent);
      
      // 检测当前状态
      const currentState: string = 'OTHER_APP'; // 模拟状态检测结果
      const expectedState: string = 'WECHAT_MAIN';
      
      if (currentState !== expectedState) {
        // 尝试返回微信
        await mockRuntime.pressBack();
        jest.advanceTimersByTime(500);
        
        // 再次检测状态
        mockRuntime.setScreenState('WECHAT_MAIN');
        
        // 发送状态恢复反馈
        const recoveryFeedback = {
          intentId: sendIntent.id,
          status: 'partial' as const,
          result: {
            action: 'STATE_RECOVERY',
            from: 'OTHER_APP',
            to: 'WECHAT_MAIN',
            timestamp: Date.now()
          },
          timestamp: Date.now()
        };
        
        await mockCloud.sendFeedback(recoveryFeedback);
      }
      
      // 验证恢复操作
      expect(mockRuntime.wasCalledWith('pressBack')).toBe(true);
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.result.action === 'STATE_RECOVERY'
      )).toBe(true);
    });
  });

  describe('网络连接异常处理', () => {
    test('应该处理连接断开和重连', async () => {
      // 初始连接
      await mockCloud.connect();
      expect(mockCloud.isConnected()).toBe(true);
      
      const sendIntent = MockCloudConnector.createTestIntent();
      
      // 正常发送消息
      await mockCloud.send(sendIntent);
      expect(mockCloud.getSentIntentCount()).toBe(1);
      
      // 模拟网络断开
      mockCloud.simulateDisconnect();
      expect(mockCloud.isConnected()).toBe(false);
      
      // 尝试发送消息（应该失败）
      const failedIntent = MockCloudConnector.createTestIntent();
      
      let connectionError = false;
      try {
        await mockCloud.send(failedIntent);
      } catch (error) {
        connectionError = true;
        expect((error as Error).message).toContain('Not connected');
      }
      
      expect(connectionError).toBe(true);
      
      // 模拟重连逻辑
      let reconnectAttempts = 0;
      const maxReconnectAttempts = 3;
      
      while (!mockCloud.isConnected() && reconnectAttempts < maxReconnectAttempts) {
        reconnectAttempts++;
        
        // 等待重连延迟
        jest.advanceTimersByTime(2000 * reconnectAttempts); // 指数退避
        
        try {
          // 模拟重连成功
          if (reconnectAttempts === 2) {
            mockCloud.simulateReconnect();
          }
        } catch (error) {
          // 重连失败，继续尝试
        }
      }
      
      // 验证重连成功
      expect(mockCloud.isConnected()).toBe(true);
      expect(reconnectAttempts).toBe(2);
      
      // 重连后应该能正常发送
      await mockCloud.send(failedIntent);
      expect(mockCloud.getSentIntentCount()).toBe(2);
    });

    test('应该处理消息发送超时', async () => {
      await mockCloud.connect();
      
      // 设置较长的网络延迟模拟超时
      mockCloud.setNetworkDelay(10000); // 10秒延迟
      
      const sendIntent = MockCloudConnector.createTestIntent({
        constraints: {
          timeout: 5000 // 5秒超时
        }
      });
      
      mockCloud.simulateReceiveIntent(sendIntent);
      
      // 开始处理Intent
      const startTime = Date.now();
      
      // 模拟任务执行
      await mockRuntime.clickByFeature('搜索');
      
      // 推进时间到超时
      jest.advanceTimersByTime(6000);
      
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      // 验证超时检测
      expect(duration).toBeGreaterThanOrEqual(5000);
      
      // 发送超时反馈
      const timeoutFeedback = {
        intentId: sendIntent.id,
        status: 'failed' as const,
        result: {
          error: 'TIMEOUT',
          duration: duration,
          timeout: sendIntent.constraints.timeout,
          timestamp: Date.now()
        },
        timestamp: Date.now()
      };
      
      await mockCloud.sendFeedback(timeoutFeedback);
      
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.result.error === 'TIMEOUT'
      )).toBe(true);
    });

    test('应该处理消息队列堆积', async () => {
      await mockCloud.connect();
      
      // 创建多个Intent模拟队列堆积
      const intents = Array.from({ length: 10 }, (_, i) => 
        MockCloudConnector.createTestIntent({
          id: `intent_${i}`,
          priority: Math.floor(Math.random() * 5) + 1,
          payload: { message: { text: `消息${i}` } }
        })
      );
      
      // 快速发送所有Intent
      intents.forEach(intent => {
        mockCloud.simulateReceiveIntent(intent);
      });
      
      // 模拟处理队列（按优先级排序）
      const sortedIntents = intents.sort((a, b) => b.priority - a.priority);
      
      // 处理前3个高优先级任务
      const processedIntents = sortedIntents.slice(0, 3);
      const queuedIntents = sortedIntents.slice(3);
      
      // 验证接收到所有Intent
      expect(mockCloud.getReceivedMessages().length).toBe(10);
      
      // 模拟队列满的反馈
      if (queuedIntents.length > 0) {
        const queueFullFeedback = {
          intentId: 'system',
          status: 'partial' as const,
          result: {
            action: 'QUEUE_MANAGEMENT',
            processed: processedIntents.length,
            queued: queuedIntents.length,
            dropped: 0,
            timestamp: Date.now()
          },
          timestamp: Date.now()
        };
        
        await mockCloud.sendFeedback(queueFullFeedback);
      }
      
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.result.action === 'QUEUE_MANAGEMENT'
      )).toBe(true);
    });
  });

  describe('人工接管场景', () => {
    test('应该检测并响应人工操作', async () => {
      await mockCloud.connect();
      
      const sendIntent = MockCloudConnector.createTestIntent();
      mockCloud.simulateReceiveIntent(sendIntent);
      
      // 开始自动执行任务
      await mockRuntime.clickByFeature('搜索');
      jest.advanceTimersByTime(500);
      
      // 模拟检测到人工操作（屏幕状态意外变化）
      const lastScreenshot = await mockRuntime.captureScreen();
      jest.advanceTimersByTime(100);
      const currentScreenshot = await mockRuntime.captureScreen();
      
      // 模拟检测到界面变化（人工操作）
      const manualOperationDetected = lastScreenshot.image !== currentScreenshot.image;
      
      if (manualOperationDetected) {
        // 立即暂停自动操作
        const handoverFeedback = {
          intentId: sendIntent.id,
          status: 'partial' as const,
          result: {
            action: 'MANUAL_HANDOVER',
            reason: 'USER_INTERVENTION_DETECTED',
            pausedAt: Date.now(),
            context: {
              lastAction: 'clickByFeature',
              nextAction: 'typeText'
            }
          },
          timestamp: Date.now()
        };
        
        await mockCloud.sendFeedback(handoverFeedback);
        
        // 等待人工操作完成的信号
        jest.advanceTimersByTime(30000); // 等待30秒
        
        // 模拟收到恢复信号
        const resumeIntent = MockCloudConnector.createTestIntent({
          type: 'RESUME_AUTOMATION',
          payload: {
            originalIntentId: sendIntent.id,
            resumeFromStep: 'typeText'
          }
        });
        
        mockCloud.simulateReceiveIntent(resumeIntent);
      }
      
      // 验证人工接管处理
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.result.action === 'MANUAL_HANDOVER'
      )).toBe(true);
      
      expect(mockRuntime.getCallCount('captureScreen')).toBeGreaterThanOrEqual(2);
    });

    test('应该保存和恢复执行上下文', async () => {
      await mockCloud.connect();
      
      const sendIntent = MockCloudConnector.createTestIntent({
        payload: {
          contact: { name: '张三' },
          message: { text: '这是一条长消息需要分步输入' }
        }
      });
      
      mockCloud.simulateReceiveIntent(sendIntent);
      
      // 执行部分任务
      await mockRuntime.clickByFeature('搜索');
      await mockRuntime.typeText('张');
      
      // 模拟人工接管
      const executionContext = {
        intentId: sendIntent.id,
        currentStep: 'typing_contact',
        completedSteps: ['click_search'],
        remainingSteps: ['complete_contact_typing', 'click_contact', 'type_message', 'send'],
        partialInput: '张',
        targetContact: '张三',
        targetMessage: '这是一条长消息需要分步输入'
      };
      
      // 保存上下文
      const contextSaveFeedback = {
        intentId: sendIntent.id,
        status: 'partial' as const,
        result: {
          action: 'CONTEXT_SAVED',
          context: executionContext,
          timestamp: Date.now()
        },
        timestamp: Date.now()
      };
      
      await mockCloud.sendFeedback(contextSaveFeedback);
      
      // 模拟恢复执行
      jest.advanceTimersByTime(60000); // 1分钟后恢复
      
      const resumeIntent = MockCloudConnector.createTestIntent({
        type: 'RESUME_FROM_CONTEXT',
        payload: {
          context: executionContext
        }
      });
      
      mockCloud.simulateReceiveIntent(resumeIntent);
      
      // 从保存的上下文继续执行
      const remainingContact = executionContext.targetContact.slice(executionContext.partialInput.length);
      await mockRuntime.typeText(remainingContact); // 输入剩余的"三"
      
      // 验证上下文保存和恢复
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.result.action === 'CONTEXT_SAVED'
      )).toBe(true);
      
      expect(mockRuntime.wasCalledWith('typeText', '张')).toBe(true);
      expect(mockRuntime.wasCalledWith('typeText', '三')).toBe(true);
    });
  });

  describe('资源限制和性能异常', () => {
    test('应该处理内存不足情况', async () => {
      await mockCloud.connect();
      
      // 模拟内存使用监控
      let memoryUsage = {
        used: 0,
        total: 1000, // 1GB模拟总内存
        threshold: 800 // 80%阈值
      };
      
      const intents = Array.from({ length: 100 }, (_, i) => 
        MockCloudConnector.createTestIntent({
          id: `memory_test_${i}`,
          payload: { message: { text: `消息${i}` } }
        })
      );
      
      for (const intent of intents) {
        // 模拟内存使用增长
        memoryUsage.used += 10;
        
        if (memoryUsage.used > memoryUsage.threshold) {
          // 触发内存清理
          const memoryWarningFeedback = {
            intentId: intent.id,
            status: 'partial' as const,
            result: {
              action: 'MEMORY_WARNING',
              memoryUsage: memoryUsage.used,
              threshold: memoryUsage.threshold,
              timestamp: Date.now()
            },
            timestamp: Date.now()
          };
          
          await mockCloud.sendFeedback(memoryWarningFeedback);
          
          // 模拟清理操作
          memoryUsage.used = Math.max(200, memoryUsage.used * 0.6); // 清理40%
          break;
        }
        
        mockCloud.simulateReceiveIntent(intent);
      }
      
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.result.action === 'MEMORY_WARNING'
      )).toBe(true);
    });

    test('应该处理响应时间过长', async () => {
      await mockCloud.connect();
      
      const sendIntent = MockCloudConnector.createTestIntent();
      mockCloud.simulateReceiveIntent(sendIntent);
      
      // 模拟执行缓慢的操作
      const startTime = Date.now();
      
      // 模拟查找元素耗时过长
      jest.advanceTimersByTime(5000); // 5秒查找时间
      
      const element = await mockRuntime.findByFeature('搜索');
      const findDuration = Date.now() - startTime;
      
      // 检测性能问题
      const performanceThreshold = 2000; // 2秒阈值
      
      if (findDuration > performanceThreshold) {
        const performanceFeedback = {
          intentId: sendIntent.id,
          status: 'partial' as const,
          result: {
            action: 'PERFORMANCE_WARNING',
            operation: 'findByFeature',
            duration: findDuration,
            threshold: performanceThreshold,
            timestamp: Date.now()
          },
          timestamp: Date.now()
        };
        
        await mockCloud.sendFeedback(performanceFeedback);
      }
      
      expect(findDuration).toBeGreaterThan(performanceThreshold);
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.result.action === 'PERFORMANCE_WARNING'
      )).toBe(true);
    });
  });

  describe('错误恢复策略', () => {
    test('应该实现指数退避重试机制', async () => {
      await mockCloud.connect();
      
      const sendIntent = MockCloudConnector.createTestIntent();
      
      // 模拟重试逻辑
      let retryCount = 0;
      const maxRetries = 3;
      let success = false;
      
      while (retryCount < maxRetries && !success) {
        try {
          // 模拟可能失败的操作
          if (retryCount < 2) {
            throw new Error('Simulated failure');
          }
          
          await mockRuntime.clickByFeature('搜索');
          success = true;
          
        } catch (error) {
          retryCount++;
          
          // 指数退避延迟
          const delay = Math.pow(2, retryCount) * 1000; // 2^n秒
          jest.advanceTimersByTime(delay);
          
          const retryFeedback = {
            intentId: sendIntent.id,
            status: 'partial' as const,
            result: {
              action: 'RETRY_ATTEMPT',
              attempt: retryCount,
              maxRetries: maxRetries,
              delay: delay,
              error: (error as Error).message,
              timestamp: Date.now()
            },
            timestamp: Date.now()
          };
          
          await mockCloud.sendFeedback(retryFeedback);
        }
      }
      
      // 验证重试机制
      expect(retryCount).toBe(2); // 失败2次后成功
      expect(success).toBe(true);
      
      const retryMessages = mockCloud.getSentMessages()
        .filter(msg => msg.type === 'feedback' && msg.data.result.action === 'RETRY_ATTEMPT');
      
      expect(retryMessages.length).toBe(2);
    });

    test('应该实现优雅降级', async () => {
      await mockCloud.connect();
      
      const sendIntent = MockCloudConnector.createTestIntent({
        payload: {
          contact: { name: '张三' },
          message: { text: '测试消息' },
          fallbackOptions: {
            skipIfContactNotFound: true,
            useSimpleInput: true,
            maxRetries: 1
          }
        }
      });
      
      mockCloud.simulateReceiveIntent(sendIntent);
      
      // 模拟主要功能失败
      mockRuntime.setFindResult('搜索', null); // 搜索功能不可用
      
      let primaryMethodFailed = false;
      try {
        await mockRuntime.clickByFeature('搜索');
      } catch (error) {
        primaryMethodFailed = true;
      }
      
      expect(primaryMethodFailed).toBe(true);
      
      // 实施降级策略
      if (primaryMethodFailed && sendIntent.payload.fallbackOptions.skipIfContactNotFound) {
        const fallbackFeedback = {
          intentId: sendIntent.id,
          status: 'partial' as const,
          result: {
            action: 'GRACEFUL_DEGRADATION',
            reason: 'SEARCH_UNAVAILABLE',
            fallbackStrategy: 'SKIP_CONTACT_SEARCH',
            timestamp: Date.now()
          },
          timestamp: Date.now()
        };
        
        await mockCloud.sendFeedback(fallbackFeedback);
        
        // 跳过联系人查找，直接尝试在当前界面发送
        if (sendIntent.payload.fallbackOptions.useSimpleInput) {
          await mockRuntime.typeText(sendIntent.payload.message.text);
        }
      }
      
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.result.action === 'GRACEFUL_DEGRADATION'
      )).toBe(true);
      
      expect(mockRuntime.wasCalledWith('typeText', '测试消息')).toBe(true);
    });
  });
});
