/**
 * Intent 层类型定义
 * 系统中所有Intent相关的类型和接口
 */

// ========== 核心Intent定义 ==========

export interface Intent {
  id: string;                    // 唯一标识（UUID）
  type: IntentType;              // 意图类型（枚举）
  payload: IntentPayload;        // 具体参数（根据type不同）
  priority: Priority;            // 优先级（0-4，越小越高）
  constraints: Constraints;      // 约束条件（时间、前置状态等）
  hints?: ExecutionHints;        // 云端给边端的执行建议（可选）
  metadata: IntentMetadata;      // 追踪、上下文等信息
  
  // 阶段3预留
  retryPolicy?: RetryPolicy;     // 重试策略
  timeout?: number;              // 超时时间（毫秒）
}

// ========== Intent类型枚举 ==========

export enum IntentType {
  // 消息相关
  READ_MESSAGE = 'READ_MESSAGE',           // 读取消息
  SEND_MESSAGE = 'SEND_MESSAGE',           // 发送消息
  FORWARD_MESSAGE = 'FORWARD_MESSAGE',     // 转发消息
  RECALL_MESSAGE = 'RECALL_MESSAGE',       // 撤回消息（阶段3）
  
  // 会话相关
  OPEN_CONVERSATION = 'OPEN_CONVERSATION', // 打开对话
  CLOSE_CONVERSATION = 'CLOSE_CONVERSATION', // 关闭对话
  SEARCH_CONTACT = 'SEARCH_CONTACT',       // 搜索联系人
  VIEW_CONTACT_INFO = 'VIEW_CONTACT_INFO', // 查看联系人信息
  
  // 朋友圈相关（阶段3）
  BROWSE_MOMENTS = 'BROWSE_MOMENTS',       // 浏览朋友圈
  LIKE_MOMENT = 'LIKE_MOMENT',             // 点赞
  COMMENT_MOMENT = 'COMMENT_MOMENT',       // 评论
  
  // 空闲行为
  IDLE_BROWSE = 'IDLE_BROWSE',             // 空闲浏览（朋友圈、看一看等）
  IDLE_WAIT = 'IDLE_WAIT',                 // 纯等待（什么都不做）
  IDLE_SWITCH_TAB = 'IDLE_SWITCH_TAB',     // 切换Tab（模拟随意浏览）
  
  // 系统控制
  PAUSE = 'PAUSE',                         // 暂停自动化
  RESUME = 'RESUME',                       // 恢复自动化
  SYNC_STATE = 'SYNC_STATE',               // 同步状态到云端
  HEALTH_CHECK = 'HEALTH_CHECK',           // 健康检查
  
  // 阶段3预留
  ADD_FRIEND = 'ADD_FRIEND',               // 加好友
  SEND_VOICE = 'SEND_VOICE',               // 发送语音
  SEND_IMAGE = 'SEND_IMAGE',               // 发送图片
}

// ========== 优先级定义 ==========

export enum Priority {
  URGENT = 0,      // 紧急：人工接管、系统错误
  HIGH = 1,        // 高：重要联系人消息、deadline临近的任务
  NORMAL = 2,      // 正常：普通消息、常规任务
  LOW = 3,         // 低：非紧急任务、延迟响应
  IDLE = 4,        // 空闲：填充行为、后台任务
}

// ========== 约束条件 ==========

export interface Constraints {
  // 时间约束
  deadline?: number;              // 截止时间戳（过期则取消）
  notBefore?: number;             // 最早执行时间戳
  
  // 频率约束
  cooldown?: number;              // 冷却时间（毫秒）
  maxRetry?: number;              // 最大重试次数（默认3）
  
  // 状态约束
  requiredState?: FSMState[];     // 要求的前置状态（FSM）
  forbiddenState?: FSMState[];    // 禁止的状态
  
  // 资源约束
  requireManualIdle?: boolean;    // 要求用户未手动操作（防止冲突）
  requireNetwork?: boolean;       // 要求网络连接
  
  // 阶段3预留
  dependsOn?: string[];           // 依赖的其他Intent ID
  mutexWith?: string[];           // 互斥的Intent类型
}

// ========== 执行提示 ==========

export interface ExecutionHints {
  // 时序提示
  suggestedDelay?: number;        // 建议延迟（毫秒）
  urgency?: number;               // 紧急度 0-1（影响延迟分布）
  
  // 行为提示
  personality?: string;           // 建议使用的人格画像ID
  skipTypingSimulation?: boolean; // 是否跳过打字模拟（紧急消息）
  useVoiceInput?: boolean;        // 是否使用语音输入（阶段3）
  
  // 路径提示
  preferredPath?: 'search' | 'list' | 'recent'; // 建议的联系人查找方式
  
  // 风格提示
  messageStyle?: 'formal' | 'casual' | 'brief'; // 消息风格
  
  // 阶段3预留
  contextAwareness?: number;      // 上下文感知程度 0-1
}

