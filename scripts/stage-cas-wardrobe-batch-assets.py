"""Stage one checked public wardrobe batch; no native authoring or registration.

This module deliberately has no release URL, garment pins, or default lock.
The caller supplies a reviewed lock next to its manifest and public notices.
"""
import argparse
import hashlib
import io
import json
import pathlib
import re
import stat
import struct
import urllib.parse
import urllib.request
import zipfile

P = pathlib.Path
# Existing PUBLIC elegant/footwear manifests pin these canonical CC0 bytes.
CC0_BYTES = 6962
CC0_SHA256 = 'f6089cba01cb570a24712b41ab8a586ccd3cc5ef53dc266ca50b95c288956d2c'
PUBLIC_RELEASE_PATH = '/mryandexxx-spec/lifesim-prototype/releases/download/'
RECEIPT_PATH = 'wardrobe-batch-assets.json'
# W07 admits exactly the reviewed eight upper IDs for this one version.
# Generic fixture and earlier-package intake remains bounded to 2–4 items.
TEMPLATE_V2_IDS = frozenset((
    'male_crewneck01',
    'male_knit_grid01',
    'male_knit_relaxed01',
    'male_knit_sage01',
    'male_sweater01',
    'male_tee_navy01',
    'male_tee_relaxed01',
    'male_tee_stripe01',
))

# W08 adds exactly four reviewed female uppers, preserving all v2 IDs.
TEMPLATE_V3_IDS = TEMPLATE_V2_IDS | frozenset((
    'female_sport_graphite01',
    'female_sport_teal01',
    'female_top_plum01',
    'female_top_stripe01',
))

# W09: exact reviewed lower set, not a generic mixed-slot intake.
TEMPLATE_V4_LOWER_IDS = frozenset((
    'female_shorts_olive01',
    'female_sport_navy01',
    'male_jeans_indigo01',
    'male_trousers_sand01',
))
TEMPLATE_V4_IDS = TEMPLATE_V3_IDS | TEMPLATE_V4_LOWER_IDS
# W10 adds exactly the three reviewed mid-sleeve uppers; lower ownership unchanged.
TEMPLATE_V5_IDS = TEMPLATE_V4_IDS | frozenset((
    'male_mid_sleeve_burgundy01',
    'male_mid_sleeve_cream01',
    'male_mid_sleeve_navy01',
))


def need(condition, reason):
    if not condition:
        raise ValueError('wardrobe batch package ' + reason)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def object_json(raw, label):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            need(key not in result, 'duplicate JSON key in ' + label)
            result[key] = value
        return result
    result = json.loads(raw.decode('utf-8'), object_pairs_hook=unique)
    need(type(result) is dict, 'JSON object required for ' + label)
    return result


def exact_keys(value, keys, label):
    need(type(value) is dict and set(value) == set(keys), label + ' fields')


def hash_row(value, label):
    exact_keys(value, ('bytes', 'sha256'), label)
    need(type(value['bytes']) is int and value['bytes'] > 0, label + ' length')
    need(type(value['sha256']) is str and re.fullmatch(r'[0-9a-f]{64}', value['sha256']), label + ' SHA256')


def verify_bytes(raw, expected, label):
    hash_row(expected, label)
    need(len(raw) == expected['bytes'] and sha(raw) == expected['sha256'], label + ' digest')


def safe_relative(name):
    need(type(name) is str and name and '\\' not in name, 'invalid relative path')
    path = pathlib.PurePosixPath(name)
    need(name == path.as_posix() and not path.is_absolute() and '..' not in path.parts, 'unsafe relative path ' + name)
    return path


def stage_path(stage, name):
    safe_relative(name)
    target = stage / name
    need(target.resolve().is_relative_to(stage), 'stage path escape ' + name)
    for part in (target, *target.parents):
        need(not part.is_symlink(), 'stage symlink ' + name)
        if part == stage:
            break
        if part != target and part.exists():
            need(part.is_dir(), 'stage parent is not a directory ' + name)
    return target


