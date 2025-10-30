# WeChat RPA 测试框架

基于 Auto.js + 蓝牙HID 的安卓微信 RPA 项目，支持本地无设备测试。

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 运行测试

```bash
# 运行所有测试
npm test

# 监听模式运行测试
npm run test:watch

# 运行测试并生成覆盖率报告
npm run test:coverage

# 只运行单元测试
npm run test:unit

# 只运行集成测试
npm run test:integration
```

### 3. 构建项目

```bash
# 编译TypeScript
npm run build

# 开发模式运行
npm run dev
```

## 项目结构

```
wechat-rpa/
├── src/                     # 源代码
│   ├── intent/              # Intent Bus 模块
│   ├── hbm/                 # HBM 引擎
│   ├── orchestrator/        # 编排调度层
│   ├── behavior/            # 行为合成层
│   ├── runtime/             # 运行时层
│   └── index.ts             # 主入口
│
├── tests/                   # 测试代码
│   ├── __mocks__/           # Mock实现
│   │   ├── runtime/         # Runtime层Mock
│   │   └── cloud/           # 云端连接Mock
│   ├── unit/                # 单元测试
│   ├── integration/         # 集成测试
│   ├── e2e/                 # 端到端测试
│   └── setup.ts             # 测试环境设置
│
├── docs/                    # 设计文档
├── config/                  # 配置文件
└── coverage/                # 测试覆盖率报告
```

## 测试策略

### Mock策略

- **Runtime层**：完全Mock，模拟Auto.js和蓝牙HID操作
- **云端连接**：Mock WebSocket，模拟消息收发
- **时间函数**：使用Jest时间Mock，可控时间流
- **文件系统**：内存文件系统，避免真实文件操作

### 测试类型

1. **单元测试**：测试单个模块的功能
2. **集成测试**：测试模块间的协作
3. **端到端测试**：测试完整业务流程

## 开发指南

### 添加新测试

1. 在对应目录创建 `.test.ts` 文件
2. 使用 `describe` 和 `test` 组织测试用例
3. 使用Mock对象模拟外部依赖
4. 验证行为和结果

### Mock使用示例

```typescript
import { MockInteractionRuntime } from '@tests/__mocks__/runtime/MockInteractionRuntime';

test('点击操作测试', async () => {
  const mockRuntime = new MockInteractionRuntime();
  
  // 设置Mock状态
  mockRuntime.setFindResult('发送', { x: 100, y: 200, width: 80, height: 40 });
  
  // 执行操作
  await mockRuntime.clickByFeature('发送');
  
  // 验证调用
  expect(mockRuntime.wasCalledWith('click', 140, 220)).toBe(true);
});
```

## 配置说明

### Jest配置 (jest.config.js)

- 使用 `ts-jest` 预设支持TypeScript
- 测试覆盖率阈值：80%
- 自动清理Mock状态

### TypeScript配置 (tsconfig.json)

- 目标：ES2020
- 模块：CommonJS
- 严格模式开启

## 故障排除

### 常见问题

1. **TypeScript类型错误**
   - 确保安装了 `@types/node` 和 `@types/jest`
   - 检查 `tsconfig.json` 配置

2. **Mock不生效**
   - 确保Mock文件在 `__mocks__` 目录下
   - 检查Mock类的方法签名

3. **测试超时**
   - 检查异步操作是否正确等待
   - 调整 `testTimeout` 配置

### 调试技巧

```bash
# 运行单个测试文件
npm test -- basic.test.ts

# 显示详细输出
npm test -- --verbose

# 调试模式
node --inspect-brk node_modules/.bin/jest --runInBand
```

## 贡献指南

1. 新功能必须包含测试用例
2. 测试覆盖率不能低于80%
3. 所有测试必须通过才能合并
4. Mock实现要与真实接口保持一致

## 许可证

MIT License
