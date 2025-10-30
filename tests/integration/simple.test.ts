/**
 * 简化的集成测试验证
 * 用于验证基本的Mock框架和测试结构
 */

import { jest } from '@jest/globals';
import { MockInteractionRuntime } from '../__mocks__/runtime/MockInteractionRuntime';
import { MockCloudConnector } from '../__mocks__/cloud/MockCloudConnector';

describe('集成测试基础验证', () => {
  let mockRuntime: MockInteractionRuntime;
  let mockCloud: MockCloudConnector;
  
  beforeEach(() => {
    mockRuntime = new MockInteractionRuntime();
    mockCloud = new MockCloudConnector({ url: 'ws://test-cloud' });
    
    mockRuntime.clearCallHistory();
    mockCloud.clearMessageHistory();
  });

  test('Mock框架基本功能验证', async () => {
    // 验证MockInteractionRuntime基本功能
    await mockRuntime.init();
    expect(mockRuntime.wasCalledWith('init')).toBe(true);
    
    // 验证点击操作
    await mockRuntime.click(100, 200);
    expect(mockRuntime.wasCalledWith('click', 100, 200, 100)).toBe(true);
    
    // 验证输入操作
    await mockRuntime.typeText('测试');
    expect(mockRuntime.wasCalledWith('typeText', '测试')).toBe(true);
    
    // 验证元素查找
    mockRuntime.setFindResult('测试按钮', {
      x: 100, y: 200, width: 80, height: 40,
      text: '测试', id: 'test_btn', desc: '测试按钮'
    });
    
    const element = await mockRuntime.findByFeature('测试按钮');
    expect(element).toBeTruthy();
    expect(element?.text).toBe('测试');
  });

  test('云端连接Mock验证', async () => {
    // 验证连接功能
    await mockCloud.connect();
    expect(mockCloud.isConnected()).toBe(true);
    
    // 验证Intent发送
    const testIntent = MockCloudConnector.createTestIntent({
      type: 'TEST_MESSAGE',
      payload: { message: '测试消息' }
    });
    
    await mockCloud.send(testIntent);
    expect(mockCloud.getSentIntentCount()).toBe(1);
    
    const lastIntent = mockCloud.getLastSentIntent();
    expect(lastIntent?.type).toBe('TEST_MESSAGE');
    expect(lastIntent?.payload.message).toBe('测试消息');
  });

  test('简单的消息流程验证', async () => {
    // 1. 连接云端
    await mockCloud.connect();
    
    // 2. 设置UI环境
    mockRuntime.setScreenState('WECHAT_MAIN');
    mockRuntime.setFindResult('张三', {
      x: 100, y: 300, width: 800, height: 80,
      text: '张三', id: 'contact_zhangsan', desc: '联系人'
    });
    
    // 3. 模拟点击联系人
    await mockRuntime.clickByFeature('张三');
    
    // 4. 模拟发送消息Intent
    const sendIntent = MockCloudConnector.createTestIntent({
      type: 'SEND_MESSAGE',
      payload: {
        contact: { name: '张三' },
        message: { text: '你好' }
      }
    });
    
    mockCloud.simulateReceiveIntent(sendIntent);
    
    // 5. 模拟输入和发送
    mockRuntime.setFindResult('输入框', {
      x: 100, y: 1600, width: 700, height: 50,
      text: '', id: 'input_box', desc: '输入框'
    });
    
    mockRuntime.setFindResult('发送', {
      x: 950, y: 1600, width: 80, height: 50,
      text: '发送', id: 'send_btn', desc: '发送按钮'
    });
    
    await mockRuntime.clickByFeature('输入框');
    await mockRuntime.typeText('你好');
    await mockRuntime.clickByFeature('发送');
    
    // 6. 验证操作序列
    const callHistory = mockRuntime.getCallHistory();
    const methods = callHistory.map(call => call.method);
    
    expect(methods).toContain('clickByFeature');
    expect(methods).toContain('typeText');
    
    // 验证具体的调用参数
    const clickCalls = callHistory.filter(call => call.method === 'clickByFeature');
    const typeTextCalls = callHistory.filter(call => call.method === 'typeText');
    
    expect(clickCalls.some(call => call.args[0] === '张三')).toBe(true);
    expect(clickCalls.some(call => call.args[0] === '输入框')).toBe(true);
    expect(clickCalls.some(call => call.args[0] === '发送')).toBe(true);
    expect(typeTextCalls.some(call => call.args[0] === '你好')).toBe(true);
    
    // 7. 验证云端交互
    expect(mockCloud.isConnected()).toBe(true);
    expect(mockCloud.getReceivedMessages().length).toBe(1);
  });

  test('错误处理基础验证', async () => {
    // 测试元素找不到的情况
    mockRuntime.setFindResult('不存在的按钮', null);
    
    let errorOccurred = false;
    try {
      await mockRuntime.clickByFeature('不存在的按钮');
    } catch (error) {
      errorOccurred = true;
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain('Feature not found');
    }
    
    expect(errorOccurred).toBe(true);
    expect(mockRuntime.wasCalledWith('findByFeature', '不存在的按钮')).toBe(true);
  });

  test('调用历史记录验证', async () => {
    // 清空历史记录确保干净的测试环境
    mockRuntime.clearCallHistory();
    
    // 执行一系列操作
    await mockRuntime.click(100, 200);
    await mockRuntime.typeText('测试');
    await mockRuntime.scroll('down', 300);
    
    // 验证调用历史
    const history = mockRuntime.getCallHistory();
    expect(history.length).toBeGreaterThanOrEqual(3);
    
    // 验证包含期望的方法调用
    const methods = history.map(call => call.method);
    expect(methods).toContain('click');
    expect(methods).toContain('typeText');
    expect(methods).toContain('scroll');
    
    // 验证调用次数
    expect(mockRuntime.getCallCount('click')).toBe(1);
    expect(mockRuntime.getCallCount('typeText')).toBe(1);
    expect(mockRuntime.getCallCount('scroll')).toBe(1);
  });
});
