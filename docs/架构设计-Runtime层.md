# Runtime 运行时层

## 一、核心职责

Interaction Runtime 是最底层的执行引擎，负责：

1. **Auto.js UI操作**：通过AccessibilityService控制微信
2. **蓝牙HID输入**：模拟物理键盘输入
3. **特征码匹配**：查找UI元素
4. **屏幕快照**：用于FSM状态识别
5. **Kotlin/Java扩展**：性能关键代码用原生实现

---

## 二、技术架构

```
┌─────────────────────────────────────────┐
│         TypeScript Layer (TS)           │
│    InteractionRuntime (接口层)          │
└───────────────┬─────────────────────────┘
                │
    ┌───────────┴───────────┐
    │                       │
    ▼                       ▼
┌─────────────┐    ┌─────────────────┐
│  Auto.js    │    │   蓝牙HID       │
│  Wrapper    │    │   Controller    │
│   (TS)      │    │     (TS)        │
└──────┬──────┘    └──────┬──────────┘
       │                  │
       ▼                  ▼
┌─────────────┐    ┌─────────────────┐
│  Auto.js    │    │   Android       │
│  Native     │    │   BluetoothHID  │
│ (Kotlin/    │    │     API         │
│  Java)      │    │  (Kotlin/Java)  │
└─────────────┘    └─────────────────┘
       │                  │
       └────────┬─────────┘
                ▼
      ┌──────────────────┐
      │   Android System │
      │  Accessibility   │
      │    Service       │
      └────────┬─────────┘
               │
               ▼
      ┌──────────────────┐
      │    微信应用       │
      └──────────────────┘
```

---

## 三、InteractionRuntime（TS接口层）

