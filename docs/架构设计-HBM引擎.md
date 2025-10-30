# HBM 引擎（人类行为模型）

## 一、设计理念

HBM（Human Behavior Model）引擎的核心目标：**让RPA表现得像一个具体的"人"，而非抽象的"机器"**。

通过参数化的人格画像，为每个行为动作采样生成符合人类特征的参数（延迟、速度、偏移、错误率等）。

---

## 二、HBM 画像定义

### 2.1 完整画像结构

```typescript
// hbm/Profile.ts

export interface HBMProfile {
  id: string;
  name: string;
  description: string;
  
  personality: Personality;      // 性格特征
  typingSkill: TypingSkill;      // 打字能力
  socialStyle: SocialStyle;      // 社交风格
  schedule: Schedule;            // 作息时间
  riskProfile: RiskProfile;      // 风险偏好
}

/**
 * 性格特征
 * 影响行为的随机性和节奏
 */
export interface Personality {
  cautiousness: number;       // 谨慎度 0-1（越高越慢）
  impulsiveness: number;      // 冲动度 0-1（越高越随机）
  attentiveness: number;      // 专注度 0-1（越高错误率越低）
  patience: number;           // 耐心度 0-1（越高等待越长）
}

/**
 * 打字能力
 */
export interface TypingSkill {
  speed: number;              // 字符/分钟 (60-200)
  errorRate: number;          // 打错率 0-1 (0.01-0.05)
  backspaceRate: number;      // 回删修正率 0-1 (0.3-0.7)
  pauseBetweenWords: [number, number];    // 词间停顿范围 [min, max] ms
  pauseBetweenSentences: [number, number]; // 句间停顿范围 [min, max] ms
  thinkingPause: [number, number];        // 思考停顿 [min, max] ms
}

/**
 * 社交风格
 */
export interface SocialStyle {
  responseSpeed: ResponseSpeed;
  messageStyle: MessageStyle;
  emojiFrequency: number;     // 表情使用频率 0-1
  punctuationStyle: 'formal' | 'casual' | 'minimal';
}

export enum ResponseSpeed {
  INSTANT = 'instant',        // 秒回 (0-30s)
  QUICK = 'quick',            // 快速 (30s-2min)
  NORMAL = 'normal',          // 正常 (2-10min)
  SLOW = 'slow',              // 较慢 (10-30min)
  DELAYED = 'delayed',        // 延迟 (30min+)
}

export enum MessageStyle {
  CONCISE = 'concise',        // 简洁
  NORMAL = 'normal',          // 正常
  VERBOSE = 'verbose',        // 详细
}

/**
 * 作息时间
 */
export interface Schedule {
  workDays: number[];         // 工作日 [1,2,3,4,5] (1=周一)
  workHours: [number, number]; // 工作时间 [9, 18]
  lunchBreak: [number, number]; // 午休 [12, 13]
  sleepHours: [number, number]; // 睡眠 [23, 7]
  peakActivityHours: number[]; // 活跃高峰 [9, 10, 14, 15]
}

/**
 * 风险偏好（阶段3）
 */
export interface RiskProfile {
  maxMessagesPerHour: number;
  maxMessagesPerDay: number;
  cooldownBetweenMessages: number;  // ms
  avoidNightActivity: boolean;
}
```

### 2.2 预设画像示例

