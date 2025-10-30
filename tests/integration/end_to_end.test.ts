/**
 * 端到端集成测试
 * 测试完整的业务流程和系统集成
 */

import { jest } from '@jest/globals';
import { MockInteractionRuntime } from '../__mocks__/runtime/MockInteractionRuntime';
import { MockCloudConnector } from '../__mocks__/cloud/MockCloudConnector';

// Mock时间控制
jest.useFakeTimers();

describe('端到端集成测试', () => {
  let mockRuntime: MockInteractionRuntime;
  let mockCloud: MockCloudConnector;
  
  beforeEach(() => {
    mockRuntime = new MockInteractionRuntime();
    mockCloud = new MockCloudConnector({ url: 'ws://test-cloud' });
    
    mockRuntime.clearCallHistory();
    mockCloud.clearMessageHistory();
    jest.clearAllTimers();
    
    // 设置完整的UI环境
    setupCompleteUIEnvironment();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.clearAllMocks();
  });

  /**
   * 设置完整的UI测试环境
   */
  function setupCompleteUIEnvironment() {
    // 微信主界面元素
    mockRuntime.setFindResult('搜索', {
      x: 900, y: 100, width: 60, height: 60,
      text: '', id: 'search_btn', desc: '搜索'
    });
    
    mockRuntime.setFindResult('朋友圈', {
      x: 100, y: 1800, width: 200, height: 60,
      text: '朋友圈', id: 'moments', desc: '朋友圈'
    });
    
    // 搜索相关元素
    mockRuntime.setFindResult('搜索框', {
      x: 100, y: 150, width: 800, height: 50,
      text: '', id: 'search_input', desc: '搜索输入框'
    });
    
    // 对话界面元素
    mockRuntime.setFindResult('输入框', {
      x: 100, y: 1600, width: 700, height: 50,
      text: '', id: 'input_box', desc: '消息输入框'
    });
    
    mockRuntime.setFindResult('发送', {
      x: 950, y: 1600, width: 80, height: 50,
      text: '发送', id: 'send_btn', desc: '发送按钮'
    });
    
    // 联系人列表
    const contacts = ['张三', '李四', '王五', '赵六'];
    contacts.forEach((contact, index) => {
      mockRuntime.setFindResult(contact, {
        x: 100, y: 300 + index * 100, width: 800, height: 80,
        text: contact, id: `contact_${contact}`, desc: '联系人'
      });
      
      // 搜索结果
      mockRuntime.setFindResult(`搜索结果_${contact}`, {
        x: 100, y: 250 + index * 80, width: 800, height: 80,
        text: contact, id: `search_result_${contact}`, desc: '搜索结果'
      });
    });
  }

  describe('完整消息处理流程', () => {
    test('应该完成从接收到回复的完整流程', async () => {
      // 1. 系统初始化
      await mockCloud.connect();
      expect(mockCloud.isConnected()).toBe(true);
      
      mockRuntime.setScreenState('WECHAT_MAIN');
      
      // 2. 模拟收到新消息
      mockRuntime.setFindResult('未读红点', {
        x: 950, y: 150, width: 20, height: 20,
        text: '1', id: 'unread_badge', desc: '未读消息'
      });
      
      // 3. 检测并处理未读消息
      const unreadBadge = await mockRuntime.findByFeature('未读红点');
      expect(unreadBadge).toBeTruthy();
      
      // 4. 点击进入聊天
      await mockRuntime.clickByFeature('张三');
      jest.advanceTimersByTime(500);
      
      // 5. 模拟阅读行为
      mockRuntime.setScreenState('CONVERSATION');
      
      // 向上滚动查看历史
      await mockRuntime.scroll('up', 200);
      jest.advanceTimersByTime(1000);
      
      // 滚动回底部
      await mockRuntime.scroll('down', 200);
      jest.advanceTimersByTime(800);
      
      // 6. 提取消息内容
      mockRuntime.setFindResult('新消息', {
        x: 100, y: 400, width: 600, height: 100,
        text: '你好，请问项目进度如何？', id: 'new_message', desc: '新消息'
      });
      
      const messageElement = await mockRuntime.findByFeature('新消息');
      expect(messageElement).toBeTruthy();
      
      // 7. 上报消息到云端
      const readIntent = MockCloudConnector.createTestIntent({
        type: 'READ_MESSAGE_COMPLETE',
        payload: {
          sender: '张三',
          content: '你好，请问项目进度如何？',
          timestamp: Date.now(),
          context: {
            chatType: 'private',
            messageId: 'msg_' + Date.now()
          }
        }
      });
      
      await mockCloud.send(readIntent);
      
      // 8. 云端处理并返回回复指令
      jest.advanceTimersByTime(2000); // 云端处理时间
      
      const replyIntent = MockCloudConnector.createTestIntent({
        type: 'SEND_MESSAGE',
        payload: {
          contact: { name: '张三', searchMethod: 'current' },
          message: { 
            type: 'text', 
            text: '项目进展顺利，预计下周完成第一阶段开发。' 
          },
          hints: {
            suggestedDelay: 3000,
            urgency: 'normal',
            replyToMessageId: 'msg_' + Date.now()
          }
        }
      });
      
      mockCloud.simulateReceiveIntent(replyIntent);
      
      // 9. 处理回复指令（思考时间）
      jest.advanceTimersByTime(replyIntent.payload.hints.suggestedDelay);
      
      // 10. 执行回复
      await mockRuntime.clickByFeature('输入框');
      jest.advanceTimersByTime(200);
      
      // 模拟打字过程
      const replyText = replyIntent.payload.message.text;
      const words = replyText.split('');
      
      for (let i = 0; i < words.length; i++) {
        await mockRuntime.typeChar(words[i]);
        
        // 模拟自然的打字节奏
        let delay = 100;
        if (words[i] === '，' || words[i] === '。') {
          delay = 300 + Math.random() * 200;
        } else if (words[i] === ' ') {
          delay = 150;
        } else {
          delay = 80 + Math.random() * 60;
        }
        
        jest.advanceTimersByTime(delay);
      }
      
      // 发送前检查停顿
      jest.advanceTimersByTime(1500);
      
      // 11. 发送消息
      await mockRuntime.clickByFeature('发送');
      jest.advanceTimersByTime(2000);
      
      // 12. 发送成功反馈
      const successFeedback = {
        intentId: replyIntent.id,
        status: 'success' as const,
        result: {
          sentAt: Date.now(),
          messageId: 'sent_msg_' + Date.now(),
          content: replyText,
          recipient: '张三'
        },
        timestamp: Date.now()
      };
      
      await mockCloud.sendFeedback(successFeedback);
      
      // 验证完整流程
      expect(mockRuntime.wasCalledWith('clickByFeature', '张三')).toBe(true);
      expect(mockRuntime.getCallCount('scroll')).toBe(2);
      expect(mockRuntime.wasCalledWith('findByFeature', '新消息')).toBe(true);
      expect(mockCloud.getSentIntentCount()).toBe(1); // READ_MESSAGE_COMPLETE
      expect(mockRuntime.wasCalledWith('clickByFeature', '输入框')).toBe(true);
      expect(mockRuntime.getCallCount('typeChar')).toBe(replyText.length);
      expect(mockRuntime.wasCalledWith('clickByFeature', '发送')).toBe(true);
      expect(mockCloud.hasSentMessage('feedback', 
        (data) => data.status === 'success'
      )).toBe(true);
    });

    test('应该处理多轮对话场景', async () => {
      await mockCloud.connect();
      mockRuntime.setScreenState('CONVERSATION');
      
      // 模拟多轮对话
      const conversations = [
        {
          received: '你好，在吗？',
          reply: '在的，有什么事吗？'
        },
        {
          received: '想咨询一下项目的事情',
          reply: '好的，你想了解哪方面？'
        },
        {
          received: '主要是时间安排',
          reply: '我们计划下周开始，大概需要两周时间完成。'
        }
      ];
      
      for (let i = 0; i < conversations.length; i++) {
        const conv = conversations[i];
        
        // 接收消息
        mockRuntime.setFindResult(`消息${i}`, {
          x: 100, y: 400 + i * 100, width: 600, height: 80,
          text: conv.received, id: `msg_${i}`, desc: '消息'
        });
        
        const messageElement = await mockRuntime.findByFeature(`消息${i}`);
        expect(messageElement?.text).toBe(conv.received);
        
        // 上报消息
        const readIntent = MockCloudConnector.createTestIntent({
          type: 'READ_MESSAGE_COMPLETE',
          payload: {
            sender: '张三',
            content: conv.received,
            conversationId: 'conv_zhangsan',
            messageIndex: i
          }
        });
        
        await mockCloud.send(readIntent);
        
        // 云端回复
        jest.advanceTimersByTime(1000 + Math.random() * 2000);
        
        const replyIntent = MockCloudConnector.createTestIntent({
          type: 'SEND_MESSAGE',
          payload: {
            contact: { name: '张三', searchMethod: 'current' },
            message: { text: conv.reply },
            conversationContext: {
              conversationId: 'conv_zhangsan',
              messageIndex: i,
              isFollowUp: i > 0
            }
          }
        });
        
        mockCloud.simulateReceiveIntent(replyIntent);
        
        // 执行回复
        await mockRuntime.clickByFeature('输入框');
        await mockRuntime.typeText(conv.reply);
        await mockRuntime.clickByFeature('发送');
        
        // 间隔时间
        jest.advanceTimersByTime(2000);
      }
      
      // 验证多轮对话
      expect(mockCloud.getSentIntentCount()).toBe(conversations.length);
      expect(mockRuntime.getCallCount('typeText')).toBe(conversations.length);
      
      // 验证对话内容
      const typeTextCalls = mockRuntime.getCallHistory()
        .filter(call => call.method === 'typeText');
      
      conversations.forEach((conv, index) => {
        expect(typeTextCalls[index].args[0]).toBe(conv.reply);
      });
    });
  });

  describe('工作节律和行为模式', () => {
    test('应该遵循完整的工作时间表', async () => {
      await mockCloud.connect();
      
      // 模拟一天的工作时间表
      const workSchedule = [
        { time: '09:00', active: true, desc: '工作开始' },
        { time: '12:00', active: false, desc: '午休时间' },
        { time: '13:30', active: true, desc: '下午工作' },
        { time: '18:00', active: false, desc: '下班时间' },
        { time: '22:00', active: false, desc: '休息时间' }
      ];
      
      for (const schedule of workSchedule) {
        // 设置时间
        const testTime = new Date();
        const [hour, minute] = schedule.time.split(':').map(Number);
        testTime.setHours(hour, minute, 0, 0);
        
        // 模拟收到消息
        const testIntent = MockCloudConnector.createTestIntent({
          payload: {
            contact: { name: '工作联系人' },
            message: { text: `${schedule.time} 的测试消息` }
          }
        });
        
        mockCloud.simulateReceiveIntent(testIntent);
        
        if (schedule.active) {
          // 工作时间：正常处理
          jest.advanceTimersByTime(1000); // 正常响应时间
          
          await mockRuntime.clickByFeature('搜索');
          await mockRuntime.typeText('工作联系人');
          
          const workingFeedback = {
            intentId: testIntent.id,
            status: 'success' as const,
            result: {
              processedAt: testTime.getTime(),
              workingHours: true,
              responseTime: 1000
            },
            timestamp: Date.now()
          };
          
          await mockCloud.sendFeedback(workingFeedback);
          
        } else {
          // 非工作时间：延迟处理或不处理
          const delayedFeedback = {
            intentId: testIntent.id,
            status: 'partial' as const,
            result: {
              action: 'DELAYED_PROCESSING',
              reason: 'NON_WORKING_HOURS',
              scheduledFor: testTime.getTime() + 8 * 3600 * 1000, // 8小时后
              currentTime: testTime.getTime()
            },
            timestamp: Date.now()
          };
          
          await mockCloud.sendFeedback(delayedFeedback);
        }
        
        mockRuntime.clearCallHistory();
      }
      
      // 验证工作时间遵循
      const feedbacks = mockCloud.getSentMessages()
        .filter(msg => msg.type === 'feedback');
      
      const workingHoursFeedbacks = feedbacks.filter(msg => 
        msg.data.result.workingHours === true
      );
      
      const delayedFeedbacks = feedbacks.filter(msg => 
        msg.data.result.action === 'DELAYED_PROCESSING'
      );
      
      expect(workingHoursFeedbacks.length).toBe(2); // 9:00 和 13:30
      expect(delayedFeedbacks.length).toBe(3); // 12:00, 18:00, 22:00
    });

    test('应该展现自然的浏览行为', async () => {
      await mockCloud.connect();
      mockRuntime.setScreenState('WECHAT_MAIN');
      
      // 模拟空闲时的自然浏览行为
      const browsingSequence = [
        // 1. 查看聊天列表
        { action: 'scroll', direction: 'down', distance: 200, delay: 1500 },
        { action: 'scroll', direction: 'up', distance: 100, delay: 1000 },
        
        // 2. 偶尔点击朋友圈
        { action: 'click', target: '朋友圈', delay: 2000 },
        { action: 'scroll', direction: 'down', distance: 300, delay: 2500 },
        { action: 'scroll', direction: 'down', distance: 250, delay: 2000 },
        { action: 'back', delay: 1000 },
        
        // 3. 回到主界面继续浏览
        { action: 'scroll', direction: 'down', distance: 150, delay: 1200 },
        
        // 4. 随机点击一个聊天（但不发消息）
        { action: 'click', target: '李四', delay: 800 },
        { action: 'scroll', direction: 'up', distance: 100, delay: 1500 },
        { action: 'back', delay: 500 }
      ];
      
      // 执行浏览序列
      for (const step of browsingSequence) {
        switch (step.action) {
          case 'scroll':
            if (step.direction && step.distance) {
              await mockRuntime.scroll(step.direction as 'up' | 'down', step.distance);
            }
            break;
            
          case 'click':
            if (step.target) {
              await mockRuntime.clickByFeature(step.target);
            }
            break;
            
          case 'back':
            await mockRuntime.pressBack();
            break;
        }
        
        jest.advanceTimersByTime(step.delay);
      }
      
      // 验证自然浏览行为
      expect(mockRuntime.getCallCount('scroll')).toBe(7);
      expect(mockRuntime.wasCalledWith('clickByFeature', '朋友圈')).toBe(true);
      expect(mockRuntime.wasCalledWith('clickByFeature', '李四')).toBe(true);
      expect(mockRuntime.getCallCount('pressBack')).toBe(2);
      
      // 验证没有发送任何消息（纯浏览行为）
      expect(mockRuntime.getCallCount('typeText')).toBe(0);
      expect(mockRuntime.wasCalledWith('clickByFeature', '发送')).toBe(false);
    });
  });

  describe('复杂场景集成', () => {
    test('应该处理高并发消息场景', async () => {
      await mockCloud.connect();
      
      // 模拟同时收到多个联系人的消息
      const concurrentMessages = [
        { sender: '张三', message: '紧急：需要立即处理', priority: 5 },
        { sender: '李四', message: '普通消息', priority: 2 },
        { sender: '王五', message: '重要：明天的会议', priority: 4 },
        { sender: '赵六', message: '随便聊聊', priority: 1 },
        { sender: '钱七', message: '工作汇报', priority: 3 }
      ];
      
      // 快速发送所有消息
      const intents = concurrentMessages.map(msg => 
        MockCloudConnector.createTestIntent({
          type: 'READ_MESSAGE_COMPLETE',
          payload: {
            sender: msg.sender,
            content: msg.message,
            priority: msg.priority
          }
        })
      );
      
      intents.forEach(intent => {
        mockCloud.simulateReceiveIntent(intent);
      });
      
      // 按优先级处理消息
      const sortedMessages = concurrentMessages.sort((a, b) => b.priority - a.priority);
      
      for (const msg of sortedMessages) {
        // 点击对应联系人
        await mockRuntime.clickByFeature(msg.sender);
        jest.advanceTimersByTime(300);
        
        // 阅读消息
        await mockRuntime.scroll('up', 100);
        jest.advanceTimersByTime(1000);
        
        // 根据优先级决定是否立即回复
        if (msg.priority >= 4) {
          // 高优先级消息立即回复
          await mockRuntime.clickByFeature('输入框');
          await mockRuntime.typeText('收到，正在处理');
          await mockRuntime.clickByFeature('发送');
          jest.advanceTimersByTime(1000);
        }
        
        // 返回主界面
        await mockRuntime.pressBack();
        jest.advanceTimersByTime(500);
      }
      
      // 验证处理顺序
      const clickHistory = mockRuntime.getCallHistory()
        .filter(call => call.method === 'clickByFeature' && 
                sortedMessages.some(msg => msg.sender === call.args[0]));
      
      expect(clickHistory[0].args[0]).toBe('张三'); // 最高优先级
      expect(clickHistory[1].args[0]).toBe('王五'); // 第二优先级
      
      // 验证高优先级消息得到回复
      const typeTextCalls = mockRuntime.getCallCount('typeText');
      expect(typeTextCalls).toBe(2); // 张三和王五的消息
    });

    test('应该模拟真实用户的完整使用模式', async () => {
      await mockCloud.connect();
      
      // 模拟一个完整的使用会话
      const userSession = {
        duration: 300000, // 5分钟会话
        activities: [
          { type: 'check_messages', probability: 0.8 },
          { type: 'browse_moments', probability: 0.3 },
          { type: 'send_message', probability: 0.6 },
          { type: 'idle_browse', probability: 0.4 },
          { type: 'switch_app', probability: 0.2 }
        ]
      };
      
      const sessionStart = Date.now();
      let sessionTime = 0;
      
      while (sessionTime < userSession.duration) {
        // 随机选择活动
        const activity = userSession.activities.find(act => 
          Math.random() < act.probability
        );
        
        if (!activity) {
          jest.advanceTimersByTime(5000);
          sessionTime += 5000;
          continue;
        }
        
        switch (activity.type) {
          case 'check_messages':
            // 检查消息
            await mockRuntime.scroll('down', 200);
            jest.advanceTimersByTime(1500);
            
            // 可能点击一个聊天
            if (Math.random() < 0.5) {
              await mockRuntime.clickByFeature('张三');
              jest.advanceTimersByTime(2000);
              await mockRuntime.pressBack();
            }
            
            sessionTime += 3500;
            break;
            
          case 'browse_moments':
            // 浏览朋友圈
            await mockRuntime.clickByFeature('朋友圈');
            jest.advanceTimersByTime(1000);
            
            // 滑动几次
            for (let i = 0; i < 3; i++) {
              await mockRuntime.scroll('down', 300);
              jest.advanceTimersByTime(2000 + Math.random() * 2000);
            }
            
            await mockRuntime.pressBack();
            sessionTime += 10000;
            break;
            
          case 'send_message':
            // 发送消息
            const recipients = ['李四', '王五'];
            const recipient = recipients[Math.floor(Math.random() * recipients.length)];
            
            await mockRuntime.clickByFeature(recipient);
            jest.advanceTimersByTime(500);
            
            await mockRuntime.clickByFeature('输入框');
            await mockRuntime.typeText('测试消息');
            await mockRuntime.clickByFeature('发送');
            
            await mockRuntime.pressBack();
            sessionTime += 8000;
            break;
            
          case 'idle_browse':
            // 无目的浏览
            await mockRuntime.scroll('up', 150);
            jest.advanceTimersByTime(3000);
            await mockRuntime.scroll('down', 100);
            jest.advanceTimersByTime(2000);
            
            sessionTime += 5000;
            break;
            
          case 'switch_app':
            // 模拟切换到其他应用
            mockRuntime.setScreenState('OTHER_APP');
            jest.advanceTimersByTime(10000); // 在其他应用停留10秒
            mockRuntime.setScreenState('WECHAT_MAIN');
            
            sessionTime += 10000;
            break;
        }
        
        // 随机间隔
        const randomPause = 1000 + Math.random() * 3000;
        jest.advanceTimersByTime(randomPause);
        sessionTime += randomPause;
      }
      
      const sessionEnd = Date.now();
      const actualDuration = sessionEnd - sessionStart;
      
      // 验证会话特征
      expect(actualDuration).toBeGreaterThanOrEqual(userSession.duration * 0.9);
      
      // 验证各种活动都被执行了
      const callHistory = mockRuntime.getCallHistory();
      const methods = callHistory.map(call => call.method);
      
      expect(methods).toContain('scroll'); // 浏览活动
      expect(methods).toContain('clickByFeature'); // 点击活动
      expect(methods).toContain('typeText'); // 输入活动
      expect(methods).toContain('pressBack'); // 返回活动
      
      // 验证行为的多样性
      const uniqueMethods = new Set(methods);
      expect(uniqueMethods.size).toBeGreaterThanOrEqual(4);
    });
  });
});
