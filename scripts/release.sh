#!/bin/bash
# scripts/release.sh: releases what is on origin/main while CI is off. Takes about four minutes.
#
# nelsong6/home-cluster's image/make.sh builds the image in a pod of the home cluster and runs
# its --self-test. This copies that image here, pushes it to romainecr with this PC's az sign-in
# (Nelson, 2026-12-26: "no ask, just do"), pins it in k8s/values.yaml, tags the commit, and waits
# for workout.romaine.life to run it. make.sh also prints a Tailscale link: nobody presses it.
# Needs `ssh cluster`, and az signed in. It works in a clone of its own, never in your checkout.
set -euo pipefail
umask 077
work=$(mktemp -d)
make=
finish() {
  # make.sh deletes its pod as it ends; it notices once the sleep it is in has ended.
  if [ -n "$make" ]; then kill "$make" 2> /dev/null || true; wait "$make" 2> /dev/null || true; fi
  rm -rf "$work"
}
trap finish EXIT
site=https://workout.romaine.life registry=romainecr.azurecr.io image=romainecr.azurecr.io/kill-me
git clone -q https://forgejo.romaine.life/romaine-life/kill-me.git "$work/app"
git clone -q --depth 1 https://forgejo.romaine.life/nelsong6/home-cluster.git "$work/home"
cd "$work/app"
commit=$(git rev-parse HEAD)
last=$(git tag -l 'v[0-9]*.[0-9]*.[0-9]*' | sort -V | tail -n 1)
version=${last%.*}.$((${last##*.} + 1))
echo "releasing $commit as $version, after $last"

bash "$work/home/image/make.sh" romaine-life/kill-me "$commit" "$version" aks > "$work/make.log" 2>&1 &
make=$!
# The link comes once the image is made and its self-test has passed.
until grep -q 'login.tailscale.com' "$work/make.log"; do
  kill -0 "$make" 2> /dev/null || { cat "$work/make.log" >&2; exit 1; }
  sleep 2
done
digest=$(grep -o 'self-test passed: sha256:[0-9a-f]\{64\}' "$work/make.log" | grep -o 'sha256:.*')
echo "built, self-test passed: $digest"

export pod='sudo -n k3s kubectl -n service-images exec image -c push --' work
sum=$(ssh cluster "$pod sha256sum /b/image.tar" | cut -d' ' -f1)
size=$(ssh cluster "$pod stat -c %s /b/image.tar")
ssh cluster "$pod cat /tools/oras" > "$work/oras"
[ "$(sha256sum < "$work/oras")" = "$(ssh cluster "$pod sha256sum /tools/oras" | cut -d' ' -f1)  -" ]
chmod +x "$work/oras"
# In pieces, since the cluster ends a long stream partway.
seq -w 0 $(((size - 1) / 8388608)) | xargs -P 4 -I{} bash -c '
  for try in 1 2 3; do
    ssh cluster "$pod dd if=/b/image.tar bs=8388608 skip=$((10#{})) count=1 2> /dev/null" > "$work/piece.{}" && exit 0
  done
  exit 1'
cat "$work"/piece.* > "$work/image.tar"
echo "$sum  $work/image.tar" | sha256sum -c --quiet

login=$work/auth.json
az acr login -n romainecr --expose-token --query accessToken -o tsv 2> /dev/null |
  "$work/oras" login $registry -u 00000000-0000-0000-0000-000000000000 --password-stdin --registry-config "$login" > /dev/null
# A version is one image for good.
! "$work/oras" resolve --registry-config "$login" "$image:$version" > /dev/null 2>&1 || { echo "$image:$version is there already" >&2; exit 1; }
"$work/oras" cp --no-tty --from-oci-layout "$work/image.tar@$digest" --to-registry-config "$login" "$image:$version" > /dev/null
[ "$("$work/oras" resolve --registry-config "$login" "$image:$version")" = "$digest" ]
echo "pushed $image:$version"

git pull -q --rebase
sed -i -e "s|^image: .*|image: $image:$version@$digest|" \
  -e "/^release:/,/^\$/{s|^  version: .*|  version: \"${version#v}\"|;s|^  date: .*|  date: \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"|}" k8s/values.yaml
[ "$(git diff --numstat)" = "$(printf '3\t3\tk8s/values.yaml')" ] || { git diff >&2; exit 1; }
git commit -qam "Pin $image $version"
git push -q origin HEAD:main "$commit:refs/tags/$version"
echo "pinned; waiting for $site"
for _ in $(seq 60); do
  if curl -s -m 5 "$site/api/version" | grep -F "\"${version#v}\""; then exit 0; fi
  sleep 3
done
echo "$site doesn't run $version after three minutes: look at Argo CD and the pod's log" >&2
exit 1
