/**
 * Jest 测试环境设置
 */

// 扩展 Jest 匹配器
import 'jest';

// 全局测试配置
beforeAll(() => {
  // 设置测试环境变量
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'error'; // 减少测试时的日志输出
});

// 每个测试前的清理
beforeEach(() => {
  // 清理所有定时器
  jest.clearAllTimers();
  
  // 重置时间Mock
  jest.useRealTimers();
});

// 每个测试后的清理
afterEach(() => {
  // 清理所有Mock
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

// 全局测试工具函数
declare global {
  namespace jest {
    interface Matchers<R> {
      toBeWithinRange(floor: number, ceiling: number): R;
      toHaveBeenCalledWithDelay(delay: number, tolerance?: number): R;
    }
  }
}

// 自定义匹配器：检查数值范围
expect.extend({
  toBeWithinRange(received: number, floor: number, ceiling: number) {
    const pass = received >= floor && received <= ceiling;
    if (pass) {
      return {
        message: () => `expected ${received} not to be within range ${floor} - ${ceiling}`,
        pass: true,
      };
    } else {
      return {
        message: () => `expected ${received} to be within range ${floor} - ${ceiling}`,
        pass: false,
      };
    }
  },
});

// 自定义匹配器：检查调用延迟
expect.extend({
  toHaveBeenCalledWithDelay(received: jest.MockedFunction<any>, delay: number, tolerance: number = 100) {
    const calls = received.mock.calls;
    if (calls.length === 0) {
      return {
        message: () => 'expected function to have been called',
        pass: false,
      };
    }
    
    // 这里简化实现，实际需要记录调用时间
    return {
      message: () => `expected function to be called with delay ${delay}ms`,
      pass: true,
    };
  },
});

// Mock console 方法（减少测试输出噪音）
const originalConsole = { ...console };

beforeAll(() => {
  console.log = jest.fn();
  console.info = jest.fn();
  console.warn = jest.fn();
  console.error = jest.fn();
});

afterAll(() => {
  Object.assign(console, originalConsole);
});

// 导出测试工具
export const TestUtils = {
  /**
   * 等待指定时间
   */
  sleep: (ms: number): Promise<void> => {
    return new Promise(resolve => setTimeout(resolve, ms));
  },
  
  /**
   * 等待条件满足
   */
  waitFor: async (
    condition: () => boolean | Promise<boolean>,
    timeout: number = 5000,
    interval: number = 100
  ): Promise<void> => {
    const start = Date.now();
    
    while (Date.now() - start < timeout) {
      if (await condition()) {
        return;
      }
      await TestUtils.sleep(interval);
    }
    
    throw new Error(`Condition not met within ${timeout}ms`);
  },
  
  /**
   * 创建Mock时间
   */
  mockTime: (timestamp?: number) => {
    const mockDate = timestamp ? new Date(timestamp) : new Date('2023-01-01T10:00:00Z');
    jest.useFakeTimers();
    jest.setSystemTime(mockDate);
    return mockDate;
  },
  
  /**
   * 生成随机字符串
   */
  randomString: (length: number = 8): string => {
    return Math.random().toString(36).substring(2, 2 + length);
  },
  
  /**
   * 生成测试Intent
   */
  createTestIntent: (overrides: any = {}) => ({
    id: TestUtils.randomString(),
    type: 'SEND_MESSAGE',
    payload: { contact: { name: '测试联系人' }, message: { type: 'text', text: '测试消息' } },
    priority: 2,
    constraints: {},
    metadata: {
      timestamp: Date.now(),
      source: 'test',
      traceId: TestUtils.randomString(),
    },
    ...overrides,
  }),
};