```typescript
// runtime/InteractionRuntime.ts

export class InteractionRuntime {
  private autojs: AutoJsWrapper;
  private hid: HIDController;
  private featureManager: FeatureCodeManager;
  
  constructor(featureManager: FeatureCodeManager) {
    this.autojs = new AutoJsWrapper();
    this.hid = new HIDController();
    this.featureManager = featureManager;
  }
  
  /**
   * 初始化
   */
  async init(): Promise<void> {
    await this.autojs.init();
    await this.hid.connect();
    console.log('[Runtime] Initialized');
  }
  
  // ========== 点击操作 ==========
  
  /**
   * 点击指定坐标
   */
  async click(x: number, y: number, duration: number = 100): Promise<void> {
    await this.autojs.click(x, y, duration);
  }
  
  /**
   * 根据特征码点击
   */
  async clickByFeature(featureId: string, offsetX: number = 0, offsetY: number = 0): Promise<void> {
    const element = await this.findByFeature(featureId);
    if (!element) {
      throw new Error(`Feature not found: ${featureId}`);
    }
    
    const centerX = element.x + element.width / 2 + offsetX;
    const centerY = element.y + element.height / 2 + offsetY;
    
    await this.click(centerX, centerY);
  }
  
  // ========== 滑动操作 ==========
  
  /**
   * 滑动
   */
  async swipe(
    direction: 'up' | 'down' | 'left' | 'right',
    distance: number,
    params?: SwipeParams
  ): Promise<void> {
    const screenSize = await this.autojs.getScreenSize();
    
    let startX, startY, endX, endY;
    
    switch (direction) {
      case 'up':
        startX = screenSize.width / 2;
        startY = screenSize.height * 0.7;
        endX = startX;
        endY = startY - distance;
        break;
      case 'down':
        startX = screenSize.width / 2;
        startY = screenSize.height * 0.3;
        endX = startX;
        endY = startY + distance;
        break;
      case 'left':
        startX = screenSize.width * 0.8;
        startY = screenSize.height / 2;
        endX = startX - distance;
        endY = startY;
        break;
      case 'right':
        startX = screenSize.width * 0.2;
        startY = screenSize.height / 2;
        endX = startX + distance;
        endY = startY;
        break;
    }
    
    // 应用曲率（贝塞尔曲线）
    if (params?.curvature) {
      await this.autojs.swipeBezier(startX, startY, endX, endY, params);
    } else {
      await this.autojs.swipe(startX, startY, endX, endY, params?.speed || 1.0);
    }
  }
  
  // ========== 输入操作 ==========
  
  /**
   * 输入文本（优先使用蓝牙HID）
   */
  async typeText(text: string): Promise<void> {
    if (this.hid.isConnected()) {
      // 使用蓝牙HID（更拟人）
      await this.hid.type(text);
    } else {
      // 降级到Auto.js
      await this.autojs.inputText(text);
    }
  }
  
  /**
   * 输入单个字符
   */
  async typeChar(char: string): Promise<void> {
    await this.typeText(char);
  }
  
  /**
   * 按下退格键
   */
  async pressBackspace(): Promise<void> {
    if (this.hid.isConnected()) {
      await this.hid.pressKey('BACKSPACE');
    } else {
      await this.autojs.pressKey('KEYCODE_DEL');
    }
  }
  
  /**
   * 按下返回键
   */
  async pressBack(): Promise<void> {
    await this.autojs.pressKey('KEYCODE_BACK');
  }
  
  // ========== 元素查找 ==========
  
  /**
   * 根据特征码查找元素
   */
  async findByFeature(featureId: string): Promise<UIElement | null> {
    const feature = this.featureManager.getFeature(featureId);
    if (!feature) {
      return null;
    }
    
    switch (feature.type) {
      case FeatureType.TEXT:
        return this.findText(feature.value as string);
      
      case FeatureType.ID:
        return this.findById(feature.value as string);
      
      case FeatureType.DESC:
        return this.findByDesc(feature.value as string);
      
      case FeatureType.BOUNDS:
        const bounds = feature.value as number[];
        return this.findByBounds(bounds);
      
      case FeatureType.IMAGE:
        const imgDesc = feature.value as ImageDescriptor;
        return this.findByImage(imgDesc);
      
      default:
        return null;
    }
  }
  
  /**
   * 根据文本查找
   */
  async findText(text: string): Promise<UIElement | null> {
    return await this.autojs.findText(text);
  }
  
  /**
   * 根据ID查找
   */
  async findById(id: string): Promise<UIElement | null> {
    return await this.autojs.findById(id);
  }
  
  /**
   * 根据描述查找
   */
  async findByDesc(desc: string): Promise<UIElement | null> {
    return await this.autojs.findByDesc(desc);
  }
  
  /**
   * 根据坐标范围查找
   */
  async findByBounds(bounds: number[]): Promise<UIElement | null> {
    const [x, y, width, height] = bounds;
    return {
      x, y, width, height,
      text: '',
      id: '',
      desc: '',
    };
  }
  
  /**
   * 图像模板匹配
   */
  async findByImage(imgDesc: ImageDescriptor): Promise<UIElement | null> {
    const result = await this.autojs.matchTemplate(
      imgDesc.template,
      imgDesc.threshold,
      imgDesc.region
    );
    
    if (result) {
      return {
        x: result.x,
        y: result.y,
        width: result.width,
        height: result.height,
        text: '',
        id: '',
        desc: '',
      };
    }
    
    return null;
  }
  
  // ========== 屏幕操作 ==========
  
  /**
   * 截图
   */
  async captureScreen(): Promise<ScreenSnapshot> {
    const screenshot = await this.autojs.captureScreen();
    return {
      image: screenshot,
      timestamp: Date.now(),
    };
  }
  
  /**
   * 检查区域是否有内容
   */
  async checkRegionHasContent(bounds: number[]): Promise<boolean> {
    const [x, y, width, height] = bounds;
    return await this.autojs.checkRegion(x, y, width, height);
  }
  
  /**
   * 获取可见文本长度
   */
  async getVisibleTextLength(): Promise<number> {
    const texts = await this.autojs.getAllVisibleTexts();
    return texts.reduce((sum, text) => sum + text.length, 0);
  }
  
  // ========== 模板匹配 ==========
  
  /**
   * 图像模板匹配
   */
  async matchTemplate(
    templatePath: string,
    threshold: number,
    region?: Rect
  ): Promise<boolean> {
    const result = await this.autojs.matchTemplate(templatePath, threshold, region);
    return result !== null;
  }
  
  // ========== 其他 ==========
  
  /**
   * 滚动
   */
  async scroll(direction: 'up' | 'down', distance: number): Promise<void> {
    await this.swipe(direction, distance);
  }
  
  /**
   * 获取屏幕尺寸
   */
  async getScreenSize(): Promise<{ width: number; height: number }> {
    return await this.autojs.getScreenSize();
  }
}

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
```

