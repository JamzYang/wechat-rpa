/**
 * 集成测试入口文件
 * 统一管理和执行所有集成测试
 */

import { jest } from '@jest/globals';

// 导入所有集成测试套件
import './message_flow.test';
import './behavior_sequence.test';
import './error_handling.test';
import './end_to_end.test';

describe('微信RPA集成测试套件', () => {
  beforeAll(() => {
    // 全局测试初始化
    console.log('🚀 开始执行微信RPA集成测试套件');
    
    // 设置全局测试超时
    jest.setTimeout(30000); // 30秒超时
    
    // 启用假时间
    jest.useFakeTimers();
  });

  afterAll(() => {
    // 全局测试清理
    console.log('✅ 微信RPA集成测试套件执行完成');
    
    // 恢复真实时间
    jest.useRealTimers();
  });

  test('测试套件健康检查', () => {
    // 基本的健康检查测试
    expect(true).toBe(true);
    console.log('📋 集成测试套件健康检查通过');
  });
});

// 导出测试工具函数供其他测试使用
export * from '../__mocks__/runtime/MockInteractionRuntime';
export * from '../__mocks__/cloud/MockCloudConnector';