```json
{
  "profiles": [
    {
      "id": "cautious",
      "name": "谨慎型",
      "personality": {
        "cautiousness": 0.8,
        "impulsiveness": 0.2,
        "attentiveness": 0.9,
        "patience": 0.8
      },
      "typingSkill": {
        "speed": 100,
        "errorRate": 0.01,
        "backspaceRate": 0.5,
        "pauseBetweenWords": [100, 300],
        "pauseBetweenSentences": [800, 2000],
        "thinkingPause": [2000, 5000]
      },
      "socialStyle": {
        "responseSpeed": "normal",
        "messageStyle": "normal",
        "emojiFrequency": 0.2,
        "punctuationStyle": "formal"
      },
      "schedule": {
        "workDays": [1, 2, 3, 4, 5],
        "workHours": [9, 18],
        "lunchBreak": [12, 13],
        "sleepHours": [23, 7],
        "peakActivityHours": [10, 14, 16]
      }
    },
    {
      "id": "casual",
      "name": "随性型",
      "personality": {
        "cautiousness": 0.4,
        "impulsiveness": 0.7,
        "attentiveness": 0.6,
        "patience": 0.5
      },
      "typingSkill": {
        "speed": 160,
        "errorRate": 0.03,
        "backspaceRate": 0.3,
        "pauseBetweenWords": [50, 150],
        "pauseBetweenSentences": [300, 1000],
        "thinkingPause": [500, 2000]
      },
      "socialStyle": {
        "responseSpeed": "quick",
        "messageStyle": "concise",
        "emojiFrequency": 0.6,
        "punctuationStyle": "casual"
      },
      "schedule": {
        "workDays": [1, 2, 3, 4, 5, 6],
        "workHours": [10, 20],
        "lunchBreak": [13, 14],
        "sleepHours": [1, 8],
        "peakActivityHours": [11, 15, 20]
      }
    }
  ]
}
```

---

## 三、HBM 引擎实现

