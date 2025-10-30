/**
 * 特征码定义和管理
 * 用于识别微信自绘UI的各种元素
 */

import { FSMState } from './FSMState';

export enum FeatureType {
  TEXT = 'text',                 // 文本匹配
  ID = 'id',                     // 控件ID（AccessibilityService）
  DESC = 'desc',                 // 控件描述
  BOUNDS = 'bounds',             // 坐标范围
  IMAGE = 'image',               // 图像模板匹配
  COMPOSITE = 'composite',       // 复合特征
}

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

/**
 * 特征码管理器
 * 支持动态加载和版本管理
 */
export class FeatureCodeManager {
  private features: Map<string, FeatureCode> = new Map();
  private stateFeatures: Map<FSMState, FeatureCode[]> = new Map();
  private version: string = '';
  
  /**
   * 从配置文件加载特征码
   */
  async loadFromConfig(configPath: string): Promise<void> {
    try {
      const config = await this.readConfig(configPath);
      this.version = config.version || 'unknown';
      
      console.log(`[FeatureCodeManager] Loading features for version: ${this.version}`);
      
      for (const [stateName, features] of Object.entries(config.states)) {
        const state = stateName as FSMState;
        const codes: FeatureCode[] = [];
        
        for (const feature of features as any[]) {
          const code: FeatureCode = {
            id: feature.id,
            name: feature.name,
            type: feature.type as FeatureType,
            value: feature.value,
            confidence: feature.confidence || 0.8,
            priority: feature.priority || 10,
            version: feature.version,
            fallback: feature.fallback,
          };
          
          this.features.set(code.id, code);
          codes.push(code);
        }
        
        // 按优先级排序
        codes.sort((a, b) => a.priority - b.priority);
        this.stateFeatures.set(state, codes);
      }
      
      console.log(`[FeatureCodeManager] Loaded ${this.features.size} features for ${this.stateFeatures.size} states`);
      
    } catch (error) {
      console.error('[FeatureCodeManager] Failed to load config:', error);
      throw error;
    }
  }
  
  /**
   * 从内存中加载特征码（用于测试）
   */
  loadFromMemory(config: any): void {
    this.version = config.version || 'test';
    
    for (const [stateName, features] of Object.entries(config.states)) {
      const state = stateName as FSMState;
      const codes: FeatureCode[] = [];
      
      for (const feature of features as any[]) {
        const code: FeatureCode = {
          id: feature.id,
          name: feature.name,
          type: feature.type as FeatureType,
          value: feature.value,
          confidence: feature.confidence || 0.8,
          priority: feature.priority || 10,
          version: feature.version,
          fallback: feature.fallback,
        };
        
        this.features.set(code.id, code);
        codes.push(code);
      }
      
      codes.sort((a, b) => a.priority - b.priority);
      this.stateFeatures.set(state, codes);
    }
  }
  
  /**
   * 获取状态的所有特征码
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
   * 获取所有特征码
   */
  getAllFeatures(): FeatureCode[] {
    return Array.from(this.features.values());
  }
  
  /**
   * 添加或更新特征码
   */
  setFeature(feature: FeatureCode): void {
    this.features.set(feature.id, feature);
  }
  
  /**
   * 删除特征码
   */
  removeFeature(id: string): boolean {
    return this.features.delete(id);
  }
  
  /**
   * 热更新特征码（阶段3预留）
   */
  async updateFeature(id: string, feature: FeatureCode): Promise<void> {
    this.features.set(id, feature);
    
    // 重新组织状态特征码
    this.reorganizeStateFeatures();
    
    // 触发更新事件
    this.emit('feature-updated', id);
  }
  
  /**
   * 重新组织状态特征码
   */
  private reorganizeStateFeatures(): void {
    // 清空现有映射
    this.stateFeatures.clear();
    
    // 重新构建映射
    for (const feature of this.features.values()) {
      // 这里需要根据特征码的用途来分配到对应状态
      // 简化实现：根据特征码ID的前缀来判断
      const statePrefix = feature.id.split('_')[0];
      const state = this.getStateFromPrefix(statePrefix);
      
      if (state) {
        const existing = this.stateFeatures.get(state) || [];
        existing.push(feature);
        existing.sort((a, b) => a.priority - b.priority);
        this.stateFeatures.set(state, existing);
      }
    }
  }
  
