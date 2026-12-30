#!/bin/bash
# 仅更新 RGitHub 已部署的云函数入口，保留原有配置和依赖。
set -euo pipefail
cd "$(dirname "$0")/.."
cli="${WECHAT_DEVTOOLS_CLI:-/Applications/wechatwebdevtools.app/Contents/MacOS/cli}"
target=concerned-meerkat-d6dp02f2144912

node -e "if (require('./project.config.json').appid !== 'wxaec6f747fd3e7171') process.exit(1)"
node --check cloudfunctions/githubToken/index.js
if ! "$cli" cloud env list --project "$PWD" 2>&1 | grep -E "(^|[^a-zA-Z0-9_-])$target([^a-zA-Z0-9_-]|$)" >/dev/null; then
  echo '无法确认 RGitHub 环境，请检查微信开发者工具的登录和服务端口。'
  exit 1
fi
"$cli" cloud functions inc-deploy --project "$PWD" --env "$target" --name githubToken --file index.js
echo '请在微信开发者工具的云开发面板完成一次设置。'
echo '1. 新建 github_token_sync 集合，权限选择「仅创建者可读写」。'
echo '2. 在 githubToken 的环境变量中配置 GITHUB_TOKEN_KEY。已有密钥请保留。'
read -r -p '仅首次配置时输入 y，将随机密钥复制到剪贴板。已配置请直接回车 > ' answer
if [[ "$answer" == y ]]; then
  openssl rand -base64 32 | tr -d '\n' | pbcopy
  echo '请粘贴到 GITHUB_TOKEN_KEY 并保存。请勿发到聊天或提交到仓库。'
fi
echo '重新编译小程序，进入 Me → 微信关联 → 关联当前微信。'
