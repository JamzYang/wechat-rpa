/**
 * WeChat RPA AutoJS 入口文件
 * 
 * 这个文件是AutoJS的主入口，会在编译后的JavaScript代码基础上运行
 * TypeScript源码编译后会输出到 ./out/ 目录
 */

// 导入工具模块
const autojsUtils = require('./modules/autojs-utils');

// 显示欢迎信息
autojsUtils.showWelcome();

// 检查AutoJS环境
autojsUtils.checkAutoJSVersion();
autojsUtils.checkPermissions();

// 导入编译后的主模块
const wechatRPA = require('./out/src/index');

// 显示启动信息
toastLog(`WeChat RPA v${wechatRPA.VERSION} 启动中...`);

// 创建主实例
const rpaInstance = new wechatRPA.WeChatRPAImpl();

// 启动RPA
async function startRPA() {
    try {
        await rpaInstance.start();
        toastLog('WeChat RPA 启动成功');
    } catch (error) {
        toastLog(`WeChat RPA 启动失败: ${error.message}`);
        console.error('启动错误:', error);
    }
}

// 停止RPA的函数
async function stopRPA() {
    try {
        await rpaInstance.stop();
        toastLog('WeChat RPA 已停止');
    } catch (error) {
        toastLog(`WeChat RPA 停止失败: ${error.message}`);
        console.error('停止错误:', error);
    }
}

// 监听应用退出事件
events.on('exit', () => {
    stopRPA();
});

// 启动应用
startRPA();
