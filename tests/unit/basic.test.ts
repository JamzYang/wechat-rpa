/**
 * 基础测试 - 验证Jest框架是否正常工作
 */

import { VERSION, WeChatRPAImpl } from '../../src/index';

describe('基础功能测试', () => {
  test('版本号应该正确', () => {
    expect(VERSION).toBe('1.0.0');
  });

  test('WeChatRPA类应该正常实例化', () => {
    const rpa = new WeChatRPAImpl();
    expect(rpa.version).toBe('1.0.0');
  });

  test('start方法应该存在', async () => {
    const rpa = new WeChatRPAImpl();
    await expect(rpa.start()).resolves.toBeUndefined();
  });

  test('stop方法应该存在', async () => {
    const rpa = new WeChatRPAImpl();
    await expect(rpa.stop()).resolves.toBeUndefined();
  });
});

describe('数学运算测试', () => {
  test('加法运算', () => {
    expect(1 + 1).toBe(2);
  });

  test('异步操作', async () => {
    const result = await Promise.resolve(42);
    expect(result).toBe(42);
  });
});

describe('Mock测试', () => {
  test('Jest Mock功能', () => {
    const mockFn = jest.fn();
    mockFn('test');
    
    expect(mockFn).toHaveBeenCalledWith('test');
    expect(mockFn).toHaveBeenCalledTimes(1);
  });

  test('时间Mock', () => {
    const mockDate = new Date('2023-01-01T10:00:00Z');
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    
    expect(new Date().getTime()).toBe(mockDate.getTime());
    
    jest.useRealTimers();
  });
});
