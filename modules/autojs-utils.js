/**
 * AutoJS 工具模块
 * 提供一些常用的AutoJS工具函数
 */

module.exports = {
    // 应用信息
    appInfo: {
        name: 'WeChat RPA',
        version: '1.0.0'
    },
    
    // 显示欢迎信息
    showWelcome() {
        const message = `欢迎使用 ${this.appInfo.name} v${this.appInfo.version}`;
        toastLog(message);
        console.log(message);
    },
    
    // 检查AutoJS版本
    checkAutoJSVersion() {
        try {
            const version = app.autojs.versionName;
            console.log(`AutoJS版本: ${version}`);
            return version;
        } catch (error) {
            console.error('获取AutoJS版本失败:', error);
            return null;
        }
    },
    
    // 检查权限
    checkPermissions() {
        const permissions = {
            accessibility: auto.service != null,
            overlay: floaty.checkPermission(),
            notification: true // 通知权限通常默认开启
        };
        
        console.log('权限检查结果:', permissions);
        return permissions;
    },
    
    // 等待函数
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    },
    
    // 随机延时（模拟人类行为）
    randomSleep(min = 500, max = 2000) {
        const delay = Math.floor(Math.random() * (max - min + 1)) + min;
        return this.sleep(delay);
    }
};
