#!/usr/bin/env bash
# Moves the recovery tags onto the commit IDs that the history rewrite of December 11, 2026 gave them.
#
# The rewrite gave every commit a new ID, and tools/rewritten-commits.txt pairs each earlier ID with its new one.
# The backup workflows name a saved version's tag after its commit (recovery/<ID> and draft-recovery/<ID>), so the
# tags made before the rewrite still carry the earlier IDs, and through them GitHub still holds the old commits.
# Claude's cloud sessions cannot change tags, so the owner runs this once from any copy of the repository that can
# push to GitHub, for example a codespace on main:
#
#   bash tools/move-recovery-tags.sh
#
# For each tag under an earlier ID it checks that the new commit has exactly the same files, adds the tag under the
# new ID, and only then deletes the tag under the earlier ID and the helper branch rewrite/saved-versions (which
# kept the new commits on GitHub until their tags existed). It shows the counts and asks before it changes
# anything; --yes skips the question. It never pushes a branch. Restore accepts the earlier and the new ID before
# and after (tools/restore-guide.py), but links in run summaries from before December 11 that name an earlier ID
# stop opening. Running it again changes nothing. Works with the bash 3.2 that macOS ships.

set -euo pipefail

remote=origin
helper=rewrite/saved-versions
map_path=tools/rewritten-commits.txt
answer=${1:-}

cd "$(git rev-parse --show-toplevel)"
if [ "$(git rev-parse --show-object-format 2>/dev/null)" != sha256 ]; then
  echo "Run this inside a copy of the tama-atlas repository."
  exit 1
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

echo "Reading every branch and tag on GitHub..."
git fetch -q --unshallow "$remote" 2>/dev/null || true
git fetch -q "$remote" "+refs/heads/*:refs/remotes/$remote/*" "+refs/tags/*:refs/tags/*"

# The list comes from GitHub's main, so an older copy reads the same pairs.
if ! git show "$remote/main:$map_path" > "$tmp/map" 2>/dev/null; then
  echo "GitHub's main has no $map_path. Nothing was changed."
  exit 1
fi
if grep -v '^#' "$tmp/map" | grep -vqE '^[0-9a-f]{64} [0-9a-f]{64}$'; then
  echo "$map_path has a line that is not an earlier ID and a new ID. Nothing was changed."
  exit 1
fi

git ls-remote "$remote" 'refs/tags/*' | grep -v '\^{}$' > "$tmp/tags" || true

# One line for each tag under an earlier ID: its commit, scope, earlier ID and new ID.
awk 'NR == FNR { if ($1 !~ /^#/ && NF == 2) pair[$1] = $2; next }
     { n = split($2, part, "/")
       if (n == 4 && (part[3] == "recovery" || part[3] == "draft-recovery") && (part[4] in pair))
         print $1, part[3], part[4], pair[part[4]] }' "$tmp/map" "$tmp/tags" > "$tmp/old"

add=()
del=()
problems=0
while read -r target scope old new; do
  new_ref="refs/tags/$scope/$new"
  if ! git cat-file -e "$new^{commit}" 2>/dev/null; then
    echo "Not on GitHub: the new commit for $scope/${old:0:12} (${new:0:12})"
    problems=$((problems + 1))
    continue
  fi
  if [ "$(git rev-parse "$target^{tree}")" != "$(git rev-parse "$new^{tree}")" ]; then
    echo "Different files: $scope/${old:0:12} and its new commit ${new:0:12}"
    problems=$((problems + 1))
    continue
  fi
  existing=$(awk -v ref="$new_ref" '$2 == ref { print $1 }' "$tmp/tags")
  if [ -z "$existing" ]; then
    add+=("$new:$new_ref")
  elif [ "$existing" != "$new" ]; then
    echo "Already taken: $scope/${new:0:12} points at another commit"
    problems=$((problems + 1))
    continue
  fi
  del+=(":refs/tags/$scope/$old")
done < "$tmp/old"

helper_sha=$(git ls-remote "$remote" "refs/heads/$helper" | cut -f1)

echo
echo "Tags to add under their new IDs: ${#add[@]}"
echo "Tags to delete under earlier IDs: ${#del[@]}"
if [ -n "$helper_sha" ]; then echo "Helper branch to delete: $helper"; else echo "Helper branch to delete: none"; fi
echo "Problems: $problems"
echo

if [ "$problems" -gt 0 ]; then
  echo "Nothing was changed. Send these lines to whoever is looking after the rewrite."
  exit 1
fi
if [ ${#del[@]} -eq 0 ] && [ -z "$helper_sha" ]; then
  echo "Nothing to move: no tag uses an earlier ID."
  exit 0
fi
if [ "$answer" != "--yes" ]; then
  read -r -p "Type yes to move them: " answer
  if [ "$answer" != yes ]; then
    echo "Nothing was changed."
    exit 0
  fi
fi

if [ ${#add[@]} -gt 0 ]; then
  echo "Adding ${#add[@]} tags..."
  git push -q --atomic "$remote" "${add[@]}"
fi
if [ ${#del[@]} -gt 0 ]; then
  echo "Deleting ${#del[@]} tags..."
  git push -q --atomic "$remote" "${del[@]}"
fi

# The new tags now keep every saved version on GitHub, so the helper branch can go.
git ls-remote "$remote" 'refs/tags/*' | grep -v '\^{}$' > "$tmp/tags" || true
left=$(awk 'NR == FNR { if ($1 !~ /^#/ && NF == 2) pair[$1] = 1; next }
            { n = split($2, part, "/"); if (part[n] in pair) count++ }
            END { print count + 0 }' "$tmp/map" "$tmp/tags")
if [ "$left" -gt 0 ]; then
  echo "$left tags still use an earlier ID, so the helper branch stays. Run this again."
  exit 1
fi
if [ -n "$helper_sha" ]; then
  echo "Deleting the helper branch $helper..."
  git push -q --force-with-lease="refs/heads/$helper:$helper_sha" "$remote" ":refs/heads/$helper"
fi

echo
echo "All done: no tag uses an earlier ID. You can delete this codespace."
