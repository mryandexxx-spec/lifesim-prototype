#!/usr/bin/env python3
"""Scope only the copied GFX-09 browser storage boundary.

Called by gfx-09-publish.py with prepared laboratory-relative files. No source
file or production output is changed. Existing save schemas, verification,
readback, migration, backup and uncertainty fences remain the same functions.
"""

import hashlib
import re
from collections import Counter
from html.parser import HTMLParser


# Counts describe native API references in the actual served modules before
# scoping. Adding another persistent caller, even in an admitted module, needs
# review instead of silently inheriting the mirrored production implementation.
PERSISTENCE_INVENTORY = {
    "src/game.js": {"localStorage": 15, "navigator.locks": 2},
    # Three references to the injected lock provider; its physical resource is
    # scoped only in the mirrored module, with its native grant checks intact.
    "src/city/persistence-session.js": {"navigator.locks": 3},
    "src/cas-create-ui.js": {"indexedDB": 1, "BroadcastChannel": 2},
    "a5-preview/verified-cache.mjs": {"indexedDB": 1},
    "a5-preview/editor-verified-cache.mjs": {"indexedDB": 1, "BroadcastChannel": 3},
}
NATIVE_NAMES = {"localStorage", "sessionStorage", "indexedDB", "caches", "BroadcastChannel", "locks"}
PERSISTENCE_WORD = re.compile(r"\b(?:localStorage|sessionStorage|indexedDB|caches|BroadcastChannel|locks)\b")


def js_tokens(source):
    """Tokenize relevant JS without treating comments or quoted text as code.

    Template expressions remain executable tokens. Regex bodies and quoted
    strings are skipped; simple quoted member names stay distinguishable for
    window['localStorage'] and navigator['locks']. This is a bounded source
    inventory, not a sandbox against intentionally obfuscated JavaScript.
    """
    tokens = []
    size = len(source)

    def code(at, template_expression=False):
        depth = 0
        regexp_allowed = True
        parens = []
        last_word = None
        while at < size:
            char = source[at]
            if char.isspace():
                at += 1
                continue
            if source.startswith("//", at):
                end = source.find("\n", at + 2)
                at = size if end < 0 else end + 1
                continue
            if source.startswith("/*", at):
                end = source.find("*/", at + 2)
                if end < 0:
                    fail("unterminated JavaScript comment")
                at = end + 2
                continue
            if char in "\"'":
                quote, start = char, at + 1
                at += 1
                while at < size and source[at] != quote:
                    at += 2 if source[at] == "\\" else 1
                if at >= size:
                    fail("unterminated JavaScript string")
                tokens.append(("string", source[start:at]))
                at += 1
                regexp_allowed, last_word = False, None
                continue
            if char == "`":
                at += 1
                while at < size:
                    if source[at] == "\\":
                        at += 2
                    elif source[at] == "`":
                        at += 1
                        break
                    elif source.startswith("${", at):
                        at = code(at + 2, True)
                    else:
                        at += 1
                else:
                    fail("unterminated JavaScript template")
                tokens.append(("literal", "template"))
                regexp_allowed, last_word = False, None
                continue
            if char == "/" and regexp_allowed:
                at += 1
                in_class = False
                while at < size:
                    current = source[at]
                    if current == "\\":
                        at += 2
                        continue
                    if current == "[":
                        in_class = True
                    elif current == "]":
                        in_class = False
                    elif current == "/" and not in_class:
                        at += 1
                        while at < size and source[at].isalpha():
                            at += 1
                        break
                    elif current in "\r\n":
                        fail("unrecognized JavaScript regular expression")
                    at += 1
                else:
                    fail("unterminated JavaScript regular expression")
                tokens.append(("literal", "regexp"))
                regexp_allowed, last_word = False, None
                continue
            if char.isalpha() or char in "_$":
                start = at
                at += 1
                while at < size and (source[at].isalnum() or source[at] in "_$"):
                    at += 1
                word = source[start:at]
                tokens.append(("word", word))
                regexp_allowed = word in {"return", "throw", "case", "delete", "void", "typeof", "instanceof", "in", "of", "yield", "await", "else", "do"}
                last_word = word
                continue
            if char.isdigit():
                at += 1
                while at < size and (source[at].isalnum() or source[at] in "._"):
                    at += 1
                tokens.append(("literal", "number"))
                regexp_allowed, last_word = False, None
                continue
            if char == "}" and template_expression and depth == 0:
                return at + 1
            if char == "{":
                depth += 1
            elif char == "}":
                depth -= 1
            if char == "(":
                parens.append(last_word in {"if", "for", "while", "switch", "catch", "with"})
                regexp_allowed = True
            elif char == ")":
                regexp_allowed = parens.pop() if parens else False
            else:
                regexp_allowed = char not in "]."
            pair = source[at:at + 2]
            if pair in {"?.", "++", "--"}:
                tokens.append(("punct", pair))
                at += 2
                regexp_allowed = False
            else:
                tokens.append(("punct", char))
                at += 1
            last_word = None
        if template_expression:
            fail("unterminated JavaScript template expression")
        return at

    code(0)
    return tokens