```typescript
// hbm/HBMEngine.ts

export class HBMEngine {
  private currentProfile: HBMProfile;
  private profiles: Map<string, HBMProfile> = new Map();
  private sampler: BehaviorSampler;
  
  constructor() {
    this.sampler = new BehaviorSampler();
  }
  
  /**
   * 加载画像配置
   */
  async loadProfiles(configPath: string): Promise<void> {
    const config = JSON.parse(await files.read(configPath));
    
    for (const profile of config.profiles) {
      this.profiles.set(profile.id, profile);
    }
    
    // 设置默认画像
    this.currentProfile = this.profiles.get('cautious')!;
    console.log(`[HBM] Loaded ${this.profiles.size} profiles`);
  }
  
  /**
   * 切换画像
   */
  setProfile(profileId: string): void {
    const profile = this.profiles.get(profileId);
    if (profile) {
      this.currentProfile = profile;
      console.log(`[HBM] Switched to profile: ${profile.name}`);
    }
  }
  
  /**
   * 核心方法：为动作类型采样参数
   */
  sample(actionType: ActionType, context?: any): BehaviorParams {
    switch (actionType) {
      case 'click':
        return this.sampleClick(context);
      
      case 'swipe':
        return this.sampleSwipe(context);
      
      case 'typing':
        return this.sampleTyping(context);
      
      case 'reading':
        return this.sampleReading(context);
      
      case 'thinking':
        return this.sampleThinking(context);
      
      case 'idle':
        return this.sampleIdle(context);
      
      default:
        return this.sampleDefault();
    }
  }
  
  /**
   * 点击行为采样
   */
  private sampleClick(context?: any): ClickParams {
    const profile = this.currentProfile;
    
    return {
      // 位置偏移（高斯分布）
      offsetX: this.sampler.gaussian(0, 5),
      offsetY: this.sampler.gaussian(0, 5),
      
      // 按压时长（ms）
      pressDuration: this.sampler.uniform(50, 150),
      
      // 前置延迟（根据谨慎度）
      preDelay: this.sampler.uniform(
        100 * profile.personality.cautiousness,
        500 * profile.personality.cautiousness
      ),
      
      // 后置延迟
      postDelay: this.sampler.uniform(100, 300),
    };
  }
  
  /**
   * 滑动行为采样
   */
  private sampleSwipe(context?: any): SwipeParams {
    const profile = this.currentProfile;
    const distance = context?.distance || 500;
    
    return {
      // 速度（像素/ms）
      speed: this.sampler.uniform(0.5, 1.5),
      
      // 轨迹曲率（贝塞尔曲线控制点偏移）
      curvature: this.sampler.uniform(
        -20 * profile.personality.impulsiveness,
        20 * profile.personality.impulsiveness
      ),
      
      // 加速度模式
      acceleration: 'ease-in-out',
      
      // 前置延迟
      preDelay: this.sampler.uniform(100, 300),
    };
  }
  
  /**
   * 打字行为采样
   */
  private sampleTyping(context?: any): TypingParams {
    const skill = this.currentProfile.typingSkill;
    const textLength = context?.textLength || 10;
    
    // 计算每个字符的延迟
    const charDelays: number[] = [];
    for (let i = 0; i < textLength; i++) {
      const baseDelay = 60000 / skill.speed;  // 基础延迟
      
      // 添加随机抖动
      const jitter = this.sampler.uniform(-baseDelay * 0.3, baseDelay * 0.3);
      charDelays.push(Math.max(50, baseDelay + jitter));
    }
    
    return {
      charDelays,
      
      // 错误率
      errorRate: skill.errorRate,
      
      // 回删率
      backspaceRate: skill.backspaceRate,
      
      // 词间停顿
      wordPause: this.sampler.uniform(...skill.pauseBetweenWords),
      
      // 句间停顿
      sentencePause: this.sampler.uniform(...skill.pauseBetweenSentences),
      
      // 思考停顿
      thinkingPause: this.sampler.uniform(...skill.thinkingPause),
    };
  }
  
  /**
   * 阅读行为采样
   */
  private sampleReading(context?: any): ReadingParams {
    const textLength = context?.textLength || 100;
    const profile = this.currentProfile;
    
    // 阅读速度：300-500字/分钟
    const readingSpeed = this.sampler.uniform(300, 500);
    const baseDuration = (textLength / readingSpeed) * 60000;
    
    // 根据专注度调整
    const adjustedDuration = baseDuration / profile.personality.attentiveness;
    
    return {
      duration: this.sampler.uniform(
        adjustedDuration * 0.8,
        adjustedDuration * 1.2
      ),
      
      // 是否需要滚动查看
      needScroll: textLength > 200,
      
      // 滚动次数
      scrollCount: Math.ceil(textLength / 200),
    };
  }
  
  /**
   * 思考停顿采样
   */
  private sampleThinking(context?: any): ThinkingParams {
    const skill = this.currentProfile.typingSkill;
    
    return {
      duration: this.sampler.uniform(...skill.thinkingPause),
    };
  }
  
  /**
   * 空闲行为采样
   */
  private sampleIdle(context?: any): IdleParams {
    const profile = this.currentProfile;
    
    return {
      // 空闲浏览时长
      duration: this.sampler.uniform(
        10000 * profile.personality.patience,
        30000 * profile.personality.patience
      ),
      
      // 是否执行"分心"动作
      shouldDistract: Math.random() < 0.3,
    };
  }
  
  /**
   * 默认采样
   */
  private sampleDefault(): BehaviorParams {
    return {
      delay: this.sampler.uniform(100, 500),
    };
  }
  
  /**
   * 判断当前是否在工作时段
   */
  isWorkingHours(): boolean {
    const now = new Date();
    const schedule = this.currentProfile.schedule;
    
    const day = now.getDay();
    const hour = now.getHours();
    
    // 检查是否工作日
    if (!schedule.workDays.includes(day)) {
      return false;
    }
    
    // 检查是否工作时间
    const [workStart, workEnd] = schedule.workHours;
    if (hour < workStart || hour >= workEnd) {
      return false;
    }
    
    // 检查是否午休
    const [lunchStart, lunchEnd] = schedule.lunchBreak;
    if (hour >= lunchStart && hour < lunchEnd) {
      return false;
    }
    
    return true;
  }
  
  /**
   * 判断是否在睡眠时段
   */
  isSleepingHours(): boolean {
    const now = new Date();
    const [sleepStart, sleepEnd] = this.currentProfile.schedule.sleepHours;
    const hour = now.getHours();
    
    if (sleepStart > sleepEnd) {
      // 跨天（如23-7）
      return hour >= sleepStart || hour < sleepEnd;
    } else {
      return hour >= sleepStart && hour < sleepEnd;
    }
  }
  
  /**
   * 获取响应延迟（根据社交风格）
   */
  getResponseDelay(contactLevel: 'vip' | 'important' | 'normal' | 'low'): number {
    const style = this.currentProfile.socialStyle.responseSpeed;
    
    // 基础延迟范围
    let delayRange: [number, number];
    switch (style) {
      case ResponseSpeed.INSTANT:
        delayRange = [0, 30000];
        break;
      case ResponseSpeed.QUICK:
        delayRange = [30000, 120000];
        break;
      case ResponseSpeed.NORMAL:
        delayRange = [120000, 600000];
        break;
      case ResponseSpeed.SLOW:
        delayRange = [600000, 1800000];
        break;
      case ResponseSpeed.DELAYED:
        delayRange = [1800000, 3600000];
        break;
    }
    
    // 根据联系人等级调整
    const multiplier = contactLevel === 'vip' ? 0.5 :
                      contactLevel === 'important' ? 0.8 :
                      contactLevel === 'normal' ? 1.0 : 1.5;
    
    return this.sampler.uniform(
      delayRange[0] * multiplier,
      delayRange[1] * multiplier
    );
  }
}

/**
 * 行为参数类型
 */
export type BehaviorParams = 
  | ClickParams
  | SwipeParams
  | TypingParams
  | ReadingParams
  | ThinkingParams
  | IdleParams
  | Record<string, any>;

export interface ClickParams {
  offsetX: number;
  offsetY: number;
  pressDuration: number;
  preDelay: number;
  postDelay: number;
}

export interface SwipeParams {
  speed: number;
  curvature: number;
  acceleration: string;
  preDelay: number;
}

export interface TypingParams {
  charDelays: number[];
  errorRate: number;
  backspaceRate: number;
  wordPause: number;
  sentencePause: number;
  thinkingPause: number;
}

export interface ReadingParams {
  duration: number;
  needScroll: boolean;
  scrollCount: number;
}

export interface ThinkingParams {
  duration: number;
}

export interface IdleParams {
  duration: number;
  shouldDistract: boolean;
}
```

