# Behavior 行为合成层

## 一、核心职责

Behavior Synthesizer 负责将高层Intent转化为"像人一样"的微行为序列：

1. **行为序列生成**：将"发送消息"分解为（搜索→选择→输入→发送）
2. **原子操作封装**：humanized_click/swipe/type
3. **HBM采样集成**：为每个动作注入人类特征
4. **错误模拟**：偶尔打错字、误触、重试
5. **路径多样性**：同一目标有多种达成方式

---

## 二、核心数据结构

```typescript
// behavior/types.ts

/**
 * 行为序列：一系列原子动作
 */
export interface BehaviorSequence {
  id: string;
  intent: Intent;
  actions: Action[];
  estimatedDuration: number;
}

/**
 * 原子动作
 */
export interface Action {
  type: ActionType;
  params: any;
  description: string;
  optional?: boolean;        // 可选动作（如"分心"行为）
}

export enum ActionType {
  CLICK = 'click',
  SWIPE = 'swipe',
  TYPE = 'type',
  WAIT = 'wait',
  READ = 'read',
  CHECK_STATE = 'check_state',
  SCROLL = 'scroll',
  BACK = 'back',
  HOME = 'home',
}
```

---

## 三、BehaviorSynthesizer 实现

```typescript
// behavior/BehaviorSynthesizer.ts

export class BehaviorSynthesizer {
  private hbm: HBMEngine;
  private fsm: FSM;
  private runtime: InteractionRuntime;
  private actionPlanner: ActionPlanner;
  
  constructor(deps: BehaviorSynthDeps) {
    this.hbm = deps.hbm;
    this.fsm = deps.fsm;
    this.runtime = deps.runtime;
    this.actionPlanner = new ActionPlanner(deps.fsm);
  }
  
  /**
   * 执行Intent
   */
  async execute(intent: Intent): Promise<any> {
    console.log(`[BehaviorSynth] Executing intent: ${intent.type}`);
    
    // 1. 生成行为序列
    const sequence = await this.synthesize(intent);
    
    // 2. 执行序列
    const result = await this.executeSequence(sequence);
    
    return result;
  }
  
  /**
   * 合成行为序列
   */
  private async synthesize(intent: Intent): Promise<BehaviorSequence> {
    const currentState = this.fsm.getCurrentState();
    
    switch (intent.type) {
      case IntentType.SEND_MESSAGE:
        return this.synthesizeSendMessage(intent, currentState);
      
      case IntentType.READ_MESSAGE:
        return this.synthesizeReadMessage(intent, currentState);
      
      case IntentType.OPEN_CONVERSATION:
        return this.synthesizeOpenConversation(intent, currentState);
      
      case IntentType.IDLE_BROWSE:
        return this.synthesizeIdleBrowse(intent, currentState);
      
      default:
        throw new Error(`Unsupported intent type: ${intent.type}`);
    }
  }
  
  /**
   * 合成"发送消息"行为
   */
  private async synthesizeSendMessage(
    intent: Intent,
    currentState: FSMState
  ): Promise<BehaviorSequence> {
    const payload = intent.payload as SendMessagePayload;
    const actions: Action[] = [];
    
    // === 阶段1：导航到对话窗口 ===
    if (currentState !== FSMState.CONVERSATION) {
      // 选择路径：搜索 or 列表
      const path = this.actionPlanner.planPathToConversation(
        currentState,
        payload.contact
      );
      actions.push(...path);
    }
    
    // === 阶段2：确认是否正确联系人 ===
    actions.push({
      type: ActionType.CHECK_STATE,
      params: { expectedState: FSMState.CONVERSATION },
      description: '确认进入对话窗口',
    });
    
    // === 阶段3：阅读最近消息（可选） ===
    if (Math.random() < 0.6) {  // 60%概率阅读
      actions.push({
        type: ActionType.READ,
        params: { duration: 'auto' },
        description: '阅读最近消息',
        optional: true,
      });
    }
    
    // === 阶段4：思考停顿 ===
    actions.push({
      type: ActionType.WAIT,
      params: { reason: 'thinking' },
      description: '思考要回复的内容',
    });
    
    // === 阶段5：点击输入框 ===
    actions.push({
      type: ActionType.CLICK,
      params: {
        target: 'input_box',
        feature: 'conv_input',
      },
      description: '点击输入框',
    });
    
    // === 阶段6：输入消息 ===
    actions.push({
      type: ActionType.TYPE,
      params: {
        text: payload.message.text,
        simulateErrors: true,
      },
      description: '输入消息内容',
    });
    
    // === 阶段7：检查内容（可选） ===
    if (Math.random() < 0.4) {  // 40%概率检查
      actions.push({
        type: ActionType.WAIT,
        params: { reason: 'checking', duration: [500, 2000] },
        description: '检查输入内容',
        optional: true,
      });
    }
    
    // === 阶段8：发送 ===
    actions.push({
      type: ActionType.CLICK,
      params: {
        target: 'send_button',
        feature: 'conv_send',
      },
      description: '点击发送按钮',
    });
    
    // === 阶段9：确认发送成功 ===
    actions.push({
      type: ActionType.WAIT,
      params: { reason: 'confirm_sent', duration: [1000, 2000] },
      description: '确认消息已发送',
    });
    
    return {
      id: `seq_${Date.now()}`,
      intent,
      actions,
      estimatedDuration: this.estimateDuration(actions),
    };
  }
  
  /**
   * 合成"读取消息"行为
   */
  private async synthesizeReadMessage(
    intent: Intent,
    currentState: FSMState
  ): Promise<BehaviorSequence> {
    const actions: Action[] = [];
    
    // 1. 导航到主页
    if (currentState !== FSMState.WECHAT_MAIN) {
      actions.push({
        type: ActionType.BACK,
        params: {},
        description: '返回主页',
      });
    }
    
    // 2. 点击未读会话
    actions.push({
      type: ActionType.CLICK,
      params: {
        target: 'unread_conversation',
        findByText: true,
      },
      description: '点击未读会话',
    });
    
    // 3. 阅读消息
    actions.push({
      type: ActionType.READ,
      params: { duration: 'auto' },
      description: '阅读消息内容',
    });
    
    // 4. 可选：滚动查看历史
    if (Math.random() < 0.3) {
      actions.push({
        type: ActionType.SCROLL,
        params: { direction: 'up', distance: 300 },
        description: '查看历史消息',
        optional: true,
      });
    }
    
    return {
      id: `seq_${Date.now()}`,
      intent,
      actions,
      estimatedDuration: this.estimateDuration(actions),
    };
  }
  
  /**
   * 合成"空闲浏览"行为
   */
  private async synthesizeIdleBrowse(
    intent: Intent,
    currentState: FSMState
  ): Promise<BehaviorSequence> {
    const payload = intent.payload as IdleBrowsePayload;
    const actions: Action[] = [];
    
    // 随机选择浏览目标
    const targets = ['moments', 'discover', 'channels'];
    const target = payload.target === 'random' 
      ? targets[Math.floor(Math.random() * targets.length)]
      : payload.target;
    
    // 1. 导航到目标
    actions.push({
      type: ActionType.CLICK,
      params: { target: `tab_${target}` },
      description: `切换到${target}`,
    });
    
    // 2. 随机滚动
    const scrollCount = Math.floor(Math.random() * 5) + 2;
    for (let i = 0; i < scrollCount; i++) {
      actions.push({
        type: ActionType.SCROLL,
        params: {
          direction: 'down',
          distance: Math.random() * 500 + 300,
        },
        description: '滚动浏览',
      });
      
      actions.push({
        type: ActionType.WAIT,
        params: { duration: [1000, 3000] },
        description: '停留查看',
      });
    }
    
    // 3. 返回
    actions.push({
      type: ActionType.BACK,
      params: {},
      description: '返回主页',
    });
    
    return {
      id: `seq_${Date.now()}`,
      intent,
      actions,
      estimatedDuration: this.estimateDuration(actions),
    };
  }
  
  /**
   * 执行行为序列
   */
  private async executeSequence(sequence: BehaviorSequence): Promise<any> {
    console.log(`[BehaviorSynth] Executing sequence with ${sequence.actions.length} actions`);
    
    const results: any[] = [];
    
    for (const action of sequence.actions) {
      // 跳过可选动作（根据概率）
      if (action.optional && Math.random() > 0.5) {
        console.log(`[BehaviorSynth] Skipped optional action: ${action.description}`);
        continue;
      }
      
      console.log(`[BehaviorSynth] Executing: ${action.description}`);
      
      try {
        const result = await this.executeAction(action);
        results.push(result);
      } catch (error) {
        console.error(`[BehaviorSynth] Action failed: ${action.description}`, error);
        throw error;
      }
    }
    
    return { sequence, results };
  }
  
  /**
   * 执行单个动作
   */
  private async executeAction(action: Action): Promise<any> {
    switch (action.type) {
      case ActionType.CLICK:
        return this.executeClick(action.params);
      
      case ActionType.SWIPE:
        return this.executeSwipe(action.params);
      
      case ActionType.TYPE:
        return this.executeType(action.params);
      
      case ActionType.WAIT:
        return this.executeWait(action.params);
      
      case ActionType.READ:
        return this.executeRead(action.params);
      
      case ActionType.CHECK_STATE:
        return this.executeCheckState(action.params);
      
      case ActionType.SCROLL:
        return this.executeScroll(action.params);
      
      case ActionType.BACK:
        return this.executeBack();
      
      default:
        throw new Error(`Unknown action type: ${action.type}`);
    }
  }
  
  /**
   * 执行点击（humanized）
   */
  private async executeClick(params: any): Promise<void> {
    // 1. HBM采样
    const clickParams = this.hbm.sample('click');
    
    // 2. 定位目标
    let target;
    if (params.feature) {
      target = await this.runtime.findByFeature(params.feature);
    } else if (params.findByText) {
      target = await this.runtime.findText(params.target);
    }
    
    if (!target) {
      throw new Error(`Target not found: ${params.target}`);
    }
    
    // 3. 前置延迟
    await this.sleep(clickParams.preDelay);
    
    // 4. 执行点击（带偏移）
    await this.runtime.click(
      target.x + clickParams.offsetX,
      target.y + clickParams.offsetY,
      clickParams.pressDuration
    );
    
    // 5. 后置延迟
    await this.sleep(clickParams.postDelay);
  }
  
  /**
   * 执行打字（humanized）
   */
  private async executeType(params: any): Promise<void> {
    const text = params.text;
    const typingParams = this.hbm.sample('typing', { textLength: text.length });
    
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      
      // 模拟打错字
      if (params.simulateErrors && Math.random() < typingParams.errorRate) {
        // 打错
        const wrongChar = this.getRandomChar();
        await this.runtime.typeChar(wrongChar);
        await this.sleep(150);
        
        // 发现错误
        await this.sleep(200);
        
        // 回删
        await this.runtime.pressBackspace();
        await this.sleep(100);
      }
      
      // 正确输入
      await this.runtime.typeChar(char);
      
      // 字符间延迟
      await this.sleep(typingParams.charDelays[i]);
      
      // 词间停顿
      if (char === ' ' || char === '，' || char === '。') {
        await this.sleep(typingParams.wordPause);
      }
    }
  }
  
  /**
   * 执行等待
   */
  private async executeWait(params: any): Promise<void> {
    let duration: number;
    
    if (params.duration) {
      if (Array.isArray(params.duration)) {
        const [min, max] = params.duration;
        duration = min + Math.random() * (max - min);
      } else {
        duration = params.duration;
      }
    } else {
      // 根据reason采样
      const waitParams = this.hbm.sample(params.reason || 'thinking');
      duration = waitParams.duration;
    }
    
    await this.sleep(duration);
  }
  
  /**
   * 执行阅读
   */
  private async executeRead(params: any): Promise<void> {
    // 获取消息内容长度
    const textLength = await this.runtime.getVisibleTextLength();
    
    const readParams = this.hbm.sample('reading', { textLength });
    
    // 模拟滚动阅读
    if (readParams.needScroll) {
      for (let i = 0; i < readParams.scrollCount; i++) {
        await this.sleep(readParams.duration / readParams.scrollCount);
        await this.runtime.scroll('up', 100);
      }
    } else {
      await this.sleep(readParams.duration);
    }
  }
  
  /**
   * 执行状态检查
   */
  private async executeCheckState(params: any): Promise<void> {
    const currentState = await this.fsm.recognizeState();
    
    if (params.expectedState && currentState !== params.expectedState) {
      throw new Error(`State mismatch: expected ${params.expectedState}, got ${currentState}`);
    }
  }
  
  /**
   * 执行滚动
   */
  private async executeScroll(params: any): Promise<void> {
    const swipeParams = this.hbm.sample('swipe', { distance: params.distance });
    
    await this.runtime.swipe(
      params.direction,
      params.distance,
      swipeParams
    );
  }
  
  /**
   * 执行返回
   */
  private async executeBack(): Promise<void> {
    await this.runtime.pressBack();
    await this.sleep(500);
  }
  
  /**
   * 估算执行时长
   */
  private estimateDuration(actions: Action[]): number {
    let total = 0;
    
    for (const action of actions) {
      switch (action.type) {
        case ActionType.CLICK:
          total += 500;
          break;
        case ActionType.TYPE:
          total += (action.params.text?.length || 10) * 150;
          break;
        case ActionType.WAIT:
          total += 2000;
          break;
        case ActionType.READ:
          total += 3000;
          break;
        default:
          total += 1000;
      }
    }
    
    return total;
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  
  private getRandomChar(): string {
    const chars = 'abcdefghijklmnopqrstuvwxyz';
    return chars[Math.floor(Math.random() * chars.length)];
  }
}
```

