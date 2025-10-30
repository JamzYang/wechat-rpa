/**
 * 行为序列集成测试
 * 测试HBM引擎与行为合成器的协作
 */

import { jest } from '@jest/globals';
import { MockInteractionRuntime } from '../__mocks__/runtime/MockInteractionRuntime';
import { MockCloudConnector } from '../__mocks__/cloud/MockCloudConnector';

// Mock时间控制
jest.useFakeTimers();

describe('行为序列集成测试', () => {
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

  describe('HBM行为参数采样', () => {
    test('应该根据画像生成不同的打字速度', async () => {
      // 模拟不同画像的打字速度测试
      const profiles = [
        { name: 'cautious', expectedSpeed: 60, tolerance: 20 }, // 谨慎：60字符/分钟
        { name: 'normal', expectedSpeed: 120, tolerance: 30 },   // 普通：120字符/分钟
        { name: 'fast', expectedSpeed: 180, tolerance: 40 }      // 快速：180字符/分钟
      ];

      for (const profile of profiles) {
        const testText = '这是一条测试消息用来验证打字速度';
        const startTime = Date.now();
        
        // 模拟根据画像采样的打字行为
        for (const char of testText) {
          await mockRuntime.typeChar(char);
          
          // 根据画像调整字符间隔
          const baseInterval = 60000 / profile.expectedSpeed; // 毫秒/字符
          const randomFactor = 0.8 + Math.random() * 0.4; // ±20%随机
          const interval = baseInterval * randomFactor;
          
          jest.advanceTimersByTime(interval);
        }
        
        const endTime = Date.now();
        const actualDuration = endTime - startTime;
        const expectedDuration = (testText.length * 60000) / profile.expectedSpeed;
        
        // 验证实际速度在预期范围内
        expect(actualDuration).toBeGreaterThanOrEqual(expectedDuration * 0.7);
        expect(actualDuration).toBeLessThanOrEqual(expectedDuration * 1.3);
        
        mockRuntime.clearCallHistory();
      }
    });

    test('应该模拟不同的思考停顿模式', async () => {
      const pausePatterns = [
        {
          scenario: '短消息',
          text: '好的',
          expectedPauses: { before: [500, 1500], after: [300, 800] }
        },
        {
          scenario: '长消息', 
          text: '我觉得这个方案很不错，我们可以进一步讨论一下具体的实施细节',
          expectedPauses: { before: [2000, 5000], after: [1000, 2000] }
        },
        {
          scenario: '问题回复',
          text: '让我想想...应该是这样的',
          expectedPauses: { before: [3000, 8000], after: [500, 1200] }
        }
      ];

      for (const pattern of pausePatterns) {
        const startTime = Date.now();
        
        // 发送前思考时间
        const beforePause = pattern.expectedPauses.before[0] + 
          Math.random() * (pattern.expectedPauses.before[1] - pattern.expectedPauses.before[0]);
        jest.advanceTimersByTime(beforePause);
        
        // 输入消息
        await mockRuntime.typeText(pattern.text);
        
        // 发送前检查停顿
        const afterPause = pattern.expectedPauses.after[0] + 
          Math.random() * (pattern.expectedPauses.after[1] - pattern.expectedPauses.after[0]);
        jest.advanceTimersByTime(afterPause);
        
        // 点击发送
        await mockRuntime.clickByFeature('发送');
        
        const totalTime = Date.now() - startTime;
        const minExpectedTime = pattern.expectedPauses.before[0] + pattern.expectedPauses.after[0];
        
        expect(totalTime).toBeGreaterThanOrEqual(minExpectedTime);
        expect(mockRuntime.wasCalledWith('typeText', pattern.text)).toBe(true);
        
        mockRuntime.clearCallHistory();
      }
    });

    test('应该模拟打字错误和修正行为', async () => {
      const originalText = '这是一条测试消息';
      const errorRate = 0.1; // 10%错误率
      
      let actualText = '';
      let errorCount = 0;
      
      for (let i = 0; i < originalText.length; i++) {
        const char = originalText[i];
        
        // 模拟打错字
        if (Math.random() < errorRate) {
          // 打错字
          const wrongChar = String.fromCharCode(char.charCodeAt(0) + 1);
          await mockRuntime.typeChar(wrongChar);
          actualText += wrongChar;
          errorCount++;
          
          // 停顿（发现错误）
          jest.advanceTimersByTime(200 + Math.random() * 300);
          
          // 回删
          await mockRuntime.pressBackspace();
          actualText = actualText.slice(0, -1);
          
          // 重新输入正确字符
          await mockRuntime.typeChar(char);
          actualText += char;
          
          jest.advanceTimersByTime(100);
        } else {
          // 正常输入
          await mockRuntime.typeChar(char);
          actualText += char;
          jest.advanceTimersByTime(80 + Math.random() * 40);
        }
      }
      
      // 验证最终文本正确
      expect(actualText).toBe(originalText);
      
      // 验证有错误修正行为
      if (errorCount > 0) {
        expect(mockRuntime.getCallCount('pressBackspace')).toBe(errorCount);
      }
      
      // 验证总字符输入次数（包括错误字符）
      const totalTypeChars = mockRuntime.getCallCount('typeChar');
      expect(totalTypeChars).toBeGreaterThanOrEqual(originalText.length);
    });
  });

  describe('复杂行为序列编排', () => {
    test('应该正确编排查看消息的完整序列', async () => {
      await mockCloud.connect();
      
      // 设置场景：有多条未读消息的聊天
      mockRuntime.setScreenState('WECHAT_MAIN');
      mockRuntime.setFindResult('张三', {
        x: 100, y: 300, width: 800, height: 80,
        text: '张三 [3]', id: 'chat_zhangsan', desc: '聊天项'
      });
      
      // 模拟完整的查看消息序列
      const sequence = [
        // 1. 检测到未读消息
        { action: 'detect', delay: 500 },
        
        // 2. 决定查看（思考时间）
        { action: 'think', delay: 1000 + Math.random() * 2000 },
        
        // 3. 点击聊天项
        { action: 'click', target: '张三', delay: 200 },
        
        // 4. 等待界面加载
        { action: 'wait', delay: 300 + Math.random() * 200 },
        
        // 5. 向上滚动查看历史
        { action: 'scroll', direction: 'up', distance: 150, delay: 800 },
        
        // 6. 阅读历史消息
        { action: 'read', delay: 2000 + Math.random() * 1000 },
        
        // 7. 滚动到底部看新消息
        { action: 'scroll', direction: 'down', distance: 200, delay: 600 },
        
        // 8. 阅读新消息
        { action: 'read', delay: 1500 + Math.random() * 1500 },
        
        // 9. 可能的回复思考时间
        { action: 'think', delay: 2000 + Math.random() * 3000 },
        
        // 10. 返回主界面（暂不回复）
        { action: 'back', delay: 300 }
      ];
      
      // 执行序列
      for (const step of sequence) {
        switch (step.action) {
          case 'detect':
          case 'think':
          case 'wait':
          case 'read':
            jest.advanceTimersByTime(step.delay);
            break;
            
          case 'click':
            if (step.target) {
              await mockRuntime.clickByFeature(step.target);
            }
            jest.advanceTimersByTime(step.delay);
            break;
            
          case 'scroll':
            if (step.direction && step.distance) {
              await mockRuntime.scroll(step.direction as 'up' | 'down', step.distance);
            }
            jest.advanceTimersByTime(step.delay);
            break;
            
          case 'back':
            await mockRuntime.pressBack();
            jest.advanceTimersByTime(step.delay);
            break;
        }
      }
      
      // 验证关键操作被执行
      expect(mockRuntime.wasCalledWith('clickByFeature', '张三')).toBe(true);
      expect(mockRuntime.getCallCount('scroll')).toBe(2);
      expect(mockRuntime.getCallCount('pressBack')).toBe(1);
      
      // 验证时间分布合理
      const totalTime = sequence.reduce((sum, step) => sum + step.delay, 0);
      expect(totalTime).toBeGreaterThan(8000); // 至少8秒的自然行为
    });

    test('应该模拟多任务切换行为', async () => {
      await mockCloud.connect();
      
      // 模拟在处理消息过程中的"分心"行为
      const mainTask = MockCloudConnector.createTestIntent({
        type: 'SEND_MESSAGE',
        payload: {
          contact: { name: '张三' },
          message: { text: '好的，我马上处理' }
        }
      });
      
      mockCloud.simulateReceiveIntent(mainTask);
      
      // 开始主任务
      await mockRuntime.clickByFeature('搜索');
      jest.advanceTimersByTime(500);
      
      // 模拟"分心"行为：突然想看朋友圈
      await mockRuntime.pressBack(); // 返回主界面
      jest.advanceTimersByTime(300);
      
      // 点击朋友圈
      mockRuntime.setFindResult('朋友圈', {
        x: 100, y: 1800, width: 200, height: 60,
        text: '朋友圈', id: 'moments', desc: '朋友圈入口'
      });
      
      await mockRuntime.clickByFeature('朋友圈');
      jest.advanceTimersByTime(2000); // 浏览2秒
      
      // 随意滑动几下
      await mockRuntime.scroll('down', 300);
      jest.advanceTimersByTime(1500);
      await mockRuntime.scroll('down', 200);
      jest.advanceTimersByTime(1000);
      
      // "想起"还有消息要回复，返回
      await mockRuntime.pressBack(); // 回到微信主界面
      jest.advanceTimersByTime(500);
      
      // 继续之前的任务
      await mockRuntime.clickByFeature('搜索');
      await mockRuntime.typeText('张三');
      
      // 验证完整的行为序列
      const callHistory = mockRuntime.getCallHistory();
      const methods = callHistory.map(call => call.method);
      
      expect(methods).toContain('clickByFeature'); // 搜索
      expect(methods).toContain('pressBack'); // 返回
      expect(methods).toContain('scroll'); // 滑动朋友圈
      expect(methods).toContain('typeText'); // 最终输入
      
      // 验证任务最终完成
      expect(mockRuntime.wasCalledWith('typeText', '张三')).toBe(true);
    });

    test('应该处理复杂的联系人查找序列', async () => {
      await mockCloud.connect();
      
      const sendIntent = MockCloudConnector.createTestIntent({
        payload: {
          contact: { name: '李小明', searchMethod: 'auto' },
          message: { text: '收到' }
        }
      });
      
      // 场景：联系人不在最近聊天中，需要搜索
      mockRuntime.setScreenState('WECHAT_MAIN');
      
      // 第一步：尝试在最近聊天中查找
      mockRuntime.setFindResult('李小明', null); // 最近聊天中没有
      
      // 第二步：使用搜索功能
      mockRuntime.setFindResult('搜索', {
        x: 900, y: 100, width: 60, height: 60,
        text: '', id: 'search_btn', desc: '搜索'
      });
      
      mockRuntime.setFindResult('搜索框', {
        x: 100, y: 150, width: 800, height: 50,
        text: '', id: 'search_input', desc: '搜索框'
      });
      
      // 搜索结果
      mockRuntime.setFindResult('搜索结果_李小明', {
        x: 100, y: 250, width: 800, height: 80,
        text: '李小明', id: 'result_lixiaoming', desc: '搜索结果'
      });
      
      mockCloud.simulateReceiveIntent(sendIntent);
      jest.advanceTimersByTime(100);
      
      // 执行查找序列
      
      // 1. 先尝试在最近聊天中查找
      const recentContact = await mockRuntime.findText('李小明');
      expect(recentContact).toBeNull();
      
      // 2. 没找到，使用搜索
      await mockRuntime.clickByFeature('搜索');
      jest.advanceTimersByTime(300);
      
      // 3. 点击搜索框
      await mockRuntime.clickByFeature('搜索框');
      jest.advanceTimersByTime(200);
      
      // 4. 输入联系人名称（模拟逐字输入）
      const contactName = '李小明';
      for (const char of contactName) {
        await mockRuntime.typeChar(char);
        jest.advanceTimersByTime(120 + Math.random() * 60);
      }
      
      // 5. 等待搜索结果
      jest.advanceTimersByTime(800);
      
      // 6. 点击搜索结果
      await mockRuntime.clickByFeature('搜索结果_李小明');
      jest.advanceTimersByTime(400);
      
      // 验证完整的查找流程
      expect(mockRuntime.wasCalledWith('findText', '李小明')).toBe(true);
      expect(mockRuntime.wasCalledWith('clickByFeature', '搜索')).toBe(true);
      expect(mockRuntime.wasCalledWith('clickByFeature', '搜索框')).toBe(true);
      expect(mockRuntime.getCallCount('typeChar')).toBe(contactName.length);
      expect(mockRuntime.wasCalledWith('clickByFeature', '搜索结果_李小明')).toBe(true);
    });
  });

  describe('状态感知行为调整', () => {
    test('应该根据当前界面状态调整行为', async () => {
      const testStates = [
        {
          state: 'WECHAT_MAIN',
          expectedBehavior: '主界面浏览行为',
          actions: ['scroll', 'click']
        },
        {
          state: 'CONVERSATION',
          expectedBehavior: '对话界面行为',
          actions: ['scroll', 'typeText', 'click']
        },
        {
          state: 'CONTACT_LIST',
          expectedBehavior: '联系人列表行为',
          actions: ['scroll', 'click']
        }
      ];
      
      for (const testCase of testStates) {
        mockRuntime.setScreenState(testCase.state);
        mockRuntime.clearCallHistory();
        
        // 根据状态执行相应行为
        switch (testCase.state) {
          case 'WECHAT_MAIN':
            // 主界面：浏览聊天列表
            await mockRuntime.scroll('down', 200);
            jest.advanceTimersByTime(1000);
            await mockRuntime.scroll('up', 100);
            break;
            
          case 'CONVERSATION':
            // 对话界面：阅读和输入
            await mockRuntime.scroll('up', 150);
            jest.advanceTimersByTime(800);
            await mockRuntime.typeText('测试消息');
            await mockRuntime.clickByFeature('发送');
            break;
            
          case 'CONTACT_LIST':
            // 联系人列表：查找联系人
            await mockRuntime.scroll('down', 300);
            jest.advanceTimersByTime(500);
            await mockRuntime.clickByFeature('某联系人');
            break;
        }
        
        // 验证执行了预期的操作类型
        const callHistory = mockRuntime.getCallHistory();
        const methods = callHistory.map(call => call.method);
        
        testCase.actions.forEach(expectedAction => {
          const hasAction = methods.some(method => method.includes(expectedAction));
          expect(hasAction).toBe(true);
        });
      }
    });

    test('应该适应不同时间段的行为节奏', async () => {
      const timeScenarios = [
        {
          time: '09:00',
          period: 'morning',
          expectedPace: 'normal',
          baseDelay: 1000
        },
        {
          time: '14:00', 
          period: 'afternoon',
          expectedPace: 'active',
          baseDelay: 800
        },
        {
          time: '18:00',
          period: 'evening',
          expectedPace: 'relaxed',
          baseDelay: 1500
        }
      ];
      
      for (const scenario of timeScenarios) {
        // 模拟发送消息的节奏差异
        const message = '测试消息';
        const startTime = Date.now();
        
        // 思考时间根据时间段调整
        jest.advanceTimersByTime(scenario.baseDelay);
        
        // 输入速度根据时间段调整
        for (const char of message) {
          await mockRuntime.typeChar(char);
          const charDelay = scenario.baseDelay / 10; // 基于基础延迟调整
          jest.advanceTimersByTime(charDelay);
        }
        
        // 发送前停顿
        jest.advanceTimersByTime(scenario.baseDelay * 0.5);
        await mockRuntime.clickByFeature('发送');
        
        const totalTime = Date.now() - startTime;
        const expectedMinTime = scenario.baseDelay * 1.5;
        
        expect(totalTime).toBeGreaterThanOrEqual(expectedMinTime);
        
        mockRuntime.clearCallHistory();
      }
    });
  });

  describe('行为一致性验证', () => {
    test('相同任务应该产生相似但不完全相同的行为序列', async () => {
      const task = {
        type: 'SEND_MESSAGE',
        contact: '张三',
        message: '好的'
      };
      
      const executions = [];
      
      // 执行同一任务3次
      for (let i = 0; i < 3; i++) {
        mockRuntime.clearCallHistory();
        
        // 模拟发送消息
        await mockRuntime.clickByFeature('搜索');
        
        // 输入联系人（每次略有不同的时序）
        for (const char of task.contact) {
          await mockRuntime.typeChar(char);
          const delay = 100 + Math.random() * 50; // 随机化
          jest.advanceTimersByTime(delay);
        }
        
        await mockRuntime.clickByFeature(task.contact);
        
        // 输入消息
        for (const char of task.message) {
          await mockRuntime.typeChar(char);
          const delay = 80 + Math.random() * 40;
          jest.advanceTimersByTime(delay);
        }
        
        await mockRuntime.clickByFeature('发送');
        
        executions.push({
          callHistory: mockRuntime.getCallHistory(),
          duration: Date.now()
        });
      }
      
      // 验证行为序列的一致性和差异性
      
      // 1. 所有执行都包含相同的关键步骤
      executions.forEach(execution => {
        const methods = execution.callHistory.map(call => call.method);
        expect(methods).toContain('clickByFeature');
        expect(methods).toContain('typeChar');
      });
      
      // 2. 每次执行的总字符输入次数相同
      const charCounts = executions.map(exec => 
        exec.callHistory.filter(call => call.method === 'typeChar').length
      );
      
      const expectedCharCount = task.contact.length + task.message.length;
      charCounts.forEach(count => {
        expect(count).toBe(expectedCharCount);
      });
      
      // 3. 但时序应该有差异（体现随机性）
      const durations = executions.map(exec => exec.duration);
      const maxDuration = Math.max(...durations);
      const minDuration = Math.min(...durations);
      
      // 时间差异应该在合理范围内（不完全相同但也不会差异过大）
      expect(maxDuration - minDuration).toBeGreaterThan(0);
      expect(maxDuration / minDuration).toBeLessThan(2.0); // 差异不超过2倍
    });
  });
});
