# FSM 状态机与特征码管理

## 一、设计背景

**核心挑战**：微信使用自绘UI，没有标准的控件ID，需要通过特征码识别界面状态。

**设计目标**：
1. 准确识别当前屏幕状态
2. 特征码易于管理和更新
3. 支持微信版本变化
4. 降级策略保证鲁棒性

---

## 二、FSM 状态定义

```typescript
// perception/FSMState.ts

export enum FSMState {
  // 系统状态
  UNKNOWN = 'UNKNOWN',
  DESKTOP = 'DESKTOP',
  LOCK_SCREEN = 'LOCK_SCREEN',
  
  // 微信主要状态
  WECHAT_MAIN = 'WECHAT_MAIN',          // 主聊天列表
  WECHAT_CONTACTS = 'WECHAT_CONTACTS',  // 通讯录
  WECHAT_DISCOVER = 'WECHAT_DISCOVER',  // 发现页
  WECHAT_ME = 'WECHAT_ME',              // 我的页面
  
  // 聊天相关
  CONVERSATION = 'CONVERSATION',         // 对话窗口
  SEARCH_PAGE = 'SEARCH_PAGE',           // 搜索页
  SEARCH_RESULTS = 'SEARCH_RESULTS',     // 搜索结果
  INPUT_ACTIVE = 'INPUT_ACTIVE',         // 输入框激活
  
  // 弹窗
  POPUP_UPDATE = 'POPUP_UPDATE',         // 更新弹窗
  POPUP_AD = 'POPUP_AD',                 // 广告
  POPUP_UNKNOWN = 'POPUP_UNKNOWN',       // 未知弹窗
  
  // 其他
  MOMENTS = 'MOMENTS',                   // 朋友圈
  MINI_PROGRAM = 'MINI_PROGRAM',         // 小程序（阶段3）
}

export interface StateContext {
  currentState: FSMState;
  previousState: FSMState;
  stateHistory: FSMState[];
  timestamp: number;
  metadata: Record<string, any>;
}

export interface StateTransition {
  from: FSMState;
  to: FSMState;
  action: string;
  condition?: () => boolean;
}
```

---

## 三、特征码设计

### 3.1 特征码类型

```typescript
// perception/FeatureCode.ts

export interface FeatureCode {
  id: string;                    // 特征码ID
  name: string;                  // 描述性名称
  type: FeatureType;             // 类型
  value: string | number[] | ImageDescriptor;
  confidence: number;            // 置信度阈值 0-1
  priority: number;              // 优先级（越小越优先）
  version?: string;              // 适用微信版本
  fallback?: FeatureCode[];      // 降级备选
}

export enum FeatureType {
  TEXT = 'text',                 // 文本匹配
  ID = 'id',                     // 控件ID（AccessibilityService）
  BOUNDS = 'bounds',             // 坐标范围
  IMAGE = 'image',               // 图像模板匹配
  COMPOSITE = 'composite',       // 复合特征
  DESC = 'desc',                 // 控件描述
}

export interface ImageDescriptor {
  template: string;              // 模板图片路径
  threshold: number;             // 匹配阈值 0-1
  region?: Rect;                 // 搜索区域
  method?: 'SQDIFF' | 'CCOEFF' | 'CCORR';  // 匹配算法
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
```

### 3.2 特征码配置示例

