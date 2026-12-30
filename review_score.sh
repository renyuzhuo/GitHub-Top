#!/usr/bin/env bash
set -euo pipefail

score="${1:-}"

case "$score" in
  -2|-1|0|1|2) ;;
  *)
    echo "用法: $0 {-2|-1|0|1|2}"
    exit 1
    ;;
esac

# 你的完整 Cookie 放到环境变量里
# export BAIDU_COOKIE='UUAP_TRACE_TOKEN=...; session=...; ...'
: "${BAIDU_COOKIE:?请先 export BAIDU_COOKIE='你的完整cookie'}"

now_ts="$(date +%s)"

# 把所有 Hm_lpvt_* 的值替换成当前时间戳
cookie_updated="$(printf '%s' "$BAIDU_COOKIE" | sed -E "s/(Hm_lpvt_[^=]+=)[0-9]+/\1${now_ts}/g")"

curl 'https://console.cloud.baidu-int.com/api/notice/icode/reviewScore' \
  -H 'Accept: application/json, text/plain, */*' \
  -H 'Accept-Language: zh-CN,zh;q=0.9' \
  -H 'Cache-Control: no-cache' \
  -H 'Connection: keep-alive' \
  -H 'Content-Type: application/json' \
  -b "$cookie_updated" \
  -H 'Origin: https://console.cloud.baidu-int.com' \
  -H 'Pragma: no-cache' \
  -H 'Referer: https://console.cloud.baidu-int.com/devops/icode/repos/baidu/baiduapp-android/settings/reviews/120090025/files/base...latest/.gitignore' \
  -H 'Sec-Fetch-Dest: empty' \
  -H 'Sec-Fetch-Mode: cors' \
  -H 'Sec-Fetch-Site: same-origin' \
  -H 'User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36' \
  -H 'X-Baidu-Int-UserName: renyuzhuo' \
  -H 'sec-ch-ua: "Chromium";v="146", "Not-A.Brand";v="24", "Google Chrome";v="146"' \
  -H 'sec-ch-ua-mobile: ?0' \
  -H 'sec-ch-ua-platform: "macOS"' \
  --data-raw "$(cat <<EOF
{"topic":"","branch":"master","repoName":"baidu/baiduapp-android/settings","changeId":120090025,"patchSetId":1,"commitId":"ed7beb454ccf843df53c8491981efced1b4e63ec","changeNumber":"120090025","subject":"【Sprint15.52】【BAIDUSEARCH-BUG-562370】合并代码","commentNumber":0,"score":$score,"currentRevision":"1","crOwner":"renyuzhuo","crReviewer":"renyuzhuo","unsatisfiedReviewers":[],"unsatisfiedSubmitSettings":[]}
EOF
)"