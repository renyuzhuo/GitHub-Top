#!/bin/bash
# 只向当前小程序关联的环境上传 githubToken，不写入密钥或修改数据库。
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cli="${WECHAT_DEVTOOLS_CLI:-/Applications/wechatwebdevtools.app/Contents/MacOS/cli}"
cd "$root"

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

[[ -x "$cli" ]] || fail '未找到微信开发者工具。请用 WECHAT_DEVTOOLS_CLI 指定 cli 的路径。'
[[ -s cloudfunctions/githubToken/index.js && -s cloudfunctions/githubToken/package.json ]] ||
  fail '缺少 githubToken 入口或依赖清单。'

printf '正在读取当前小程序的微信云环境…\n'
if ! environments="$("$cli" cloud env list --project "$root" 2>&1)"; then
  printf '%s\n' "$environments" >&2
  fail '无法读取云环境。请检查开发者工具登录状态和服务端口权限。'
fi
printf '%s\n' "$environments"
read -r -p '输入上方默认云环境的完整 ID，回车取消部署 > ' target
[[ -n "$target" ]] || exit 0
[[ "$target" =~ ^[a-zA-Z0-9][a-zA-Z0-9_-]*$ ]] || fail '环境 ID 格式不正确。'
grep -Eq "(^|[^a-zA-Z0-9_-])$target([^a-zA-Z0-9_-]|$)" <<<"$environments" ||
  fail '环境列表中没有这个 ID，未上传。'

printf '正在向 %s 部署 githubToken 并在云端安装依赖…\n' "$target"
"$cli" cloud functions deploy --project "$root" --env "$target" --names githubToken --remote-npm-install ||
  fail '部署命令未成功，请查看上方微信开发者工具的提示。'
functions="$("$cli" cloud functions list --project "$root" --env "$target" 2>&1)" ||
  fail '部署命令已返回，但无法读取函数列表，请在控制台核对。'
grep -Eq '(^|[^a-zA-Z0-9_-])githubToken([^a-zA-Z0-9_-]|$)' <<<"$functions" ||
  fail '暂未在云函数列表中找到 githubToken，请在控制台核对。'
printf '部署命令执行完成，在 %s 的函数列表中已找到 githubToken。\n' "$target"
printf '请确认 github_token_sync 集合仅创建者可读写，并在 githubToken 环境变量中配置 GITHUB_TOKEN_KEY，已有值请保留。\n'