```json
{
  "version": "wechat_8.0.x",
  "states": {
    "WECHAT_MAIN": [
      {
        "id": "main_title",
        "name": "微信标题",
        "type": "text",
        "value": "微信",
        "confidence": 0.9,
        "priority": 1
      },
      {
        "id": "main_search",
        "name": "搜索图标",
        "type": "image",
        "value": {
          "template": "assets/templates/search_icon.png",
          "threshold": 0.85,
          "region": { "x": 900, "y": 50, "width": 100, "height": 100 }
        },
        "confidence": 0.85,
        "priority": 2,
        "fallback": [
          {
            "id": "main_search_text",
            "type": "text",
            "value": "搜索",
            "confidence": 0.8
          }
        ]
      },
      {
        "id": "main_tab_wechat",
        "name": "微信Tab",
        "type": "bounds",
        "value": [50, 1800, 200, 1900],
        "confidence": 0.7,
        "priority": 3
      }
    ],
    
    "CONVERSATION": [
      {
        "id": "conv_input",
        "name": "输入框",
        "type": "desc",
        "value": "输入",
        "confidence": 0.9,
        "priority": 1
      },
      {
        "id": "conv_send",
        "name": "发送按钮",
        "type": "text",
        "value": "发送",
        "confidence": 0.95,
        "priority": 1
      }
    ],
    
    "SEARCH_PAGE": [
      {
        "id": "search_input",
        "name": "搜索输入框",
        "type": "id",
        "value": "com.tencent.mm:id/bhn",
        "confidence": 0.95,
        "priority": 1,
        "version": "8.0.33"
      }
    ]
  }
}
```

---

## 四、特征码管理器

```typescript
// perception/FeatureCodeManager.ts

export class FeatureCodeManager {
  private features: Map<string, FeatureCode> = new Map();
  private stateFeatures: Map<FSMState, FeatureCode[]> = new Map();
  private version: string = '';
  
  /**
   * 加载特征码配置
   */
  async loadFromConfig(configPath: string): Promise<void> {
    const config = JSON.parse(await files.read(configPath));
    this.version = config.version;
    
    for (const [stateName, features] of Object.entries(config.states)) {
      const state = stateName as FSMState;
      const codes: FeatureCode[] = [];
      
      for (const feature of features as any[]) {
        this.features.set(feature.id, feature);
        codes.push(feature);
      }
      
      // 按优先级排序
      codes.sort((a, b) => a.priority - b.priority);
      this.stateFeatures.set(state, codes);
    }
    
    console.log(`[FeatureCodeManager] Loaded ${this.features.size} features`);
  }
  
  /**
   * 获取状态的特征码
   */
  getFeaturesForState(state: FSMState): FeatureCode[] {
    return this.stateFeatures.get(state) || [];
  }
  
  /**
   * 根据ID获取特征码
   */
  getFeature(id: string): FeatureCode | undefined {
    return this.features.get(id);
  }
  
  /**
   * 热更新特征码（阶段3）
   */
  async updateFeature(id: string, feature: FeatureCode): Promise<void> {
    this.features.set(id, feature);
    // 触发重新加载
    this.emit('feature-updated', id);
  }
  
  /**
   * 导出当前配置（用于备份）
   */
  exportConfig(): any {
    const states: any = {};
    
    for (const [state, features] of this.stateFeatures.entries()) {
      states[state] = features;
    }
    
    return {
      version: this.version,
      states,
    };
  }
}
```

---

## 五、FSM 状态机实现