---

## 四、Action Planner（路径规划）

```typescript
// behavior/ActionPlanner.ts

export class ActionPlanner {
  private fsm: FSM;
  
  constructor(fsm: FSM) {
    this.fsm = fsm;
  }
  
  /**
   * 规划到对话窗口的路径
   */
  planPathToConversation(
    currentState: FSMState,
    contact: ContactIdentifier
  ): Action[] {
    const actions: Action[] = [];
    
    // 首先返回主页
    if (currentState !== FSMState.WECHAT_MAIN) {
      actions.push({
        type: ActionType.BACK,
        params: {},
        description: '返回微信主页',
      });
    }
    
    // 选择查找方式：搜索 or 列表
    const useSearch = Math.random() < 0.7;  // 70%概率用搜索
    
    if (useSearch) {
      // 方案A：搜索
      actions.push({
        type: ActionType.CLICK,
        params: { target: 'search_icon', feature: 'main_search' },
        description: '点击搜索',
      });
      
      actions.push({
        type: ActionType.TYPE,
        params: { text: contact.name || contact.remarkName },
        description: '输入联系人名称',
      });
      
      actions.push({
        type: ActionType.WAIT,
        params: { duration: [500, 1000] },
        description: '等待搜索结果',
      });
      
      actions.push({
        type: ActionType.CLICK,
        params: { target: 'search_result_first' },
        description: '点击第一个结果',
      });
    } else {
      // 方案B：从列表点击
      actions.push({
        type: ActionType.CLICK,
        params: {
          findByText: true,
          target: contact.name || contact.remarkName,
        },
        description: '从列表点击联系人',
      });
    }
    
    return actions;
  }
}
```

---

## 五、使用示例

```typescript
// 初始化
const behaviorSynth = new BehaviorSynthesizer({
  hbm,
  fsm,
  runtime,
});

// 执行Intent
const intent: Intent = {
  id: 'intent_001',
  type: IntentType.SEND_MESSAGE,
  payload: {
    contact: { name: '张三' },
    message: { type: 'text', text: '你好' },
  },
  // ...
};

const result = await behaviorSynth.execute(intent);
```

---

## 六、配置文件

```json
{
  "behavior": {
    "enableErrorSimulation": true,
    "optionalActionProbability": 0.5,
    "pathDiversityEnabled": true,
    "searchProbability": 0.7
  }
}
```

---

## 七、阶段3预留

- 行为序列学习（从真实操作学习）
- 更复杂的路径规划（A*算法）
- 多模态支持（语音输入、图片发送）

---

## 八、总结

Behavior层是"执行大脑"：

- **序列化**：将Intent分解为微行为
- **拟人化**：HBM采样注入人类特征
- **多样化**：同一目标多种路径
- **鲁棒性**：错误处理和状态检查
