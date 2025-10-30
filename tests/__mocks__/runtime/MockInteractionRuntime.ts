/**
 * Mock Interaction Runtime
 * 模拟所有底层交互操作
 */

export interface UIElement {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  id: string;
  desc: string;
}

export interface ScreenSnapshot {
  image: any;
  timestamp: number;
}

export interface SwipeParams {
  speed?: number;
  curvature?: number;
  acceleration?: string;
  preDelay?: number;
}

/**
 * Mock交互运行时
 */
export class MockInteractionRuntime {
  // 记录所有调用
  private callHistory: Array<{ method: string; args: any[]; timestamp: number }> = [];
  
  // 可配置的返回值
  private mockScreenState: string = 'WECHAT_MAIN';
  private mockElements: Map<string, UIElement> = new Map();
  private mockScreenshots: ScreenSnapshot[] = [];
  private mockScreenSize = { width: 1080, height: 1920 };
  
  // 模拟状态
  private isInitialized = false;
  private currentScreenshot: ScreenSnapshot | null = null;
  
  constructor() {
    this.setupDefaultMocks();
  }
  
  /**
   * 设置默认Mock数据
   */
  private setupDefaultMocks(): void {
    // 默认UI元素
    this.mockElements.set('微信', {
      x: 100, y: 200, width: 80, height: 40,
      text: '微信', id: '', desc: ''
    });
    
    this.mockElements.set('搜索', {
      x: 900, y: 100, width: 60, height: 60,
      text: '', id: 'search_icon', desc: '搜索'
    });
    
    this.mockElements.set('发送', {
      x: 950, y: 1700, width: 80, height: 50,
      text: '发送', id: 'send_btn', desc: ''
    });
  }
  
  // ========== 初始化 ==========
  
  async init(): Promise<void> {
    this.recordCall('init', []);
    this.isInitialized = true;
  }
  
  // ========== 点击操作 ==========
  
  async click(x: number, y: number, duration: number = 100): Promise<void> {
    this.recordCall('click', [x, y, duration]);
    
    // 模拟点击延迟
    await this.sleep(duration);
  }
  
  async clickByFeature(featureId: string, offsetX: number = 0, offsetY: number = 0): Promise<void> {
    this.recordCall('clickByFeature', [featureId, offsetX, offsetY]);
    
    const element = await this.findByFeature(featureId);
    if (!element) {
      throw new Error(`Feature not found: ${featureId}`);
    }
    
    const centerX = element.x + element.width / 2 + offsetX;
    const centerY = element.y + element.height / 2 + offsetY;
    
    await this.click(centerX, centerY);
  }
  
  // ========== 滑动操作 ==========
  
  async swipe(
    direction: 'up' | 'down' | 'left' | 'right',
    distance: number,
    params?: SwipeParams
  ): Promise<void> {
    this.recordCall('swipe', [direction, distance, params]);
    
    // 模拟滑动时间
    const duration = (distance / (params?.speed || 1.0)) * 2;
    await this.sleep(duration);
  }
  
  // ========== 输入操作 ==========
  
  async typeText(text: string): Promise<void> {
    this.recordCall('typeText', [text]);
    
    // 模拟打字时间（每个字符100ms）
    await this.sleep(text.length * 100);
  }
  
  async typeChar(char: string): Promise<void> {
    this.recordCall('typeChar', [char]);
    await this.sleep(100);
  }
  
  async pressBackspace(): Promise<void> {
    this.recordCall('pressBackspace', []);
    await this.sleep(50);
  }
  
  async pressBack(): Promise<void> {
    this.recordCall('pressBack', []);
    await this.sleep(200);
  }
  
  // ========== 元素查找 ==========
  
  async findByFeature(featureId: string): Promise<UIElement | null> {
    this.recordCall('findByFeature', [featureId]);
    
    // 模拟查找延迟
    await this.sleep(50);
    
    return this.mockElements.get(featureId) || null;
  }
  