```typescript
// perception/FSM.ts

export class FSM {
  private currentState: FSMState = FSMState.UNKNOWN;
  private stateHistory: FSMState[] = [];
  private featureManager: FeatureCodeManager;
  private runtime: InteractionRuntime;
  private transitions: Map<string, StateTransition> = new Map();
  
  constructor(featureManager: FeatureCodeManager, runtime: InteractionRuntime) {
    this.featureManager = featureManager;
    this.runtime = runtime;
    this.initTransitions();
  }
  
  /**
   * 识别当前状态
   * 核心方法：遍历所有可能状态，匹配特征码
   */
  async recognizeState(): Promise<FSMState> {
    console.log('[FSM] Recognizing state...');
    
    // 获取屏幕快照
    const snapshot = await this.runtime.captureScreen();
    
    // 按优先级遍历状态
    const candidateStates = this.getPrioritizedStates();
    
    for (const state of candidateStates) {
      const features = this.featureManager.getFeaturesForState(state);
      const matchScore = await this.matchFeatures(snapshot, features);
      
      if (matchScore >= 0.7) {  // 阈值可配置
        console.log(`[FSM] Matched: ${state} (score: ${matchScore.toFixed(2)})`);
        this.updateState(state);
        return state;
      }
    }
    
    console.warn('[FSM] No state matched, fallback to UNKNOWN');
    this.updateState(FSMState.UNKNOWN);
    return FSMState.UNKNOWN;
  }
  
  /**
   * 匹配特征码
   */
  private async matchFeatures(
    snapshot: ScreenSnapshot,
    features: FeatureCode[]
  ): Promise<number> {
    if (features.length === 0) return 0;
    
    let totalScore = 0;
    let matchedCount = 0;
    
    for (const feature of features) {
      const matched = await this.matchSingleFeature(snapshot, feature);
      if (matched) {
        totalScore += feature.confidence;
        matchedCount++;
      }
    }
    
    // 至少匹配50%的特征
    if (matchedCount < features.length * 0.5) {
      return 0;
    }
    
    return totalScore / features.length;
  }
  
  /**
   * 匹配单个特征
   */
  private async matchSingleFeature(
    snapshot: ScreenSnapshot,
    feature: FeatureCode
  ): Promise<boolean> {
    try {
      switch (feature.type) {
        case FeatureType.TEXT:
          return this.runtime.findText(feature.value as string) !== null;
        
        case FeatureType.ID:
          return this.runtime.findById(feature.value as string) !== null;
        
        case FeatureType.DESC:
          return this.runtime.findByDesc(feature.value as string) !== null;
        
        case FeatureType.BOUNDS:
          const bounds = feature.value as number[];
          return this.runtime.checkRegionHasContent(bounds);
        
        case FeatureType.IMAGE:
          const imgDesc = feature.value as ImageDescriptor;
          return await this.runtime.matchTemplate(
            imgDesc.template,
            imgDesc.threshold,
            imgDesc.region
          );
        
        case FeatureType.COMPOSITE:
          // 复合特征：递归匹配fallback
          if (feature.fallback) {
            return await this.matchFeatures(snapshot, feature.fallback) > 0.5;
          }
          return false;
        
        default:
          return false;
      }
    } catch (error) {
      console.warn(`[FSM] Feature match error: ${feature.id}`, error);
      return false;
    }
  }
  
  /**
   * 更新状态
   */
  private updateState(newState: FSMState): void {
    if (newState !== this.currentState) {
      this.stateHistory.push(this.currentState);
      
      // 限制历史长度
      if (this.stateHistory.length > 50) {
        this.stateHistory.shift();
      }
      
      const previousState = this.currentState;
      this.currentState = newState;
      
      console.log(`[FSM] State transition: ${previousState} -> ${newState}`);
      this.emit('state-changed', { from: previousState, to: newState });
    }
  }
  
  /**
   * 获取当前状态
   */
  getCurrentState(): FSMState {
    return this.currentState;
  }
  
  /**
   * 获取状态上下文
   */
  getContext(): StateContext {
    return {
      currentState: this.currentState,
      previousState: this.stateHistory[this.stateHistory.length - 1] || FSMState.UNKNOWN,
      stateHistory: [...this.stateHistory],
      timestamp: Date.now(),
      metadata: {},
    };
  }
  
  /**
   * 状态优先级排序
   * 高频状态优先匹配，提升性能
   */
  private getPrioritizedStates(): FSMState[] {
    return [
      // 高频状态
      FSMState.CONVERSATION,
      FSMState.WECHAT_MAIN,
      FSMState.INPUT_ACTIVE,
      
      // 弹窗（优先识别，避免卡住）
      FSMState.POPUP_UPDATE,
      FSMState.POPUP_AD,
      
      // 搜索相关
      FSMState.SEARCH_PAGE,
      FSMState.SEARCH_RESULTS,
      
      // 其他常用状态
      FSMState.WECHAT_CONTACTS,
      FSMState.WECHAT_DISCOVER,
      FSMState.MOMENTS,
      
      // 低频状态
      FSMState.WECHAT_ME,
      FSMState.DESKTOP,
    ];
  }
  
  /**
   * 初始化状态转换规则
   */
  private initTransitions(): void {
    // 定义合法转换
    this.addTransition({
      from: FSMState.WECHAT_MAIN,
      to: FSMState.SEARCH_PAGE,
      action: 'click_search',
    });
    
    this.addTransition({
      from: FSMState.SEARCH_PAGE,
      to: FSMState.SEARCH_RESULTS,
      action: 'type_query',
    });
    
    this.addTransition({
      from: FSMState.SEARCH_RESULTS,
      to: FSMState.CONVERSATION,
      action: 'select_contact',
    });
    
    // 可以从任意状态返回主页
    for (const state of Object.values(FSMState)) {
      this.addTransition({
        from: state,
        to: FSMState.WECHAT_MAIN,
        action: 'press_back',
      });
    }
  }
  
  private addTransition(transition: StateTransition): void {
    const key = `${transition.from}->${transition.to}`;
    this.transitions.set(key, transition);
  }
  
  /**
   * 验证状态转换是否合法
   */
  isTransitionValid(from: FSMState, to: FSMState): boolean {
    const key = `${from}->${to}`;
    return this.transitions.has(key);
  }
}
```

