/**
 * FSM 状态定义
 * 定义微信应用的所有可能状态
 */

export enum FSMState {
  // 系统状态
  UNKNOWN = 'UNKNOWN',
  ERROR = 'ERROR',
  
  // 系统状态
  DESKTOP = 'DESKTOP',              // 桌面
  LOCK_SCREEN = 'LOCK_SCREEN',      // 锁屏
  
  // 微信主要状态
  WECHAT_MAIN = 'WECHAT_MAIN',      // 主聊天列表
  WECHAT_CONTACTS = 'WECHAT_CONTACTS', // 通讯录
  WECHAT_DISCOVER = 'WECHAT_DISCOVER', // 发现页
  WECHAT_ME = 'WECHAT_ME',          // 我的页面
  
  // 聊天相关
  CONVERSATION = 'CONVERSATION',     // 对话窗口
  SEARCH_PAGE = 'SEARCH_PAGE',       // 搜索页
  SEARCH_RESULTS = 'SEARCH_RESULTS', // 搜索结果
  
  // 输入相关
  INPUT_ACTIVE = 'INPUT_ACTIVE',     // 输入框激活
  EMOJI_PANEL = 'EMOJI_PANEL',       // 表情面板
  MORE_PANEL = 'MORE_PANEL',         // 更多面板（+号）
  
  // 弹窗相关
  POPUP_UPDATE = 'POPUP_UPDATE',     // 更新弹窗
  POPUP_AD = 'POPUP_AD',             // 广告弹窗
  POPUP_PERMISSION = 'POPUP_PERMISSION', // 权限请求
  POPUP_UNKNOWN = 'POPUP_UNKNOWN',   // 未知弹窗
  
  // 朋友圈
  MOMENTS = 'MOMENTS',               // 朋友圈
  MOMENTS_DETAIL = 'MOMENTS_DETAIL', // 朋友圈详情
  
  // 阶段3预留
  MINI_PROGRAM = 'MINI_PROGRAM',     // 小程序
  VIDEO_CHANNEL = 'VIDEO_CHANNEL',   // 视频号
}

export interface StateTransition {
  from: FSMState;
  to: FSMState;
  action: string;                    // 触发动作
  condition?: () => boolean;         // 转换条件
}

export interface StateContext {
  currentState: FSMState;
  previousState: FSMState;
  stateHistory: FSMState[];
  metadata: Record<string, any>;     // 状态相关元数据
  timestamp: number;
}

/**
 * 状态优先级映射
 * 用于状态识别时的优先级排序
 */
export const STATE_PRIORITY: Record<FSMState, number> = {
  // 高频状态（优先识别）
  [FSMState.CONVERSATION]: 1,
  [FSMState.WECHAT_MAIN]: 2,
  [FSMState.INPUT_ACTIVE]: 3,
  
  // 弹窗状态（需要优先处理）
  [FSMState.POPUP_UPDATE]: 4,
  [FSMState.POPUP_AD]: 5,
  [FSMState.POPUP_PERMISSION]: 6,
  [FSMState.POPUP_UNKNOWN]: 7,
  
  // 搜索相关
  [FSMState.SEARCH_PAGE]: 8,
  [FSMState.SEARCH_RESULTS]: 9,
  
  // 其他常用状态
  [FSMState.WECHAT_CONTACTS]: 10,
  [FSMState.WECHAT_DISCOVER]: 11,
  [FSMState.MOMENTS]: 12,
  [FSMState.EMOJI_PANEL]: 13,
  [FSMState.MORE_PANEL]: 14,
  
  // 低频状态
  [FSMState.WECHAT_ME]: 15,
  [FSMState.MOMENTS_DETAIL]: 16,
  [FSMState.MINI_PROGRAM]: 17,
  [FSMState.VIDEO_CHANNEL]: 18,
  [FSMState.DESKTOP]: 19,
  [FSMState.LOCK_SCREEN]: 20,
  
  // 特殊状态
  [FSMState.ERROR]: 21,
  [FSMState.UNKNOWN]: 22,
};

