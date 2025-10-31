# WeChat RPA - AutoJS6 项目

这个项目已经改造为支持AutoJS6 VSCode插件的TypeScript项目结构。

## 项目结构

```
wechat-rpa/
├── src/                    # TypeScript 源码
├── out/                    # TypeScript 编译输出 (自动生成)
├── modules/                # AutoJS 模块
│   └── autojs-utils.js     # AutoJS 工具函数
├── .internal/              # 内部工具脚本
│   └── create-dts-link.mjs # 创建类型定义软链接
├── declarations/           # AutoJS 类型定义 (软链接)
├── main.js                 # AutoJS 入口文件
├── project.json            # AutoJS 项目配置
├── package.json            # Node.js 项目配置
└── tsconfig.json           # TypeScript 配置
```

## 使用方法

### 1. 安装依赖

```bash
npm install
```

### 2. 设置AutoJS类型定义

```bash
npm run dts-link
```

这会创建AutoJS类型定义的软链接，提供代码智能补全。

### 3. 编译TypeScript代码

```bash
npm run build
```

编译后的JavaScript代码会输出到 `out/` 目录。

### 4. 在AutoJS中运行

1. 将整个项目文件夹复制到手机
2. 在AutoJS6中打开项目
3. 运行 `main.js` 文件

## 开发流程

1. **编写TypeScript代码** - 在 `src/` 目录下编写业务逻辑
2. **编译代码** - 运行 `npm run build` 编译TypeScript
3. **测试运行** - 在AutoJS中运行 `main.js`
4. **调试** - 使用AutoJS的日志和调试功能

## 重要文件说明

### main.js
AutoJS的入口文件，负责：
- 加载工具模块
- 检查AutoJS环境
- 启动编译后的主程序

### project.json
AutoJS项目配置文件，定义：
- 项目名称和版本
- 入口文件
- 忽略的文件和目录
- 打包配置

### tsconfig.json
TypeScript配置，已针对AutoJS优化：
- 编译目标：ES5 (兼容AutoJS)
- 输出目录：`out/`
- 包含AutoJS类型定义

## 注意事项

1. **编译错误** - AutoJS类型定义文件可能有语法错误，但不影响项目编译
2. **路径问题** - 确保 `main.js` 中的模块路径正确
3. **权限检查** - 运行前确保AutoJS有必要的权限
4. **调试** - 使用 `console.log` 和 `toastLog` 进行调试

## 开发建议

1. 保持TypeScript代码的模块化结构
2. 使用AutoJS提供的API进行UI操作
3. 合理使用延时和随机化模拟人类行为
4. 添加错误处理和日志记录
5. 定期测试在真实AutoJS环境中的运行效果