---

## 四、采样器实现

```typescript
// hbm/Sampler.ts

export class BehaviorSampler {
  /**
   * 均匀分布采样
   */
  uniform(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }
  
  /**
   * 高斯分布采样（Box-Muller变换）
   */
  gaussian(mean: number, stdDev: number): number {
    const u1 = Math.random();
    const u2 = Math.random();
    const z0 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return mean + z0 * stdDev;
  }
  
  /**
   * 泊松分布采样（用于时间间隔）
   */
  poisson(lambda: number): number {
    let L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    
    do {
      k++;
      p *= Math.random();
    } while (p > L);
    
    return k - 1;
  }
  
  /**
   * 指数分布采样
   */
  exponential(lambda: number): number {
    return -Math.log(1 - Math.random()) / lambda;
  }
  
  /**
   * Beta分布采样（用于0-1区间的偏态分布）
   */
  beta(alpha: number, beta: number): number {
    const x = this.gamma(alpha);
    const y = this.gamma(beta);
    return x / (x + y);
  }
  
  /**
   * Gamma分布采样（辅助函数）
   */
  private gamma(shape: number): number {
    // 简化实现，实际可用更精确的算法
    let sum = 0;
    for (let i = 0; i < shape; i++) {
      sum += -Math.log(Math.random());
    }
    return sum;
  }
}
```

---

## 五、使用示例

### 5.1 初始化

```typescript
const hbm = new HBMEngine();
await hbm.loadProfiles('config/hbm_profiles.json');
hbm.setProfile('cautious');
```

### 5.2 点击行为

```typescript
const clickParams = hbm.sample('click');
// {
//   offsetX: 3.2,
//   offsetY: -2.1,
//   pressDuration: 98,
//   preDelay: 234,
//   postDelay: 187
// }

await sleep(clickParams.preDelay);
await runtime.click(x + clickParams.offsetX, y + clickParams.offsetY);
await sleep(clickParams.pressDuration);
await sleep(clickParams.postDelay);
```

### 5.3 打字行为

