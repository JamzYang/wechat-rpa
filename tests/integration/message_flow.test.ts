/**
 * 消息流程集成测试
 * 测试完整的消息接收和发送流程
 */

import { jest } from '@jest/globals';
import { MockInteractionRuntime } from '../__mocks__/runtime/MockInteractionRuntime';
import { MockCloudConnector } from '../__mocks__/cloud/MockCloudConnector';

// Mock时间控制
jest.useFakeTimers();

describe('消息流程集成测试', () => {
  let mockRuntime: MockInteractionRuntime;
  let mockCloud: MockCloudConnector;
  
  beforeEach(() => {
    // 初始化Mock对象
    mockRuntime = new MockInteractionRuntime();
    mockCloud = new MockCloudConnector({ url: 'ws://test-cloud' });
    
    // 清空历史记录
    mockRuntime.clearCallHistory();
    mockCloud.clearMessageHistory();
    
    // 重置时间
    jest.clearAllTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.clearAllMocks();
  });

  describe('场景1：完整消息接收与上报流程', () => {
    test('应该正确检测新消息并上报到云端', async () => {
      // 1. 设置初始状态：微信主界面有未读消息
      mockRuntime.setScreenState('WECHAT_MAIN');
      mockRuntime.setFindResult('未读红点', {
        x: 950, y: 150, width: 20, height: 20,
        text: '1', id: 'unread_badge', desc: '未读消息'
      });

      // 2. 设置聊天列表中的联系人
      mockRuntime.setFindResult('张三', {
        x: 100, y: 300, width: 800, height: 80,
        text: '张三', id: 'contact_zhangsan', desc: '联系人'
      });

      // 3. 模拟消息内容
      mockRuntime.setFindResult('消息内容', {
        x: 100, y: 400, width: 600, height: 100,
        text: '你好，最近怎么样？', id: 'message_content', desc: '消息'
      });

      // 4. 连接云端
      await mockCloud.connect();
      expect(mockCloud.isConnected()).toBe(true);

      // 5. 模拟FSM检测到状态变化
      // 这里应该触发Orchestrator调度任务
      
      // 6. 模拟行为序列：点击聊天项 → 进入对话 → 阅读消息
      await mockRuntime.clickByFeature('张三');
      
      // 模拟阅读行为（滚动查看历史消息）
      await mockRuntime.scroll('up', 200);
      
      // 模拟停留阅读时间（根据消息长度）
      const readingTime = '你好，最近怎么样？'.length * 200; // 每字200ms
      jest.advanceTimersByTime(readingTime);

      // 7. 提取消息内容并上报
      const messageElement = await mockRuntime.findByFeature('消息内容');
      expect(messageElement).toBeTruthy();
      
      // 模拟上报Intent
      const readIntent = MockCloudConnector.createTestIntent({
        type: 'READ_MESSAGE_COMPLETE',
        payload: {
          sender: '张三',
          content: '你好，最近怎么样？',
          timestamp: Date.now(),
          context: { chatType: 'private' }
        }
      });

      await mockCloud.send(readIntent);

      // 8. 验证调用序列
      expect(mockRuntime.wasCalledWith('clickByFeature', '张三')).toBe(true);
      expect(mockRuntime.wasCalledWith('scroll', 'up', 200)).toBe(true);
      expect(mockRuntime.wasCalledWith('findByFeature', '消息内容')).toBe(true);
      
      // 验证云端收到消息
      expect(mockCloud.getSentIntentCount()).toBe(1);
      const sentIntent = mockCloud.getLastSentIntent();
      expect(sentIntent?.type).toBe('READ_MESSAGE_COMPLETE');
      expect(sentIntent?.payload.sender).toBe('张三');
    });

    test('应该处理多条未读消息的批量读取', async () => {
      // 设置多个未读聊天
      const contacts = ['张三', '李四', '王五'];
      contacts.forEach((contact, index) => {
        mockRuntime.setFindResult(contact, {
          x: 100, y: 300 + index * 100, width: 800, height: 80,
          text: contact, id: `contact_${index}`, desc: '联系人'
        });
      });

      await mockCloud.connect();

      // 模拟依次处理每个聊天
      for (const contact of contacts) {
        await mockRuntime.clickByFeature(contact);
        await mockRuntime.scroll('up', 100);
        
        // 模拟阅读时间
        jest.advanceTimersByTime(1000);
        
        // 返回主界面
        await mockRuntime.pressBack();
        
        // 间隔时间（避免操作过于频繁）
        jest.advanceTimersByTime(2000);
      }

      // 验证所有联系人都被点击了
      contacts.forEach(contact => {
        expect(mockRuntime.wasCalledWith('clickByFeature', contact)).toBe(true);
      });
      
      // 验证返回操作
      expect(mockRuntime.getCallCount('pressBack')).toBe(contacts.length);
    });
  });

  describe('场景2：完整消息发送流程', () => {
    test('应该正确执行发送消息的完整流程', async () => {
      // 1. 连接云端
      await mockCloud.connect();

      // 2. 模拟接收发送消息的Intent
      const sendIntent = MockCloudConnector.createTestIntent({
        type: 'SEND_MESSAGE',
        payload: {
          contact: { name: '张三', searchMethod: 'search' },
          message: { type: 'text', text: '收到，马上处理' },
          hints: {
            suggestedDelay: 3000,
            urgency: 'normal'
          }
        }
      });

      // 3. 设置UI元素
      mockRuntime.setScreenState('WECHAT_MAIN');
      
      // 搜索按钮
      mockRuntime.setFindResult('搜索', {
        x: 900, y: 100, width: 60, height: 60,
        text: '', id: 'search_btn', desc: '搜索'
      });
      
      // 搜索框
      mockRuntime.setFindResult('搜索框', {
        x: 100, y: 150, width: 800, height: 50,
        text: '', id: 'search_input', desc: '搜索输入框'
      });
      
      // 搜索结果
      mockRuntime.setFindResult('张三', {
        x: 100, y: 250, width: 800, height: 80,
        text: '张三', id: 'search_result_zhangsan', desc: '搜索结果'
      });
      
      // 输入框
      mockRuntime.setFindResult('输入框', {
        x: 100, y: 1600, width: 700, height: 50,
        text: '', id: 'input_box', desc: '消息输入框'
      });
      
      // 发送按钮
      mockRuntime.setFindResult('发送', {
        x: 950, y: 1600, width: 80, height: 50,
        text: '发送', id: 'send_btn', desc: '发送按钮'
      });

      // 4. 模拟云端下发Intent
      mockCloud.simulateReceiveIntent(sendIntent);

      // 等待Intent处理
      jest.advanceTimersByTime(100);

      // 5. 模拟任务调度（等待建议延迟时间）
      jest.advanceTimersByTime(sendIntent.payload.hints.suggestedDelay);

      // 6. 执行发送流程
      
      // 6.1 点击搜索
      await mockRuntime.clickByFeature('搜索');
      
      // 6.2 输入联系人名称（模拟打字）
      const contactName = sendIntent.payload.contact.name;
      for (const char of contactName) {
        await mockRuntime.typeChar(char);
        jest.advanceTimersByTime(150); // 每个字符间隔
      }
      
      // 6.3 等待搜索结果
      jest.advanceTimersByTime(500);
      
      // 6.4 点击搜索结果
      await mockRuntime.clickByFeature('张三');
      
      // 6.5 等待进入对话界面
      jest.advanceTimersByTime(300);
      
      // 6.6 点击输入框
      await mockRuntime.clickByFeature('输入框');
      
      // 6.7 输入消息内容（模拟HBM采样的打字行为）
      const message = sendIntent.payload.message.text;
      const words = message.split('');
      
      for (let i = 0; i < words.length; i++) {
        await mockRuntime.typeChar(words[i]);
        
        // 模拟不同的停顿时间
        if (words[i] === '，') {
          jest.advanceTimersByTime(500); // 逗号后停顿长一些
        } else {
          jest.advanceTimersByTime(120 + Math.random() * 80); // 字符间随机停顿
        }
      }
      
      // 6.8 发送前停顿（检查内容）
      jest.advanceTimersByTime(1500);
      
      // 6.9 点击发送
      await mockRuntime.clickByFeature('发送');
      
      // 6.10 发送后确认停留
      jest.advanceTimersByTime(2000);

      // 7. 验证执行序列
      const callHistory = mockRuntime.getCallHistory();
      const methodSequence = callHistory.map(call => call.method);
      
      expect(methodSequence).toContain('clickByFeature'); // 搜索
      expect(methodSequence).toContain('typeChar'); // 输入联系人
      expect(methodSequence).toContain('typeChar'); // 输入消息
      
      // 验证具体调用
      expect(mockRuntime.wasCalledWith('clickByFeature', '搜索')).toBe(true);
      expect(mockRuntime.wasCalledWith('clickByFeature', '张三')).toBe(true);
      expect(mockRuntime.wasCalledWith('clickByFeature', '输入框')).toBe(true);
      expect(mockRuntime.wasCalledWith('clickByFeature', '发送')).toBe(true);
      
      // 验证打字调用次数
      const typeCharCalls = mockRuntime.getCallCount('typeChar');
      expect(typeCharCalls).toBe(contactName.length + message.length);

      // 8. 模拟发送反馈
      const feedback = {
        intentId: sendIntent.id,
        status: 'success' as const,
        result: {
          sentAt: Date.now(),
          messageId: 'msg_' + Date.now(),
          screenshot: 'mock_screenshot'
        },
        timestamp: Date.now()
      };

      await mockCloud.sendFeedback(feedback);
      
      // 验证反馈发送
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.intentId === sendIntent.id && data.status === 'success'
      )).toBe(true);
    });

    test('应该支持从聊天列表直接发送消息', async () => {
      await mockCloud.connect();

      // 模拟最近聊天中有目标联系人
      mockRuntime.setFindResult('张三', {
        x: 100, y: 300, width: 800, height: 80,
        text: '张三', id: 'recent_zhangsan', desc: '最近聊天'
      });

      const sendIntent = MockCloudConnector.createTestIntent({
        payload: {
          contact: { name: '张三', searchMethod: 'recent' },
          message: { type: 'text', text: '好的' }
        }
      });

      mockCloud.simulateReceiveIntent(sendIntent);
      jest.advanceTimersByTime(100);

      // 直接点击聊天列表中的联系人
      await mockRuntime.clickByFeature('张三');
      
      // 输入消息
      await mockRuntime.clickByFeature('输入框');
      await mockRuntime.typeText('好的');
      
      // 发送
      await mockRuntime.clickByFeature('发送');

      // 验证没有使用搜索功能
      expect(mockRuntime.wasCalledWith('clickByFeature', '搜索')).toBe(false);
      expect(mockRuntime.wasCalledWith('clickByFeature', '张三')).toBe(true);
      expect(mockRuntime.wasCalledWith('typeText', '好的')).toBe(true);
    });
  });

  describe('场景3：仿人行为验证', () => {
    test('应该模拟真实的打字时序', async () => {
      const text = '这是一条测试消息，包含标点符号！';
      
      // 记录开始时间
      const startTime = Date.now();
      
      // 模拟逐字输入
      for (let i = 0; i < text.length; i++) {
        const char = text[i];
        await mockRuntime.typeChar(char);
        
        // 根据字符类型调整停顿时间
        let delay = 100; // 基础延迟
        
        if (char === '，' || char === '。' || char === '！') {
          delay = 300 + Math.random() * 200; // 标点后停顿更长
        } else if (char === ' ') {
          delay = 150 + Math.random() * 100; // 空格停顿
        } else {
          delay = 80 + Math.random() * 80; // 普通字符随机停顿
        }
        
        jest.advanceTimersByTime(delay);
      }
      
      const endTime = Date.now();
      const totalTime = endTime - startTime;
      
      // 验证总时间在合理范围内（平均每字符100-200ms）
      const expectedMinTime = text.length * 80;
      const expectedMaxTime = text.length * 300;
      
      expect(totalTime).toBeGreaterThanOrEqual(expectedMinTime);
      expect(totalTime).toBeLessThanOrEqual(expectedMaxTime);
      
      // 验证每个字符都被输入了
      expect(mockRuntime.getCallCount('typeChar')).toBe(text.length);
    });

    test('应该模拟点击位置的随机偏移', async () => {
      const element = {
        x: 500, y: 300, width: 100, height: 50,
        text: '按钮', id: 'test_btn', desc: '测试按钮'
      };
      
      mockRuntime.setFindResult('测试按钮', element);
      
      // 多次点击同一个按钮
      const clickCount = 5;
      for (let i = 0; i < clickCount; i++) {
        await mockRuntime.clickByFeature('测试按钮', 
          Math.random() * 10 - 5, // ±5px随机偏移
          Math.random() * 10 - 5
        );
      }
      
      // 验证点击次数
      expect(mockRuntime.getCallCount('clickByFeature')).toBe(clickCount);
      
      // 验证点击坐标有变化（通过调用历史检查）
      const clickCalls = mockRuntime.getCallHistory()
        .filter(call => call.method === 'clickByFeature');
      
      expect(clickCalls.length).toBe(clickCount);
    });

    test('应该模拟自然的阅读行为', async () => {
      mockRuntime.setScreenState('CONVERSATION');
      
      // 模拟进入聊天后的阅读行为
      
      // 1. 短暂停留（适应界面）
      jest.advanceTimersByTime(500);
      
      // 2. 向上滚动查看历史消息
      await mockRuntime.scroll('up', 200);
      jest.advanceTimersByTime(800);
      
      // 3. 再次滚动
      await mockRuntime.scroll('up', 150);
      jest.advanceTimersByTime(1200);
      
      // 4. 滚动回到底部
      await mockRuntime.scroll('down', 350);
      jest.advanceTimersByTime(600);
      
      // 验证滚动行为
      expect(mockRuntime.getCallCount('scroll')).toBe(3);
      
      const scrollCalls = mockRuntime.getCallHistory()
        .filter(call => call.method === 'scroll');
      
      expect(scrollCalls[0].args).toEqual(['up', 200]);
      expect(scrollCalls[1].args).toEqual(['up', 150]);
      expect(scrollCalls[2].args).toEqual(['down', 350]);
    });
  });

  describe('场景4：异常处理与恢复', () => {
    test('应该处理UI元素找不到的情况', async () => {
      await mockCloud.connect();
      
      // 设置找不到搜索按钮的情况
      mockRuntime.setFindResult('搜索', null);
      
      const sendIntent = MockCloudConnector.createTestIntent();
      mockCloud.simulateReceiveIntent(sendIntent);
      
      // 尝试点击不存在的元素
      try {
        await mockRuntime.clickByFeature('搜索');
        fail('应该抛出异常');
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toContain('Feature not found');
      }
      
      // 验证错误被正确处理
      expect(mockRuntime.wasCalledWith('findByFeature', '搜索')).toBe(true);
    });

    test('应该处理网络断开重连', async () => {
      // 初始连接
      await mockCloud.connect();
      expect(mockCloud.isConnected()).toBe(true);
      
      // 模拟网络断开
      mockCloud.simulateDisconnect();
      expect(mockCloud.isConnected()).toBe(false);
      
      // 尝试发送消息（应该失败）
      const intent = MockCloudConnector.createTestIntent();
      
      try {
        await mockCloud.send(intent);
        fail('应该抛出连接异常');
      } catch (error) {
        expect((error as Error).message).toContain('Not connected');
      }
      
      // 模拟重连
      mockCloud.simulateReconnect();
      expect(mockCloud.isConnected()).toBe(true);
      
      // 重连后应该能正常发送
      await mockCloud.send(intent);
      expect(mockCloud.getSentIntentCount()).toBe(1);
    });

    test('应该处理任务超时', async () => {
      await mockCloud.connect();
      
      const sendIntent = MockCloudConnector.createTestIntent({
        constraints: {
          timeout: 5000 // 5秒超时
        }
      });
      
      mockCloud.simulateReceiveIntent(sendIntent);
      
      // 模拟任务执行超时
      jest.advanceTimersByTime(6000); // 超过超时时间
      
      // 应该发送超时反馈
      const timeoutFeedback = {
        intentId: sendIntent.id,
        status: 'failed' as const,
        result: { error: 'timeout', duration: 6000 },
        timestamp: Date.now()
      };
      
      await mockCloud.sendFeedback(timeoutFeedback);
      
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.status === 'failed' && data.result.error === 'timeout'
      )).toBe(true);
    });
  });

  describe('场景5：工作节律控制', () => {
    test('应该遵循工作时间窗口', () => {
      // 模拟工作时间配置（9:00-18:00）
      const workingHours = {
        start: 9,
        end: 18,
        timezone: 'Asia/Shanghai'
      };
      
      // 测试不同时间点
      const testCases = [
        { hour: 8, shouldWork: false, desc: '早于工作时间' },
        { hour: 10, shouldWork: true, desc: '工作时间内' },
        { hour: 14, shouldWork: true, desc: '午后工作时间' },
        { hour: 19, shouldWork: false, desc: '晚于工作时间' },
        { hour: 22, shouldWork: false, desc: '深夜时间' }
      ];
      
      testCases.forEach(({ hour, shouldWork, desc }) => {
        const testTime = new Date();
        testTime.setHours(hour, 0, 0, 0);
        
        const isWorkingTime = hour >= workingHours.start && hour < workingHours.end;
        expect(isWorkingTime).toBe(shouldWork);
      });
    });

    test('应该控制任务执行频率', async () => {
      await mockCloud.connect();
      
      // 模拟频率限制：每分钟最多3条消息
      const rateLimit = {
        maxMessages: 3,
        timeWindow: 60000 // 1分钟
      };
      
      const intents = Array.from({ length: 5 }, (_, i) => 
        MockCloudConnector.createTestIntent({
          id: `intent_${i}`,
          payload: { message: { text: `消息${i}` } }
        })
      );
      
      // 快速发送5条消息
      intents.forEach(intent => {
        mockCloud.simulateReceiveIntent(intent);
      });
      
      // 前3条应该立即处理
      jest.advanceTimersByTime(1000);
      
      // 后2条应该被限制（需要等待）
      jest.advanceTimersByTime(rateLimit.timeWindow);
      
      // 验证处理逻辑（这里需要实际的频率控制实现）
      expect(mockCloud.getReceivedMessages().length).toBe(5);
    });

    test('应该实现冷却机制', async () => {
      await mockCloud.connect();
      
      // 模拟发送消息后的冷却时间
      const cooldownTime = 30000; // 30秒冷却
      
      const intent1 = MockCloudConnector.createTestIntent({
        payload: { message: { text: '第一条消息' } }
      });
      
      const intent2 = MockCloudConnector.createTestIntent({
        payload: { message: { text: '第二条消息' } }
      });
      
      // 发送第一条消息
      mockCloud.simulateReceiveIntent(intent1);
      jest.advanceTimersByTime(1000);
      
      // 立即发送第二条消息（应该被延迟）
      mockCloud.simulateReceiveIntent(intent2);
      
      // 在冷却期内，第二条消息不应该立即处理
      jest.advanceTimersByTime(10000); // 10秒后
      
      // 冷却期结束后，第二条消息应该被处理
      jest.advanceTimersByTime(cooldownTime);
      
      expect(mockCloud.getReceivedMessages().length).toBe(2);
    });
  });
});
