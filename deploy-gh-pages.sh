#!/usr/bin/env bash
# 빌드 결과(dist)를 gh-pages 브랜치로 배포합니다.
# GitHub Actions 워크플로를 쓰지 않고 정적 브랜치로 배포하는 이유는 README의 '배포' 항목을 참고하세요.
set -euo pipefail
cd "$(dirname "$0")"

export PATH="${NODE_BIN:-/workspace/.tools/node/bin}:$PATH"

echo "▶ 테스트"
npm test

echo "▶ 빌드"
npm run build

echo "▶ gh-pages 브랜치에 커밋 생성"
prev="$(git ls-remote --heads origin gh-pages | cut -f1)"
index_file="$(mktemp)"
rm -f "$index_file"
tree=$(GIT_INDEX_FILE="$index_file" git --work-tree=dist add -A -f . >/dev/null && GIT_INDEX_FILE="$index_file" git write-tree)
rm -f "$index_file"
if [ -n "$prev" ]; then
  commit=$(git commit-tree "$tree" -p "$prev" -m "deploy: $(date '+%Y-%m-%d %H:%M:%S') 정적 빌드")
else
  commit=$(git commit-tree "$tree" -m "deploy: $(date '+%Y-%m-%d %H:%M:%S') 정적 빌드")
fi

echo "▶ push"
git push origin "$commit:refs/heads/gh-pages"
echo "✅ 배포 요청 완료: $commit"
echo "   https://yeonggyulim.github.io/trip-split/"
