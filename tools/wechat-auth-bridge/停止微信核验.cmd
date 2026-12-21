@echo off
chcp 65001 >nul
schtasks /End /TN AIToolResearch_WeChatAuthBridge
schtasks /Delete /TN AIToolResearch_WeChatAuthBridge /F
echo 已请求停止并删除独立启动任务，保留本地登录配置。
pause