class InlineScripts(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.active = False
        self.sources = []

    def handle_starttag(self, tag, attrs):
        if tag != "script":
            return
        values = dict(attrs)
        self.active = not values.get("src") and values.get("type", "").lower() in {
            "", "module", "text/javascript", "application/javascript"
        }

    def handle_endtag(self, tag):
        if tag == "script":
            self.active = False

    def handle_data(self, data):
        if self.active:
            self.sources.append(data)


def persistence_inventory(files):
    found = {}
    for path, raw in sorted(files.items()):
        if not path.endswith((".js", ".mjs", ".html")):
            continue
        source = raw.decode("utf-8")
        if not PERSISTENCE_WORD.search(source):
            continue
        if path.endswith(".html"):
            scripts = InlineScripts()
            scripts.feed(source)
            source = "\n".join(scripts.sources)
        tokens = js_tokens(source)
        observed = Counter()
        for at, (kind, value) in enumerate(tokens):
            previous = tokens[at - 1][1] if at else None
            following = tokens[at + 1][1] if at + 1 < len(tokens) else None
            receiver_at = at - 2
            if receiver_at >= 0 and tokens[receiver_at][1] == "?.":
                receiver_at -= 1
            receiver = tokens[receiver_at] if receiver_at >= 0 else None
            member_string = kind == "string" and previous == "[" and following == "]" and receiver is not None and (
                receiver[0] == "word" and receiver[1] not in {"return", "yield", "case"}
                or receiver[1] in {"]", ")", "}"}
            )
            if value in NATIVE_NAMES and (kind == "word" or member_string):
                observed["navigator.locks" if value == "locks" else value] += 1
                if path == "src/game.js" and value == "localStorage" and (member_string or previous in {".", "?."}):
                    fail(path + ": native member access bypasses the lexical storage capability")
        if observed:
            found[path] = dict(observed)
    if found != PERSISTENCE_INVENTORY:
        unexpected = {path: calls for path, calls in found.items() if calls != PERSISTENCE_INVENTORY.get(path)}
        missing = {path: calls for path, calls in PERSISTENCE_INVENTORY.items() if path not in found}
        fail("unreviewed persistent browser API inventory: " + repr({"changed": unexpected, "missing": missing}))
    return found


def fail(message):
    raise RuntimeError("GFX09 storage staging: " + message)


def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def replace_exact(source, path, label, old, new, changes):
    if source.count(old) != 1:
        fail(f"{path}: {label}: expected exactly one original anchor")
    changes.append({
        "file": path,
        "id": label,
        "count": 1,
        "oldAnchorSha256": digest(old),
        "newAnchorSha256": digest(new),
    })
    return source.replace(old, new, 1)


def prepend(source, path, names, changes, relative="../storage.mjs"):
    if "storage.mjs" in source:
        fail(path + ": pre-existing storage override")
    line = "import {" + ",".join(names) + "} from '" + relative + "';\n"
    changes.append({"file": path, "id": "fixed-laboratory-storage-import", "exports": names})
    return line + source


def stage_game(source, changes):
    path = "src/game.js"
    if "window.localStorage" in source or "globalThis.localStorage" in source:
        fail(path + ": native storage access bypasses the admitted lexical binding")
    source = prepend(source, path,
        ["labStorage as localStorage", "isLabSaveStorageEvent"], changes)
    source = replace_exact(source, path, "physical-laboratory-storage-events",
        " if(event.key===null||event.key===SAVE_KEY||event.key===mobR4Key||event.key===registryReleaseKey)verifyIndependentStorage();",
        " if(isLabSaveStorageEvent(event))verifyIndependentStorage();", changes)
    # Both automatic cutover and recovery use the same branded provider module.
    # No actual save read may precede the initial exclusive grant. Resolving the
    # lexical storage capability itself is not a read and preserves getter errors.
    admission = "try{cityLeaseAdmission=await acquireSaveLease(navigator.locks,registryReleaseKey);}"
    first_read = re.search(r"\b(?:saveStorage|localStorage)\.getItem\(", source)
    if source.count(admission) != 1 or first_read is None or source.index(admission) > first_read.start():
        fail(path + ": a save read precedes the exclusive lease or its exact anchor changed")
    return source


def stage_city_session(source, changes):
    path = "src/city/persistence-session.js"
    source = prepend(source, path, ["LAB_SAVE_LOCK"], changes, relative="../../storage.mjs")
    source = replace_exact(source, path, "independent-laboratory-save-lease",
        "locks.request('lifesim:'+boundKey,{mode:'exclusive',ifAvailable:true},lock=>{",
        "locks.request(LAB_SAVE_LOCK,{mode:'exclusive',ifAvailable:true},lock=>{", changes)
    # Only the physical browser resource changes. The logical boundKey, private
    # grant/epoch checks, readback and native write kernel remain the same.
    return source

def stage_portraits(source, changes):
    path = "src/cas-create-ui.js"
    source = prepend(source, path, ["LAB_PORTRAIT_DB", "LAB_ASSET_CHANNEL_PREFIX"], changes)
    source = replace_exact(source, path, "independent-laboratory-portrait-database",
        "win.indexedDB.open('lifesim-registry-portraits',1)",
        "win.indexedDB.open(LAB_PORTRAIT_DB,1)", changes)
    source = replace_exact(source, path, "independent-laboratory-editor-channel",
        "new win.BroadcastChannel('lifesim-cas-assets-'+token)",
        "new win.BroadcastChannel(LAB_ASSET_CHANNEL_PREFIX+token)", changes)
    return source


def stage_verified_cache(source, path, changes):
    # This package identity is unchanged from the SHA-verified CAS source. Only
    # its browser database and channels change scope; receipt checks still run.
    original = "lifesim-cas-d5-35c87caa4c6122bcf2ca673ec6150827399bc48dbc1185c81f73e38f38ab4a04"
    names = ["LAB_CAS_DB_PREFIX"]
    if path.endswith("/editor-verified-cache.mjs"):
        names += ["LAB_ASSET_CHANNEL_PREFIX", "LAB_WORLD_CHANNEL_PREFIX"]
    source = prepend(source, path, names, changes)
    source = replace_exact(source, path, "independent-laboratory-asset-database",
        "'" + original + "'", "LAB_CAS_DB_PREFIX+'" + original.removeprefix("lifesim-cas-") + "'", changes)
    if path.endswith("/editor-verified-cache.mjs"):
        source = replace_exact(source, path, "independent-laboratory-editor-asset-channel",
            "new BroadcastChannel('lifesim-cas-assets-'+editorSession)",
            "new BroadcastChannel(LAB_ASSET_CHANNEL_PREFIX+editorSession)", changes)
        source = replace_exact(source, path, "independent-laboratory-world-asset-channel",
            "new BroadcastChannel('lifesim-cas-world-'+worldAssetSession)",
            "new BroadcastChannel(LAB_WORLD_CHANNEL_PREFIX+worldAssetSession)", changes)
    return source


def stage_storage(files, changes):
    """Atomically update the five admitted laboratory module copies in memory.

    `files` maps paths relative to gfx09/ to bytes. Authoritative input/output
    digests and the unchanged production file set are recorded by the caller.
    The storage helper itself is copied to gfx09/storage.mjs by that caller.
    """
    paths = ("src/game.js", "src/city/persistence-session.js", "src/cas-create-ui.js",
        "a5-preview/verified-cache.mjs", "a5-preview/editor-verified-cache.mjs")
    if any(path not in files for path in paths):
        fail("missing required mirrored browser module")
    inventory = persistence_inventory(files)
    prepared = {}
    receipts = []
    for path in paths:
        source = files[path].decode("utf-8")
        if path == "src/game.js":
            source = stage_game(source, receipts)
        elif path == "src/city/persistence-session.js":
            source = stage_city_session(source, receipts)
        elif path == "src/cas-create-ui.js":
            source = stage_portraits(source, receipts)
        else:
            source = stage_verified_cache(source, path, receipts)
        prepared[path] = source.encode("utf-8")
    files.update(prepared)
    receipts.append({"id": "reviewed-persistent-browser-api-inventory", "files": inventory})
    changes.extend(receipts)