  /**
   * 根据前缀获取状态
   */
  private getStateFromPrefix(prefix: string): FSMState | null {
    const prefixMap: Record<string, FSMState> = {
      'main': FSMState.WECHAT_MAIN,
      'conv': FSMState.CONVERSATION,
      'search': FSMState.SEARCH_PAGE,
      'contact': FSMState.WECHAT_CONTACTS,
      'discover': FSMState.WECHAT_DISCOVER,
      'me': FSMState.WECHAT_ME,
      'moments': FSMState.MOMENTS,
      'popup': FSMState.POPUP_UNKNOWN,
    };
    
    return prefixMap[prefix] || null;
  }
  
  /**
   * 导出当前配置（用于备份）
   */
  exportConfig(): any {
    const states: any = {};
    
    for (const [state, features] of this.stateFeatures.entries()) {
      states[state] = features.map(f => ({
        id: f.id,
        name: f.name,
        type: f.type,
        value: f.value,
        confidence: f.confidence,
        priority: f.priority,
        version: f.version,
        fallback: f.fallback,
      }));
    }
    
    return {
      version: this.version,
      states,
    };
  }
  
  /**
   * 获取统计信息
   */
  getStats(): {
    totalFeatures: number;
    stateCount: number;
    version: string;
    featuresByType: Record<FeatureType, number>;
  } {
    const featuresByType: Record<FeatureType, number> = {
      [FeatureType.TEXT]: 0,
      [FeatureType.ID]: 0,
      [FeatureType.DESC]: 0,
      [FeatureType.BOUNDS]: 0,
      [FeatureType.IMAGE]: 0,
      [FeatureType.COMPOSITE]: 0,
    };
    
    for (const feature of this.features.values()) {
      featuresByType[feature.type]++;
    }
    
    return {
      totalFeatures: this.features.size,
      stateCount: this.stateFeatures.size,
      version: this.version,
      featuresByType,
    };
  }
  
  /**
   * 验证特征码配置
   */
  validateConfig(config: any): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    if (!config.version) {
      errors.push('Missing version field');
    }
    
    if (!config.states || typeof config.states !== 'object') {
      errors.push('Missing or invalid states field');
      return { valid: false, errors };
    }
    
    for (const [stateName, features] of Object.entries(config.states)) {
      if (!Object.values(FSMState).includes(stateName as FSMState)) {
        errors.push(`Invalid state name: ${stateName}`);
      }
      
      if (!Array.isArray(features)) {
        errors.push(`Features for state ${stateName} must be an array`);
        continue;
      }
      
      for (const [index, feature] of (features as any[]).entries()) {
        if (!feature.id) {
          errors.push(`Feature ${index} in state ${stateName} missing id`);
        }
        
        if (!feature.type || !Object.values(FeatureType).includes(feature.type)) {
          errors.push(`Feature ${feature.id || index} in state ${stateName} has invalid type`);
        }
        
        if (feature.value === undefined) {
          errors.push(`Feature ${feature.id || index} in state ${stateName} missing value`);
        }
      }
    }
    
    return {
      valid: errors.length === 0,
      errors,
    };
  }
  
  /**
   * 读取配置文件
   */
  private async readConfig(path: string): Promise<any> {
    // 在实际环境中，这里会读取文件
    // 在测试环境中，可以从内存中读取
    try {
      const fs = require('fs').promises;
      const content = await fs.readFile(path, 'utf-8');
      return JSON.parse(content);
    } catch (error) {
      // 如果是测试环境或文件不存在，返回默认配置
      return this.getDefaultConfig();
    }
  }
  
  /**
   * 获取默认配置
   */
  private getDefaultConfig(): any {
    return {
      version: 'default',
      states: {
        [FSMState.WECHAT_MAIN]: [
          {
            id: 'main_title',
            name: '微信标题',
            type: FeatureType.TEXT,
            value: '微信',
            confidence: 0.9,
            priority: 1,
          },
          {
            id: 'main_search',
            name: '搜索图标',
            type: FeatureType.DESC,
            value: '搜索',
            confidence: 0.85,
            priority: 2,
          },
        ],
        [FSMState.CONVERSATION]: [
          {
            id: 'conv_input',
            name: '输入框',
            type: FeatureType.DESC,
            value: '输入',
            confidence: 0.9,
            priority: 1,
          },
          {
            id: 'conv_send',
            name: '发送按钮',
            type: FeatureType.TEXT,
            value: '发送',
            confidence: 0.95,
            priority: 1,
          },
        ],
      },
    };
  }
  
  // EventEmitter 方法（简化实现）
  private listeners: Map<string, Function[]> = new Map();
  
  private emit(event: string, ...args: any[]): void {
    const handlers = this.listeners.get(event) || [];
    handlers.forEach(handler => handler(...args));
  }
  
  on(event: string, handler: Function): void {
    const handlers = this.listeners.get(event) || [];
    handlers.push(handler);
    this.listeners.set(event, handlers);
  }
}