def release_bytes(release, archive):
    exact_keys(release, ('url', 'bytes', 'sha256'), 'release')
    expected = {key: release[key] for key in ('bytes', 'sha256')}
    hash_row(expected, 'release')
    url = urllib.parse.urlsplit(release['url'])
    need(url.scheme == 'https' and url.netloc == 'github.com' and not url.query and not url.fragment, 'public release URL')
    need(url.path.startswith(PUBLIC_RELEASE_PATH), 'public repository release URL')
    tail = url.path.removeprefix(PUBLIC_RELEASE_PATH)
    need(re.fullmatch(r'[A-Za-z0-9._-]+/[A-Za-z0-9._-]+\.zip', tail), 'versioned release URL')
    if archive is not None:
        path = P(archive)
        need(path.is_file() and not path.is_symlink() and path.stat().st_size == expected['bytes'], 'archive file length')
        raw = path.read_bytes()
    else:
        with urllib.request.urlopen(release['url'], timeout=120) as response:
            need(urllib.parse.urlsplit(response.geturl()).scheme == 'https', 'release redirect scheme')
            raw = response.read(expected['bytes'] + 1)
    verify_bytes(raw, expected, 'archive')
    return raw


def install(stage, lock_path, archive=None, *, coverage_policy='source-delete-rays-3profile-v1'):
    """Return verified staged path -> {bytes, sha256} records.

    stage is the existing CAS staging directory. No cache/catalog/module is
    patched here. Every payload and notice is verified before any write.
    """
    need(coverage_policy in ('source-delete-rays-3profile-v1', 'template-inherited-upper-v1', 'template-inherited-slots-v1'), 'known coverage policy')
    stage, lock_path = P(stage), P(lock_path)
    need(stage.is_dir() and not stage.is_symlink(), 'existing regular stage directory')
    stage = stage.resolve()
    need(lock_path.is_file() and not lock_path.is_symlink(), 'reviewed lock file')
    lock_raw = lock_path.read_bytes()
    lock = object_json(lock_raw, 'lock')
    exact_keys(lock, ('schema', 'package', 'release', 'manifest', 'accepted'), 'lock')
    need(type(lock['schema']) is int and lock['schema'] == 1, 'lock schema')
    package = lock['package']
    need(type(package) is str and re.fullmatch(r'cas-wardrobe-[a-z0-9]+(?:-[a-z0-9]+)*', package), 'package name')
    accepted = lock['accepted']
    need(type(accepted) is list, 'accepted batch size')
    if package == 'cas-wardrobe-template-v5':
        need(len(accepted) == 19, 'accepted v5 batch size')
    elif package == 'cas-wardrobe-template-v4':
        need(len(accepted) == 16, 'accepted v4 batch size')
    elif package == 'cas-wardrobe-template-v3':
        need(len(accepted) == 12, 'accepted v3 batch size')
    elif package == 'cas-wardrobe-template-v2':
        need(len(accepted) == 8, 'accepted v2 batch size')
    else:
        need(2 <= len(accepted) <= 4, 'accepted batch size')
    need(all(type(item) is str and re.fullmatch(r'(?:male|female)_[a-z][a-z0-9_]{0,47}', item) for item in accepted), 'runtime aliases')
    need(len(accepted) == len(set(accepted)), 'duplicate runtime alias')
    if package == 'cas-wardrobe-template-v5':
        need(set(accepted) == TEMPLATE_V5_IDS, 'exact v5 runtime aliases')
        need(coverage_policy == 'template-inherited-slots-v1', 'v5 coverage policy')
    elif package == 'cas-wardrobe-template-v4':
        need(set(accepted) == TEMPLATE_V4_IDS, 'exact v4 runtime aliases')
        need(coverage_policy == 'template-inherited-slots-v1', 'v4 coverage policy')
    elif package == 'cas-wardrobe-template-v3':
        need(set(accepted) == TEMPLATE_V3_IDS, 'exact v3 runtime aliases')
        need(coverage_policy == 'template-inherited-upper-v1', 'v3 coverage policy')
    elif package == 'cas-wardrobe-template-v2':
        need(set(accepted) == TEMPLATE_V2_IDS, 'exact v2 runtime aliases')
        need(coverage_policy == 'template-inherited-upper-v1', 'v2 coverage policy')
    need(coverage_policy != 'template-inherited-slots-v1' or package in ('cas-wardrobe-template-v4', 'cas-wardrobe-template-v5'), 'mixed slot policy requires exact v4 package or exact v5 package')
    accepted = sorted(accepted)
    checked = lock_path.resolve().parent
    manifest_path = checked / 'manifest.json'
    need(manifest_path.is_file() and not manifest_path.is_symlink(), 'checked manifest file')
    manifest_raw = manifest_path.read_bytes()
    verify_bytes(manifest_raw, lock['manifest'], 'checked manifest')
    manifest = object_json(manifest_raw, 'manifest')
    exact_keys(manifest, ('schema', 'package', 'license', 'assets', 'files'), 'manifest')
    need(type(manifest['schema']) is int and manifest['schema'] == 1 and manifest['package'] == package, 'manifest identity')
    need(manifest['license'] == 'CC0-1.0', 'asset license')
    need(type(manifest['assets']) is dict and set(manifest['assets']) == set(accepted), 'accepted manifest subset')
    need(type(manifest['files']) is dict, 'manifest file inventory')
    paths = {
        'licenses/CC0-1.0.md': 'licenses/' + package + '/CC0-1.0.md',
        'licenses/NOTICE.md': 'licenses/' + package + '/NOTICE.md',
    }
    bodies = {}
    for asset in accepted:
        item = manifest['assets'][asset]
        exact_keys(item, ('sex', 'slot', 'bodySourceSHA256'), 'asset ' + asset)
        need(item['sex'] in ('male', 'female') and asset.startswith(item['sex'] + '_'), 'asset sex ' + asset)
        if package in ('cas-wardrobe-template-v4', 'cas-wardrobe-template-v5'):
            expected_slot = 'lower' if asset in TEMPLATE_V4_LOWER_IDS else 'upper'
            need(item['slot'] == expected_slot, 'exact ' + package[-2:] + ' slot ' + asset)
        else:
            need(item['slot'] == 'upper', 'standalone upper slot ' + asset)
        need(type(item['bodySourceSHA256']) is str and re.fullmatch(r'[0-9a-f]{64}', item['bodySourceSHA256']), 'body SHA ' + asset)
        body_path = stage_path(stage, 'i2/' + item['sex'] + '-d1.glb')
        need(body_path.is_file(), 'staged D1 body ' + asset)
        body_sha = bodies.setdefault(item['sex'], sha(body_path.read_bytes()))
        need(body_sha == item['bodySourceSHA256'], 'exact D1 body digest ' + asset)
        paths['models/' + asset + '-garment.glb'] = 'i2/' + asset + '-garment.glb'
        paths['coverage/' + asset + '-coverage.json'] = 'i2/' + asset + '-coverage.json'
    need(set(manifest['files']) == set(paths), 'explicit runtime-only source allowlist')
    for name, row in manifest['files'].items():
        safe_relative(name)
        hash_row(row, name)
    need(manifest['files']['licenses/CC0-1.0.md'] == {'bytes': CC0_BYTES, 'sha256': CC0_SHA256}, 'canonical CC0 license bytes')
    raw = release_bytes(lock['release'], archive)
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        members = z.infolist()
        names = [entry.filename for entry in members]
        expected = set(paths) | {'MANIFEST.json'}
        need(len(names) == len(expected) and set(names) == expected, 'exact ZIP inventory')
        for entry in members:
            safe_relative(entry.filename)
            need(not entry.is_dir() and stat.S_IFMT(entry.external_attr >> 16) in (0, stat.S_IFREG), 'nonregular ZIP member')
            need(not entry.flag_bits & 1 and entry.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED), 'unsupported ZIP member')
            size = lock['manifest']['bytes'] if entry.filename == 'MANIFEST.json' else manifest['files'][entry.filename]['bytes']
            need(entry.file_size == size, 'ZIP member length ' + entry.filename)
        need(z.read('MANIFEST.json') == manifest_raw, 'embedded manifest bytes')
        payload = {}
        for source, destination in paths.items():
            data = z.read(source)
            verify_bytes(data, manifest['files'][source], source)
            payload[destination] = data
        for name in ('licenses/CC0-1.0.md', 'licenses/NOTICE.md'):
            local = checked / name
            need(local.is_file() and not local.is_symlink() and local.resolve().is_relative_to(checked), 'checked public notice ' + name)
            need(payload[paths[name]] == local.read_bytes(), 'checked public notice bytes ' + name)
            need(payload[paths[name]].decode('utf-8').strip(), 'empty public notice ' + name)
        for asset in accepted:
            item = manifest['assets'][asset]
            garment = payload['i2/' + asset + '-garment.glb']
            need(len(garment) >= 20 and struct.unpack_from('<III', garment) == (0x46546C67, 2, len(garment)), 'GLB container ' + asset)
            mask = object_json(payload['i2/' + asset + '-coverage.json'], 'coverage ' + asset)
            exact_keys(mask, ('asset', 'sex', 'indices', 'bodySourceSHA256', 'axes', 'coveragePolicy'), 'coverage ' + asset)
            need(mask['asset'] == asset and mask['sex'] == item['sex'], 'coverage identity ' + asset)
            need(mask['bodySourceSHA256'] == item['bodySourceSHA256'], 'coverage D1 body digest ' + asset)
            need(type(mask['axes']) is list and len(mask['axes']) == 3 and all(type(value) in (int, float) and value == 0 for value in mask['axes']), 'coverage neutral axes ' + asset)
            expected_policy = ('template-inherited-' + item['slot'] + '-v1') if package in ('cas-wardrobe-template-v4', 'cas-wardrobe-template-v5') else coverage_policy
            need(mask['coveragePolicy'] == expected_policy, 'coverage policy ' + asset)
            need(type(mask['indices']) is list and bool(mask['indices']), 'coverage primitive arrays ' + asset)
            need(all(type(indices) is list and len(indices) % 3 == 0 and all(type(index) is int and index >= 0 for index in indices) for indices in mask['indices']), 'coverage triangle indices ' + asset)
    payload['licenses/' + package + '/MANIFEST.json'] = manifest_raw
    staged = {name: {'bytes': len(data), 'sha256': sha(data)} for name, data in payload.items()}
    receipt = {
        'schema': 1,
        'package': package,
        'stage': 'verified-public-wardrobe-batch',
        'lockSHA256': sha(lock_raw),
        'release': lock['release'],
        'manifest': lock['manifest'],
        'accepted': accepted,
        'assets': manifest['assets'],
        'files': staged,
        'qualification': 'Transport integrity only; native ART and runtime qualification are separate.',
    }
    receipt_raw = (json.dumps(receipt, sort_keys=True, indent=2, allow_nan=False) + '\n').encode('utf-8')
    payload[RECEIPT_PATH] = receipt_raw
    staged[RECEIPT_PATH] = {'bytes': len(receipt_raw), 'sha256': sha(receipt_raw)}
    # Verify all destinations before writing any package bytes into the stage.
    for name in payload:
        target = stage_path(stage, name)
        need(not target.exists(), 'destination collision ' + name)
    for name, data in payload.items():
        target = stage_path(stage, name)
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open('xb') as output:
            output.write(data)
        verify_bytes(target.read_bytes(), staged[name], 'staged ' + name)
    print('CAS_WARDROBE_BATCH_PACKAGE', json.dumps({'package': package, 'accepted': accepted, 'archiveSHA256': lock['release']['sha256'], 'files': len(staged)}, separators=(',', ':')), flush=True)
    return staged


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage')
    parser.add_argument('lock')
    parser.add_argument('--archive')
    parser.add_argument('--coverage-policy', default='source-delete-rays-3profile-v1', choices=('source-delete-rays-3profile-v1','template-inherited-upper-v1','template-inherited-slots-v1'))
    args = parser.parse_args()
    install(args.stage, args.lock, archive=args.archive, coverage_policy=args.coverage_policy)