/**
 * 获取按优先级排序的状态列表
 */
export function getPrioritizedStates(): FSMState[] {
  return Object.entries(STATE_PRIORITY)
    .sort(([, a], [, b]) => a - b)
    .map(([state]) => state as FSMState);
}

/**
 * 检查状态转换是否合法
 */
export function isValidTransition(from: FSMState, to: FSMState): boolean {
  // 定义合法的状态转换规则
  const validTransitions: Partial<Record<FSMState, FSMState[]>> = {
    [FSMState.WECHAT_MAIN]: [
      FSMState.CONVERSATION,
      FSMState.SEARCH_PAGE,
      FSMState.WECHAT_CONTACTS,
      FSMState.WECHAT_DISCOVER,
      FSMState.WECHAT_ME,
      FSMState.MOMENTS,
    ],
    [FSMState.CONVERSATION]: [
      FSMState.WECHAT_MAIN,
      FSMState.INPUT_ACTIVE,
      FSMState.EMOJI_PANEL,
      FSMState.MORE_PANEL,
    ],
    [FSMState.SEARCH_PAGE]: [
      FSMState.WECHAT_MAIN,
      FSMState.SEARCH_RESULTS,
    ],
    [FSMState.SEARCH_RESULTS]: [
      FSMState.WECHAT_MAIN,
      FSMState.SEARCH_PAGE,
      FSMState.CONVERSATION,
    ],
    // ... 可以继续添加更多转换规则
  };
  
  // 特殊规则：任何状态都可以转换到弹窗状态
  const popupStates = [
    FSMState.POPUP_UPDATE,
    FSMState.POPUP_AD,
    FSMState.POPUP_PERMISSION,
    FSMState.POPUP_UNKNOWN,
  ];
  
  if (popupStates.includes(to)) {
    return true;
  }
  
  // 特殊规则：从弹窗状态可以返回到任何状态
  if (popupStates.includes(from)) {
    return true;
  }
  
  // 特殊规则：可以从任何状态返回到主页
  if (to === FSMState.WECHAT_MAIN) {
    return true;
  }
  
  // 检查预定义的转换规则
  const allowedStates = validTransitions[from];
  return allowedStates ? allowedStates.includes(to) : false;
}

/**
 * 获取状态的描述信息
 */
export function getStateDescription(state: FSMState): string {
  const descriptions: Record<FSMState, string> = {
    [FSMState.UNKNOWN]: '未知状态',
    [FSMState.ERROR]: '错误状态',
    [FSMState.DESKTOP]: '桌面',
    [FSMState.LOCK_SCREEN]: '锁屏',
    [FSMState.WECHAT_MAIN]: '微信主页',
    [FSMState.WECHAT_CONTACTS]: '通讯录',
    [FSMState.WECHAT_DISCOVER]: '发现页',
    [FSMState.WECHAT_ME]: '我的页面',
    [FSMState.CONVERSATION]: '对话窗口',
    [FSMState.SEARCH_PAGE]: '搜索页面',
    [FSMState.SEARCH_RESULTS]: '搜索结果',
    [FSMState.INPUT_ACTIVE]: '输入框激活',
    [FSMState.EMOJI_PANEL]: '表情面板',
    [FSMState.MORE_PANEL]: '更多面板',
    [FSMState.POPUP_UPDATE]: '更新弹窗',
    [FSMState.POPUP_AD]: '广告弹窗',
    [FSMState.POPUP_PERMISSION]: '权限弹窗',
    [FSMState.POPUP_UNKNOWN]: '未知弹窗',
    [FSMState.MOMENTS]: '朋友圈',
    [FSMState.MOMENTS_DETAIL]: '朋友圈详情',
    [FSMState.MINI_PROGRAM]: '小程序',
    [FSMState.VIDEO_CHANNEL]: '视频号',
  };
  
  return descriptions[state] || '未知状态';
}