  async findText(text: string): Promise<UIElement | null> {
    this.recordCall('findText', [text]);
    await this.sleep(50);
    
    return this.mockElements.get(text) || null;
  }
  
  async findById(id: string): Promise<UIElement | null> {
    this.recordCall('findById', [id]);
    await this.sleep(50);
    
    // 根据ID查找
    for (const [key, element] of this.mockElements.entries()) {
      if (element.id === id) {
        return element;
      }
    }
    
    return null;
  }
  
  async findByDesc(desc: string): Promise<UIElement | null> {
    this.recordCall('findByDesc', [desc]);
    await this.sleep(50);
    
    // 根据描述查找
    for (const [key, element] of this.mockElements.entries()) {
      if (element.desc === desc) {
        return element;
      }
    }
    
    return null;
  }
  
  // ========== 屏幕操作 ==========
  
  async captureScreen(): Promise<ScreenSnapshot> {
    this.recordCall('captureScreen', []);
    
    const snapshot: ScreenSnapshot = {
      image: `mock_screenshot_${Date.now()}`,
      timestamp: Date.now(),
    };
    
    this.currentScreenshot = snapshot;
    return snapshot;
  }
  
  async checkRegionHasContent(bounds: number[]): Promise<boolean> {
    this.recordCall('checkRegionHasContent', [bounds]);
    return true; // 默认返回true
  }
  
  async getVisibleTextLength(): Promise<number> {
    this.recordCall('getVisibleTextLength', []);
    return 100; // 模拟文本长度
  }
  
  async matchTemplate(
    templatePath: string,
    threshold: number,
    region?: { x: number; y: number; width: number; height: number }
  ): Promise<boolean> {
    this.recordCall('matchTemplate', [templatePath, threshold, region]);
    
    // 模拟匹配成功率（80%）
    return Math.random() > 0.2;
  }
  
  async scroll(direction: 'up' | 'down', distance: number): Promise<void> {
    this.recordCall('scroll', [direction, distance]);
    await this.swipe(direction, distance);
  }
  
  async getScreenSize(): Promise<{ width: number; height: number }> {
    this.recordCall('getScreenSize', []);
    return this.mockScreenSize;
  }
  
  // ========== Mock控制方法 ==========
  
  /**
   * 设置屏幕状态
   */
  setScreenState(state: string): void {
    this.mockScreenState = state;
  }
  
  /**
   * 设置元素查找结果
   */
  setFindResult(query: string, element: UIElement | null): void {
    if (element) {
      this.mockElements.set(query, element);
    } else {
      this.mockElements.delete(query);
    }
  }
  
  /**
   * 设置屏幕尺寸
   */
  setScreenSize(width: number, height: number): void {
    this.mockScreenSize = { width, height };
  }
  
  /**
   * 获取调用历史
   */
  getCallHistory(): Array<{ method: string; args: any[]; timestamp: number }> {
    return [...this.callHistory];
  }
  
  /**
   * 清空调用历史
   */
  clearCallHistory(): void {
    this.callHistory = [];
  }
  
  /**
   * 检查是否被调用
   */
  wasCalledWith(method: string, ...args: any[]): boolean {
    return this.callHistory.some(call => 
      call.method === method && 
      JSON.stringify(call.args) === JSON.stringify(args)
    );
  }
  
  /**
   * 获取方法调用次数
   */
  getCallCount(method: string): number {
    return this.callHistory.filter(call => call.method === method).length;
  }
  
  /**
   * 获取最后一次调用
   */
  getLastCall(method: string): { method: string; args: any[]; timestamp: number } | null {
    const calls = this.callHistory.filter(call => call.method === method);
    return calls.length > 0 ? calls[calls.length - 1] : null;
  }
  
  // ========== 私有方法 ==========
  
  private recordCall(method: string, args: any[]): void {
    this.callHistory.push({
      method,
      args: JSON.parse(JSON.stringify(args)), // 深拷贝避免引用问题
      timestamp: Date.now(),
    });
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
