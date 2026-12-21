AI工具研究所 · 独立微信核验桥
1. 解压到 Windows 本机，双击「启动微信核验.cmd」。
2. 页面打开后点击「打开微信官方扫码页面」，在专用浏览器中完成扫码一次。
3. 回原经营指挥中心 https://wechat-ops-center.vercel.app/，点击刷新状态。
仅使用本机浏览器专用隔离配置；仅将已登录、未登录或未知及时间写入 xiaomingtools/wechat-ops-center 的 wechat-auth-live 数据分支 /data/wechat_auth_live.json。
需要 Windows 上 Git 已拥有仓库写权限、独立 Python 3 和 Chrome 或 Edge。首次安装 Playwright 到独立 venv。不会启动 WorkBuddy，不更改现有业务任务，不上传 Cookie、密码、密钥、稿件，不发表。
Windows 登录后启动独立任务 AIToolResearch_WeChatAuthBridge；关闭网页不停止本地程序；如需停止，双击「停止微信核验.cmd」。若平台限制，等待人工处理，不绕过。
未通过实际 Windows/微信扫码验收之前，不应宣称后台读取已经恢复。