// ========== Intent元数据 ==========

export interface IntentMetadata {
  // 基础信息
  timestamp: number;               // 创建时间戳
  source: 'cloud' | 'local';       // 来源（云端 or 本地生成）
  
  // 追踪信息
  traceId: string;                 // 链路追踪ID（用于日志关联）
  spanId?: string;                 // Span ID（分布式追踪）
  
  // 上下文信息
  conversationContext?: ConversationContext;
  userContext?: UserContext;
  
  // 阶段3预留
  sampling?: number;               // 采样率（用于性能分析）
  tags?: Record<string, string>;   // 自定义标签
}

// ========== Payload类型定义 ==========

export type IntentPayload = 
  | SendMessagePayload
  | ReadMessagePayload
  | OpenConversationPayload
  | IdleBrowsePayload
  | SyncStatePayload
  | Record<string, any>;  // 其他类型

// 发送消息
export interface SendMessagePayload {
  contact: ContactIdentifier;     // 联系人标识
  message: MessageContent;         // 消息内容
  replyTo?: string;                // 回复的消息ID（可选）
}

export interface ContactIdentifier {
  name?: string;                   // 昵称
  remarkName?: string;             // 备注名
  wxid?: string;                   // 微信ID
  phone?: string;                  // 手机号
}

export interface MessageContent {
  type: 'text' | 'image' | 'voice' | 'video' | 'file';
  text?: string;                   // 文本内容
  filePath?: string;               // 文件路径（图片、语音等）
  emotion?: string;                // 表情ID
}

// 读取消息
export interface ReadMessagePayload {
  conversationId?: string;         // 会话ID（可选，为空则读取所有未读）
  markAsRead?: boolean;            // 是否标记为已读（默认true）
}

// 打开对话
export interface OpenConversationPayload {
  contact: ContactIdentifier;
  justView?: boolean;              // 仅查看不进入编辑状态
}

// 空闲浏览
export interface IdleBrowsePayload {
  target: 'moments' | 'channels' | 'discover' | 'random';
  duration?: number;               // 浏览时长（毫秒）
}

// 状态同步
export interface SyncStatePayload {
  state: RuntimeState;
}

// ========== 上下文定义 ==========

export interface ConversationContext {
  contactName: string;
  contactLevel: 'vip' | 'important' | 'normal' | 'low';
  recentMessages: Message[];       // 最近N条消息
  lastInteractionTime: number;
}

export interface Message {
  id: string;
  sender: 'me' | 'other';
  content: string;
  timestamp: number;
}

export interface UserContext {
  currentActivity: string;         // 当前用户行为（如"通勤中"）
  mood?: string;                   // 情绪状态（阶段3）
  availability: 'available' | 'busy' | 'away' | 'dnd';
}

// ========== 运行时状态 ==========

export interface RuntimeState {
  currentFSMState: FSMState;
  batteryLevel: number;
  networkStatus: 'wifi' | '4g' | '5g' | 'offline';
  activeConversation?: string;
  queueLength: number;             // 待执行任务数
  lastActivity: number;            // 最后活动时间戳
  isPaused?: boolean;
  isManualControl?: boolean;
  runningTask?: string;
}

// ========== FSM状态（从其他模块引用） ==========

export enum FSMState {
  UNKNOWN = 'UNKNOWN',
  DESKTOP = 'DESKTOP',
  WECHAT_MAIN = 'WECHAT_MAIN',
  CONVERSATION = 'CONVERSATION',
  SEARCH_PAGE = 'SEARCH_PAGE',
  // ... 更多状态在FSM模块中定义
}

// ========== 重试策略（阶段3预留） ==========

export interface RetryPolicy {
  maxAttempts: number;
  backoffStrategy: 'fixed' | 'exponential' | 'linear';
  baseDelay: number;
  maxDelay: number;
  retryableErrors?: string[];
}

// ========== 工具函数 ==========

/**
 * 根据联系人等级获取优先级
 */
export function getPriorityForContact(
  contactLevel: 'vip' | 'important' | 'normal' | 'low'
): Priority {
  switch (contactLevel) {
    case 'vip':
      return Priority.HIGH;
    case 'important':
      return Priority.NORMAL;
    case 'normal':
      return Priority.NORMAL;
    case 'low':
      return Priority.LOW;
    default:
      return Priority.NORMAL;
  }
}

/**
 * 生成唯一Intent ID
 */
export function generateIntentId(): string {
  return `intent_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * 生成追踪ID
 */
export function generateTraceId(): string {
  return `trace_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * 验证Intent格式
 */
export function validateIntent(intent: Intent): boolean {
  if (!intent.id || !intent.type || !intent.payload) {
    return false;
  }
  
  if (!Object.values(IntentType).includes(intent.type)) {
    return false;
  }
  
  if (typeof intent.priority !== 'number' || intent.priority < 0 || intent.priority > 4) {
    return false;
  }
  
  return true;
}
