#!/bin/zsh
# Delete everything temporary: out/ (test stills, contact sheets, render temp, caches, stems) and Python caches.
# Finished videos (exports/) and the per-video sources (shorts/, src/) are never touched.
# Files go to the Trash (macOS `trash`, Linux `gio trash`; empty it to free the space), or are deleted if neither exists.
cd "$(dirname "$0")/.."
items=(out/*(N) out/.[!.]*(N) shorts/**/__pycache__(N/) scripts/**/__pycache__(N/))
items=(${items:#*/.DS_Store})
(( ${#items} )) || { echo "nothing to clean"; exit 0; }
du -shc $items | tail -1
if (( $+commands[trash] )); then trash $items && echo "moved to Trash: ${#items} items"
elif (( $+commands[gio] )); then gio trash -- $items && echo "moved to Trash: ${#items} items"
else rm -rf -- $items && echo "deleted: ${#items} items"; fi
