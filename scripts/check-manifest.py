"""Check plugin metadata before a release. Run: python scripts/check-manifest.py

The community plugin directory reads manifest.json at the repository root, while
scripts/sync.py and the release assets use plugin/manifest.json. This check keeps
the two identical, keeps versions.json and CHANGELOG.md in step with the version,
and applies the directory's published manifest rules so a release is not blocked
by the automated review after it is tagged.
"""
from pathlib import Path
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
REQUIRED = ['id', 'name', 'version', 'minAppVersion', 'description', 'author', 'isDesktopOnly']
OPTIONAL = ['authorUrl', 'fundingUrl', 'helpUrl']
SEMVER = re.compile(r'^\d+\.\d+\.\d+$')
errors = []


def fail(message):
    errors.append(message)


def load(path):
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError) as error:
        fail(f'{path.relative_to(ROOT)}: cannot read JSON ({error})')
        return None


root_manifest = load(ROOT / 'manifest.json')
plugin_manifest = load(ROOT / 'plugin' / 'manifest.json')
versions = load(ROOT / 'versions.json')

if root_manifest is not None and plugin_manifest is not None:
    if (ROOT / 'manifest.json').read_bytes() != (ROOT / 'plugin' / 'manifest.json').read_bytes():
        fail('manifest.json and plugin/manifest.json differ; copy one over the other')

m = root_manifest or {}
for key in REQUIRED:
    if key not in m:
        fail(f'manifest.json: missing "{key}"')
for key in m:
    if key not in REQUIRED + OPTIONAL:
        fail(f'manifest.json: unexpected field "{key}"')

plugin_id = m.get('id', '')
if not re.fullmatch(r'[a-z]+(-[a-z]+)*', plugin_id):
    fail('id: use lowercase letters and hyphens only')
if 'obsidian' in plugin_id or plugin_id.endswith('plugin'):
    fail('id: must not contain "obsidian" or end with "plugin"')

name = m.get('name', '')
if not re.fullmatch(r"[A-Za-z0-9 +()\-]+", name):
    fail('name: Basic Latin letters, digits, spaces, hyphen, plus and parentheses only')
if re.search(r'obsi|sidian|plugin', name, re.I) or name.lower().startswith('ob'):
    fail('name: must not contain Obsidian (or Obsi-/-sidian) or the word Plugin')

description = m.get('description', '')
if not 10 <= len(description) <= 250:
    fail(f'description: {len(description)} characters, allowed 10-250')
if not description.endswith(('.', '!', '?')):
    fail('description: end with an ASCII period')
if re.search(r'obsidian', description, re.I):
    fail('description: must not mention Obsidian')
if re.search(r'\b(this|the|a) (plugin|tool)\b|^this is', description, re.I):
    fail('description: do not refer to the plugin itself; start with what it does')
if name and description.lower().startswith(name.lower()):
    fail('description: must not start with the plugin name')
if any(ord(c) > 0x2FFF for c in description):
    fail('description: avoid emoji and non-Latin special characters')

version = m.get('version', '')
if not SEMVER.match(version):
    fail(f'version: "{version}" is not x.y.z')
if not SEMVER.match(m.get('minAppVersion', '')):
    fail('minAppVersion: not x.y.z')
if m.get('isDesktopOnly') is not True:
    fail('isDesktopOnly: must be true (main.js uses Node.js fs, os, path and child_process)')
for key in ('authorUrl', 'fundingUrl', 'helpUrl'):
    if key in m and not str(m[key]).startswith('https://'):
        fail(f'{key}: must be an https URL')

if isinstance(versions, dict):
    if versions.get(version) != m.get('minAppVersion'):
        fail(f'versions.json: "{version}" must map to minAppVersion "{m.get("minAppVersion")}"')
    for key, value in versions.items():
        if not SEMVER.match(key) or not SEMVER.match(str(value)):
            fail(f'versions.json: "{key}": "{value}" is not x.y.z → x.y.z')

changelog = (ROOT / 'CHANGELOG.md').read_text(encoding='utf-8')
if not re.search(rf'^## {re.escape(version)}\b', changelog, re.M):
    fail(f'CHANGELOG.md: no "## {version}" heading')

for readme, other in (('README.md', 'README.zh-CN.md'), ('README.zh-CN.md', 'README.md')):
    path = ROOT / readme
    if not path.exists():
        fail(f'{readme}: missing')
    elif other not in path.read_text(encoding='utf-8'):
        fail(f'{readme}: must link to {other}')

if errors:
    print('FAIL: plugin metadata check')
    for message in errors:
        print(f'  - {message}')
    sys.exit(1)
print(f'PASS: manifest.json == plugin/manifest.json ({plugin_id} {version}); versions.json, CHANGELOG.md and README links in step; directory manifest rules met.')