---

## 六、特征码最佳实践

### 6.1 多特征冗余

```json
{
  "WECHAT_MAIN": [
    {"id": "f1", "type": "text", "value": "微信", "priority": 1},
    {"id": "f2", "type": "image", "value": {...}, "priority": 2},
    {"id": "f3", "type": "bounds", "value": [...], "priority": 3}
  ]
}
```

每个状态配置3-5个特征，匹配任意一个即可。

### 6.2 降级策略

```json
{
  "id": "main_search",
  "type": "image",
  "value": {...},
  "fallback": [
    {"type": "text", "value": "搜索"},
    {"type": "bounds", "value": [900, 50, 1000, 150]}
  ]
}
```

图像匹配失败时，尝试文本或坐标。

### 6.3 版本管理

```json
{
  "id": "search_input",
  "type": "id",
  "value": "com.tencent.mm:id/bhn",
  "version": "8.0.33",
  "fallback": [
    {
      "type": "id",
      "value": "com.tencent.mm:id/old_id",
      "version": "8.0.30"
    }
  ]
}
```

---

## 七、性能优化

### 7.1 缓存机制

```typescript
class FSM {
  private stateCache: Map<string, FSMState> = new Map();
  private cacheExpiry: number = 1000;  // 1秒
  
  async recognizeState(): Promise<FSMState> {
    const cacheKey = await this.getScreenHash();
    const cached = this.stateCache.get(cacheKey);
    
    if (cached) {
      return cached;
    }
    
    const state = await this.recognizeStateInternal();
    this.stateCache.set(cacheKey, state);
    
    // 定期清理
    setTimeout(() => this.stateCache.delete(cacheKey), this.cacheExpiry);
    
    return state;
  }
}
```

### 7.2 优先级优化

高频状态优先匹配，降低平均识别时间。

---

## 八、配置目录结构

```
config/
├── feature_codes/
│   ├── wechat_8.0.33.json    # 微信8.0.33特征码
│   ├── wechat_8.0.30.json    # 旧版本
│   └── default.json           # 默认配置
├── templates/                 # 图像模板
│   ├── search_icon.png
│   ├── send_button.png
│   └── more_button.png
└── fsm_config.json           # FSM配置
```

---

## 九、阶段3预留

- 特征码热更新（远程下发）
- A/B测试（多组特征码对比）
- 自动特征学习（基于反馈优化）
- 多版本并存管理