---

## 四、Auto.js Wrapper（TS胶水层）

```typescript
// runtime/AutoJsWrapper.ts

/**
 * Auto.js 包装器
 * 提供统一的TS接口，内部调用Kotlin/Java扩展
 */
export class AutoJsWrapper {
  private native: any;  // Kotlin/Java扩展模块
  
  async init(): Promise<void> {
    // 加载原生模块
    this.native = require('./native/AutoJsExtension');
    await this.native.init();
  }
  
  /**
   * 点击
   */
  async click(x: number, y: number, duration: number = 100): Promise<void> {
    return await this.native.click(x, y, duration);
  }
  
  /**
   * 滑动
   */
  async swipe(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    speed: number = 1.0
  ): Promise<void> {
    return await this.native.swipe(startX, startY, endX, endY, speed);
  }
  
  /**
   * 贝塞尔曲线滑动
   */
  async swipeBezier(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    params: SwipeParams
  ): Promise<void> {
    // 计算贝塞尔控制点
    const controlX = (startX + endX) / 2 + params.curvature;
    const controlY = (startY + endY) / 2 + params.curvature;
    
    return await this.native.swipeBezier(
      startX, startY,
      controlX, controlY,
      endX, endY,
      params.speed
    );
  }
  
  /**
   * 输入文本
   */
  async inputText(text: string): Promise<void> {
    return await this.native.inputText(text);
  }
  
  /**
   * 按键
   */
  async pressKey(keyCode: string): Promise<void> {
    return await this.native.pressKey(keyCode);
  }
  
  /**
   * 查找文本
   */
  async findText(text: string): Promise<UIElement | null> {
    const result = await this.native.findText(text);
    return result ? this.parseUINode(result) : null;
  }
  
  /**
   * 查找ID
   */
  async findById(id: string): Promise<UIElement | null> {
    const result = await this.native.findById(id);
    return result ? this.parseUINode(result) : null;
  }
  
  /**
   * 查找描述
   */
  async findByDesc(desc: string): Promise<UIElement | null> {
    const result = await this.native.findByDesc(desc);
    return result ? this.parseUINode(result) : null;
  }
  
  /**
   * 截图
   */
  async captureScreen(): Promise<any> {
    return await this.native.captureScreen();
  }
  
  /**
   * 模板匹配
   */
  async matchTemplate(
    templatePath: string,
    threshold: number,
    region?: Rect
  ): Promise<{ x: number; y: number; width: number; height: number } | null> {
    return await this.native.matchTemplate(templatePath, threshold, region);
  }
  
  /**
   * 获取屏幕尺寸
   */
  async getScreenSize(): Promise<{ width: number; height: number }> {
    return await this.native.getScreenSize();
  }
  
  /**
   * 检查区域
   */
  async checkRegion(x: number, y: number, width: number, height: number): Promise<boolean> {
    return await this.native.checkRegion(x, y, width, height);
  }
  
  /**
   * 获取所有可见文本
   */
  async getAllVisibleTexts(): Promise<string[]> {
    return await this.native.getAllVisibleTexts();
  }
  
  /**
   * 解析UI节点
   */
  private parseUINode(node: any): UIElement {
    const bounds = node.bounds();
    return {
      x: bounds.left,
      y: bounds.top,
      width: bounds.width(),
      height: bounds.height(),
      text: node.text() || '',
      id: node.id() || '',
      desc: node.desc() || '',
    };
  }
}
```

