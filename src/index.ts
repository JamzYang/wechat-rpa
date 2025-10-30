/**
 * WeChat RPA 主入口
 */

// 版本信息
export const VERSION = '1.0.0';

// Intent 层导出
export * from './intent/types';
export { IntentBus } from './intent/IntentBus';
export { CloudConnector } from './intent/CloudConnector';

// Perception 层导出
export { FSMState, StateContext, StateTransition } from './perception/FSMState';
export { FSM } from './perception/FSM';
export { FeatureCodeManager, FeatureCode, FeatureType } from './perception/FeatureCode';

// 主接口
export interface WeChatRPA {
  version: string;
  start(): Promise<void>;
  stop(): Promise<void>;
}

// 导入内部使用的类型
import { IntentBus } from './intent/IntentBus';
import { FSM } from './perception/FSM';
import { FeatureCodeManager } from './perception/FeatureCode';

// 主实现类
export class WeChatRPAImpl implements WeChatRPA {
  version = VERSION;
  
  private intentBus?: IntentBus;
  private fsm?: FSM;
  private featureManager?: FeatureCodeManager;
  
  async start(): Promise<void> {
    console.log(`[WeChatRPA] Starting version ${this.version}...`);
    
    // TODO: 初始化各个模块
    // 1. 初始化特征码管理器
    // 2. 初始化FSM状态机
    // 3. 初始化Intent Bus
    // 4. 启动主循环
    
    console.log('[WeChatRPA] Started successfully');
  }
  
  async stop(): Promise<void> {
    console.log('[WeChatRPA] Stopping...');
    
    // TODO: 清理资源
    if (this.intentBus) {
      await this.intentBus.stop();
    }
    
    console.log('[WeChatRPA] Stopped');
  }
}
