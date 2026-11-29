#!/bin/bash
# Compatibility launcher; prefer HereTalk.command
cd "$(dirname "$0")"
export HERETALK_OPEN=1
exec ./bin/heretalk