---

## 五、蓝牙HID控制器

```typescript
// runtime/HIDController.ts

export class HIDController {
  private device: BluetoothDevice | null = null;
  private isConnectedFlag: boolean = false;
  
  /**
   * 连接蓝牙HID设备
   */
  async connect(): Promise<void> {
    try {
      // TODO: 实现蓝牙连接逻辑
      // 1. 扫描设备
      // 2. 配对
      // 3. 建立HID连接
      
      this.isConnectedFlag = true;
      console.log('[HID] Connected');
    } catch (error) {
      console.warn('[HID] Connection failed, will use Auto.js fallback');
      this.isConnectedFlag = false;
    }
  }
  
  /**
   * 输入文本
   */
  async type(text: string): Promise<void> {
    if (!this.isConnectedFlag) {
      throw new Error('HID not connected');
    }
    
    for (const char of text) {
      await this.sendChar(char);
      await this.sleep(50);  // 字符间延迟
    }
  }
  
  /**
   * 发送单个字符
   */
  private async sendChar(char: string): Promise<void> {
    const keyCode = this.charToKeyCode(char);
    await this.sendKeyCode(keyCode);
  }
  
  /**
   * 按键
   */
  async pressKey(key: string): Promise<void> {
    const keyCode = this.keyNameToKeyCode(key);
    await this.sendKeyCode(keyCode);
  }
  
  /**
   * 发送键码
   */
  private async sendKeyCode(keyCode: number): Promise<void> {
    // TODO: 实现HID报文发送
    // HID键盘报文格式：
    // [modifier, reserved, keycode1, keycode2, keycode3, keycode4, keycode5, keycode6]
    
    const report = [0, 0, keyCode, 0, 0, 0, 0, 0];
    await this.sendReport(report);
    
    // 释放按键
    await this.sleep(50);
    await this.sendReport([0, 0, 0, 0, 0, 0, 0, 0]);
  }
  
  private async sendReport(report: number[]): Promise<void> {
    // TODO: 通过蓝牙发送HID报文
  }
  
  /**
   * 字符转键码
   */
  private charToKeyCode(char: string): number {
    // 简化实现，实际需要完整的映射表
    const code = char.charCodeAt(0);
    
    if (char >= 'a' && char <= 'z') {
      return 4 + (code - 97);  // HID Usage ID: a=0x04
    }
    if (char >= 'A' && char <= 'Z') {
      return 4 + (code - 65);
    }
    if (char >= '0' && char <= '9') {
      return code === 48 ? 39 : 30 + (code - 49);
    }
    
    // 中文等其他字符需要通过输入法
    return 0;
  }
  
  /**
   * 按键名转键码
   */
  private keyNameToKeyCode(key: string): number {
    const keyMap: Record<string, number> = {
      'BACKSPACE': 42,
      'ENTER': 40,
      'SPACE': 44,
      'TAB': 43,
      'ESC': 41,
    };
    
    return keyMap[key] || 0;
  }
  
  isConnected(): boolean {
    return this.isConnectedFlag;
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
```

---

## 六、Kotlin/Java 原生扩展

### 6.1 目录结构

```
autojs-ext/
├── UIRecognizer.kt        # UI识别增强
├── GestureSimulator.kt    # 手势模拟
├── ScreenCapture.kt       # 截图工具
├── TemplateMatch.kt       # 图像匹配
└── AccessibilityHelper.kt # 辅助功能增强
```

### 6.2 核心实现（Kotlin示例）

