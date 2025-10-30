/**
 * WeChat RPA 主入口
 */

// 临时导出，解决 tsconfig 错误
export const VERSION = '1.0.0';

export interface WeChatRPA {
  version: string;
  start(): Promise<void>;
  stop(): Promise<void>;
}

// 临时实现
export class WeChatRPAImpl implements WeChatRPA {
  version = VERSION;
  
  async start(): Promise<void> {
    // TODO: 实现启动逻辑
  }
  
  async stop(): Promise<void> {
    // TODO: 实现停止逻辑
  }
}