```typescript
const text = "你好，关于明天的会议";
const typingParams = hbm.sample('typing', { textLength: text.length });

for (let i = 0; i < text.length; i++) {
  const char = text[i];
  
  // 模拟打错字
  if (Math.random() < typingParams.errorRate) {
    await runtime.typeChar(getRandomChar());
    await sleep(100);
    await runtime.pressBackspace();
  }
  
  await runtime.typeChar(char);
  await sleep(typingParams.charDelays[i]);
  
  // 词间停顿
  if (char === ' ' || char === '，') {
    await sleep(typingParams.wordPause);
  }
}
```

### 5.4 响应延迟

```typescript
const delay = hbm.getResponseDelay('vip');
console.log(`Will respond after ${delay}ms`);
await sleep(delay);
```

---

## 六、节律控制

```typescript
// hbm/RhythmController.ts

export class RhythmController {
  private hbm: HBMEngine;
  
  /**
   * 判断是否应该执行任务
   */
  shouldExecute(intent: Intent): boolean {
    // 睡眠时段：只处理紧急任务
    if (this.hbm.isSleepingHours()) {
      return intent.priority === Priority.URGENT;
    }
    
    // 工作时段：正常处理
    if (this.hbm.isWorkingHours()) {
      return true;
    }
    
    // 非工作时段：延迟处理或不处理
    return intent.priority <= Priority.HIGH;
  }
  
  /**
   * 计算任务延迟
   */
  calculateDelay(intent: Intent): number {
    const now = new Date().getHours();
    const schedule = this.hbm.currentProfile.schedule;
    
    // 高峰时段：快速响应
    if (schedule.peakActivityHours.includes(now)) {
      return this.hbm.getResponseDelay('vip');
    }
    
    // 普通时段：正常响应
    return this.hbm.getResponseDelay('normal');
  }
}
```

---

## 七、配置文件完整示例

```json
{
  "version": "1.0",
  "profiles": [
    {
      "id": "professional",
      "name": "职业经理人",
      "description": "工作时段高效响应，非工作时段低频",
      "personality": {
        "cautiousness": 0.7,
        "impulsiveness": 0.3,
        "attentiveness": 0.9,
        "patience": 0.6
      },
      "typingSkill": {
        "speed": 120,
        "errorRate": 0.015,
        "backspaceRate": 0.4,
        "pauseBetweenWords": [80, 200],
        "pauseBetweenSentences": [500, 1500],
        "thinkingPause": [1000, 3000]
      },
      "socialStyle": {
        "responseSpeed": "normal",
        "messageStyle": "normal",
        "emojiFrequency": 0.1,
        "punctuationStyle": "formal"
      },
      "schedule": {
        "workDays": [1, 2, 3, 4, 5],
        "workHours": [9, 18],
        "lunchBreak": [12, 13],
        "sleepHours": [23, 7],
        "peakActivityHours": [10, 14, 16]
      },
      "riskProfile": {
        "maxMessagesPerHour": 20,
        "maxMessagesPerDay": 100,
        "cooldownBetweenMessages": 60000,
        "avoidNightActivity": true
      }
    }
  ]
}
```

---

## 八、阶段3预留

### 8.1 自适应学习

```typescript
interface HBMEngine {
  // 根据反馈调整参数
  calibrate(feedback: Feedback[]): void;
  
  // 从真实用户行为学习
  learnFromUser(userBehavior: UserBehavior[]): void;
}
```

### 8.2 多人格混合

```typescript
// 根据联系人使用不同人格
hbm.setProfileForContact('张总', 'professional');
hbm.setProfileForContact('小李', 'casual');
```

### 8.3 情绪状态

```typescript
interface Personality {
  // 新增字段
  currentMood?: 'happy' | 'neutral' | 'tired' | 'busy';
}

// 疲劳时打字更慢、错误率更高
```

---

## 九、总结

HBM引擎是拟人化的核心：

- **参数化**：所有行为特征可配置
- **随机化**：基于概率分布采样，避免固定模式
- **个性化**：不同画像呈现不同"人设"
- **节律化**：遵循人类作息规律
- **可扩展**：预留学习和优化接口