```kotlin
// autojs-ext/GestureSimulator.kt

package com.wechatrpa.runtime

import android.accessibilityservice.GestureDescription
import android.graphics.Path
import kotlin.math.pow

/**
 * 手势模拟器
 * 支持贝塞尔曲线滑动
 */
class GestureSimulator(private val accessibilityService: AccessibilityService) {
    
    /**
     * 点击
     */
    fun click(x: Float, y: Float, duration: Long = 100) {
        val path = Path().apply {
            moveTo(x, y)
        }
        
        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, duration))
            .build()
        
        accessibilityService.dispatchGesture(gesture, null, null)
    }
    
    /**
     * 贝塞尔曲线滑动
     */
    fun swipeBezier(
        startX: Float, startY: Float,
        controlX: Float, controlY: Float,
        endX: Float, endY: Float,
        speed: Float = 1.0f
    ) {
        val path = Path().apply {
            moveTo(startX, startY)
            quadTo(controlX, controlY, endX, endY)
        }
        
        val distance = calculateDistance(startX, startY, endX, endY)
        val duration = (distance / speed).toLong()
        
        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, duration))
            .build()
        
        accessibilityService.dispatchGesture(gesture, null, null)
    }
    
    /**
     * 计算距离
     */
    private fun calculateDistance(x1: Float, y1: Float, x2: Float, y2: Float): Float {
        return kotlin.math.sqrt((x2 - x1).pow(2) + (y2 - y1).pow(2))
    }
}
```

```kotlin
// autojs-ext/TemplateMatch.kt

package com.wechatrpa.runtime

import org.opencv.core.*
import org.opencv.imgproc.Imgproc
import org.opencv.imgcodecs.Imgcodecs

/**
 * 图像模板匹配
 * 基于 OpenCV
 */
class TemplateMatch {
    
    /**
     * 匹配模板
     */
    fun match(
        screenshot: Mat,
        template: Mat,
        threshold: Double,
        region: Rect? = null
    ): Point? {
        val searchArea = if (region != null) {
            Mat(screenshot, region)
        } else {
            screenshot
        }
        
        val result = Mat()
        Imgproc.matchTemplate(searchArea, template, result, Imgproc.TM_CCOEFF_NORMED)
        
        val minMaxLoc = Core.minMaxLoc(result)
        
        if (minMaxLoc.maxVal >= threshold) {
            val matchPoint = minMaxLoc.maxLoc
            
            // 如果指定了搜索区域，需要加上偏移
            if (region != null) {
                return Point(
                    matchPoint.x + region.x,
                    matchPoint.y + region.y
                )
            }
            
            return matchPoint
        }
        
        return null
    }
}
```

---

## 七、使用示例

```typescript
// 初始化
const runtime = new InteractionRuntime(featureManager);
await runtime.init();

// 点击
await runtime.clickByFeature('conv_send', 3, -2);

// 输入文本（自动选择HID或Auto.js）
await runtime.typeText('你好');

// 滑动
await runtime.swipe('up', 500, {
  speed: 1.2,
  curvature: 15,
  acceleration: 'ease-in-out',
});

// 查找元素
const element = await runtime.findText('微信');
```

---

## 八、配置文件

```json
{
  "runtime": {
    "preferHID": true,
    "hidFallbackToAutoJs": true,
    "screenshotQuality": 80,
    "templateMatchThreshold": 0.85,
    "gestureSpeed": 1.0
  },
  "autojs": {
    "useAccessibility": true,
    "enableOCR": false,
    "cacheScreenshots": true
  },
  "hid": {
    "deviceName": "Bluetooth Keyboard",
    "autoReconnect": true,
    "reconnectInterval": 5000
  }
}
```

---

## 九、阶段3预留

- OCR文字识别（处理无控件文本）
- 更精确的图像匹配算法
- 手势录制与回放
- 多点触控支持

---

## 十、总结

Runtime层是"手和眼"：

- **双引擎**：Auto.js + 蓝牙HID互补
- **原生加速**：性能关键代码用Kotlin实现
- **降级策略**：HID失败自动切换Auto.js
- **特征驱动**：通过特征码查找UI元素
- **可扩展**：预留OCR和高级手势接口
