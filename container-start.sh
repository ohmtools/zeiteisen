#!/bin/sh
set -eu

site=${SITE_URL:-}
while [ "$site" != "${site%/}" ]; do site=${site%/}; done
case $site in
  "") echo "zeiteisen: SITE_URL is empty, link previews get no image" >&2 ;;
  http://* | https://*) ;;
  *)
    echo "zeiteisen: SITE_URL must start with https:// (got: $site)" >&2
    exit 1
    ;;
esac
# The value lands in HTML attributes and in sed below
case $site in
  *[!][A-Za-z0-9._~:/%-]*)
    echo "zeiteisen: SITE_URL contains characters not allowed in an origin: $site" >&2
    exit 1
    ;;
esac

out=/public/_site
if ! [ -w "$out" ]; then
  echo "zeiteisen: $out is not writable (the image declares it as a volume)" >&2
  exit 1
fi
cd /opt/zeiteisen/site
find . -type f | while IFS= read -r f; do
  mkdir -p "$out/${f%/*}"
  sed "s|__SITE_URL__|$site|g" "$f" >"$out/$f"
done

exec static-web-server "$@"
