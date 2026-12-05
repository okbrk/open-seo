#!/usr/bin/env bash
set -euo pipefail

emit() {
  echo "$1=$2"
  if [ -n "${GITHUB_OUTPUT:-}" ]; then
    echo "$1=$2" >>"$GITHUB_OUTPUT"
  fi
}

main() {
  local upstream_url="${UPSTREAM_URL:-https://github.com/every-app/open-seo.git}"
  local target="${TARGET_REF:-origin/main}"
  local tags=() patches=() base="" latest tag branch commit

  git fetch --quiet --no-tags --force "$upstream_url" 'refs/tags/v*:refs/upstream-tags/v*'

  mapfile -t tags < <(
    git for-each-ref --sort=-version:refname --format='%(refname:lstrip=2)' 'refs/upstream-tags/v*' |
      grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$'
  )
  if [ "${#tags[@]}" -eq 0 ]; then
    echo "no upstream release tags at $upstream_url" >&2
    return 1
  fi
  latest="${tags[0]}"

  for tag in "${tags[@]}"; do
    if git merge-base --is-ancestor "refs/upstream-tags/$tag" "$target"; then
      base="$tag"
      break
    fi
  done
  if [ -z "$base" ]; then
    echo "no upstream release is an ancestor of $target" >&2
    return 1
  fi

  emit base "$base"
  emit latest "$latest"
  if [ "$base" = "$latest" ]; then
    emit status current
    return 0
  fi

  mapfile -t patches < <(
    git rev-list --reverse --topo-order --no-merges --ancestry-path="refs/upstream-tags/$base" \
      "$target" --not --glob='refs/upstream-tags/*'
  )
  emit patches "${#patches[@]}"

  branch="sync/$latest"
  git switch --quiet --force-create "$branch" "refs/upstream-tags/$latest"

  for commit in "${patches[@]}"; do
    if ! git cherry-pick --empty=drop "$commit" >/dev/null 2>&1; then
      echo "conflict replaying $(git log -1 --format='%h %s' "$commit") onto $latest:" >&2
      git diff --name-only --diff-filter=U >&2
      git cherry-pick --abort
      emit status conflict
      return 1
    fi
  done

  git merge --quiet --strategy=ours --no-ff -m "Move the fork onto upstream $latest" "$target"
  emit branch "$branch"
  emit status prepared
}

main "$@"
