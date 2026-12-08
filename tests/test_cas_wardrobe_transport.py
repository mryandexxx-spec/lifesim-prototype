"""Offline transport-boundary fixtures; these are not production asset pins.

The two header-only GLBs and body digest markers below are intentionally not
renderable garments or bodies. They exercise package integrity and rejection
before writes, never fitting, geometry, ART, or runtime acceptance. The only
real distributed asset read by these tests is the checked canonical CC0 text.
"""
import contextlib
import hashlib
import importlib.util
import io
import json
import pathlib
import stat
import struct
import tempfile
import unittest
from unittest.mock import patch
import zipfile


ROOT = pathlib.Path(__file__).resolve().parents[1]
CANONICAL_LICENSE = ROOT / 'assets/cas-wardrobe-template-v1/licenses/CC0-1.0.md'
PACKAGE = 'cas-wardrobe-transport-test'
ALIASES = ('male_transport_fixture', 'female_transport_fixture')


def load_stager():
    path = ROOT / 'scripts/stage-cas-wardrobe-batch-assets.py'
    spec = importlib.util.spec_from_file_location('wardrobe_transport_under_test', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


STAGER = load_stager()


def encoded(value):
    return (json.dumps(value, sort_keys=True, indent=2, allow_nan=False) + '\n').encode('utf-8')


def digest_row(data):
    return {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}


def stage_snapshot(root):
    """Include directories and full bytes, so partial staging cannot hide."""
    snapshot = {}
    for path in sorted(root.rglob('*')):
        name = path.relative_to(root).as_posix()
        if path.is_symlink():
            snapshot[name] = ('symlink', str(path.readlink()))
        elif path.is_dir():
            snapshot[name] = ('directory',)
        else:
            snapshot[name] = ('file', path.read_bytes())
    return snapshot


class TransportFixture:
    """Every generated hash belongs only to a temporary, test-only package."""

    def __init__(self, root, package=PACKAGE, aliases=ALIASES):
        self.root = root
        self.package = package
        self.aliases = aliases
        self.stage = root / 'stage'
        self.checked = root / 'checked'
        self.archive = root / 'transport-test-only.zip'
        self.lock_path = self.checked / 'lock.json'
        (self.stage / 'i2').mkdir(parents=True)
        (self.checked / 'licenses').mkdir(parents=True)
        self.body_bytes = {
            'male': b'TEST ONLY: male body digest marker, not a GLB.\n',
            'female': b'TEST ONLY: female body digest marker, not a GLB.\n',
        }
        self.assets = {}
        self.payload = {
            'licenses/CC0-1.0.md': CANONICAL_LICENSE.read_bytes(),
            'licenses/NOTICE.md': b'TEST ONLY: transport fixtures, not a production distribution.\n',
        }
        self.destination_for = {
            'licenses/CC0-1.0.md': 'licenses/' + self.package + '/CC0-1.0.md',
            'licenses/NOTICE.md': 'licenses/' + self.package + '/NOTICE.md',
        }
        for alias in self.aliases:
            sex = alias.split('_', 1)[0]
            body = self.body_bytes[sex]
            (self.stage / 'i2' / (sex + '-d1.glb')).write_bytes(body)
            body_sha = digest_row(body)['sha256']
            self.assets[alias] = {'sex': sex, 'slot': 'upper', 'bodySourceSHA256': body_sha}
            # A container-header witness only. There is deliberately no mesh.
            tail = b'MALETEST' if sex == 'male' else b'FEMTEST!'
            self.payload['models/' + alias + '-garment.glb'] = struct.pack('<III', 0x46546C67, 2, 20) + tail
            self.payload['coverage/' + alias + '-coverage.json'] = encoded({
                'asset': alias,
                'sex': sex,
                'indices': [[0, 1, 2], []],
                'bodySourceSHA256': body_sha,
                'axes': [0, 0, 0],
                'coveragePolicy': 'source-delete-rays-3profile-v1',
            })
            self.destination_for['models/' + alias + '-garment.glb'] = 'i2/' + alias + '-garment.glb'
            self.destination_for['coverage/' + alias + '-coverage.json'] = 'i2/' + alias + '-coverage.json'
        self.write_bundle()

    def write_lock(self):
        self.lock_path.write_bytes(encoded(self.lock))

    def write_bundle(self, extra_members=()):
        """Re-pin the outer archive after mutations to exercise inner checks."""
        self.manifest = {
            'schema': 1,
            'package': self.package,
            'license': 'CC0-1.0',
            'assets': self.assets,
            'files': {name: digest_row(data) for name, data in self.payload.items()},
        }
        self.manifest_raw = encoded(self.manifest)
        (self.checked / 'manifest.json').write_bytes(self.manifest_raw)
        for name in ('licenses/CC0-1.0.md', 'licenses/NOTICE.md'):
            (self.checked / name).write_bytes(self.payload[name])
        members = [('MANIFEST.json', self.manifest_raw), *sorted(self.payload.items()), *extra_members]
        with zipfile.ZipFile(self.archive, 'w', compression=zipfile.ZIP_STORED) as archive:
            for name, data in members:
                info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
                info.external_attr = (stat.S_IFREG | 0o644) << 16
                archive.writestr(info, data)
        self.lock = {
            'schema': 1,
            'package': self.package,
            'accepted': list(self.aliases),
            'manifest': digest_row(self.manifest_raw),
            'release': {
                # This URL is a protocol-shaped fixture. It is never fetched.
                'url': 'https://github.com/mryandexxx-spec/lifesim-prototype/releases/download/transport-fixture-do-not-publish/transport-fixture.zip',
                **digest_row(self.archive.read_bytes()),
            },
        }
        self.write_lock()

    def change_coverage(self, alias, **changes):
        name = 'coverage/' + alias + '-coverage.json'
        mask = json.loads(self.payload[name])
        mask.update(changes)
        self.payload[name] = encoded(mask)
        self.write_bundle()


class WardrobeTransportContract(unittest.TestCase):
    def fixture(self):
        temporary = tempfile.TemporaryDirectory(prefix='cas-wardrobe-transport-test-')
        self.addCleanup(temporary.cleanup)
        return TransportFixture(pathlib.Path(temporary.name))

    def install(self, fixture, **kwargs):
        with patch.object(STAGER.urllib.request, 'urlopen', side_effect=AssertionError('transport tests must not use the network')) as network:
            with contextlib.redirect_stdout(io.StringIO()):
                result = STAGER.install(fixture.stage, fixture.lock_path, archive=fixture.archive, **kwargs)
            network.assert_not_called()
        return result

    def rejected_without_writes(self, fixture, reason, **kwargs):
        before = stage_snapshot(fixture.stage)
        with self.assertRaisesRegex(ValueError, reason):
            self.install(fixture, **kwargs)
        self.assertEqual(stage_snapshot(fixture.stage), before, 'a rejected bundle must not create directories, alter body bytes, or write any package payload')

    def test_exact_inventory_installs_bytes_and_independent_receipts(self):
        fixture = self.fixture()
        result = self.install(fixture)
        expected = {fixture.destination_for[name]: data for name, data in fixture.payload.items()}
        expected['licenses/' + PACKAGE + '/MANIFEST.json'] = fixture.manifest_raw
        receipt_name = 'wardrobe-batch-assets.json'
        self.assertEqual(set(result), set(expected) | {receipt_name})
        for name, data in expected.items():
            with self.subTest(path=name):
                self.assertEqual((fixture.stage / name).read_bytes(), data)
                self.assertEqual(result[name], digest_row(data))
        receipt_raw = (fixture.stage / receipt_name).read_bytes()
        self.assertEqual(result[receipt_name], digest_row(receipt_raw))
        receipt = json.loads(receipt_raw)
        self.assertEqual(receipt['schema'], 1)
        self.assertEqual(receipt['package'], PACKAGE)
        self.assertEqual(receipt['accepted'], sorted(ALIASES))
        self.assertEqual(receipt['assets'], fixture.assets)
        self.assertEqual(receipt['lockSHA256'], digest_row(fixture.lock_path.read_bytes())['sha256'])
        self.assertEqual(receipt['release'], fixture.lock['release'])
        self.assertEqual(receipt['manifest'], digest_row(fixture.manifest_raw))
        self.assertEqual(receipt['files'], {name: digest_row(data) for name, data in expected.items()})
        self.assertIn('Transport integrity only', receipt['qualification'])
        body_files = {'i2/' + sex + '-d1.glb' for sex in fixture.body_bytes}
        actual_files = {p.relative_to(fixture.stage).as_posix() for p in fixture.stage.rglob('*') if p.is_file()}
        self.assertEqual(actual_files, set(expected) | {receipt_name} | body_files)
        for sex, body in fixture.body_bytes.items():
            self.assertEqual((fixture.stage / 'i2' / (sex + '-d1.glb')).read_bytes(), body)

    def test_wrong_outer_zip_digest_rejects_before_writes(self):
        fixture = self.fixture()
        fixture.lock['release']['sha256'] = '0' * 64
        fixture.write_lock()
        self.rejected_without_writes(fixture, 'archive digest')

    def test_extra_or_unsafe_member_rejects_even_with_recomputed_zip_digest(self):
        names = ('raw/unrequested-source.txt', '../escaped.txt', None, 'models\\escaped.txt')
        for name in names:
            with self.subTest(member=name or 'absolute path'):
                fixture = self.fixture()
                member = str(fixture.root / 'absolute-escape.txt') if name is None else name
                fixture.write_bundle(extra_members=[(member, b'TEST ONLY: forbidden extra member\n')])
                self.assertEqual(fixture.lock['release']['sha256'], digest_row(fixture.archive.read_bytes())['sha256'])
                self.rejected_without_writes(fixture, 'exact ZIP inventory')
                self.assertFalse((fixture.root / 'escaped.txt').exists())
                self.assertFalse((fixture.root / 'absolute-escape.txt').exists())

    def test_changed_checked_notice_rejects_before_writes(self):
        fixture = self.fixture()
        path = fixture.checked / 'licenses/NOTICE.md'
        path.write_bytes(path.read_bytes() + b'TEST ONLY: unreviewed notice edit\n')
        self.rejected_without_writes(fixture, 'checked public notice bytes')

    def test_wrong_staged_body_digest_rejects_before_writes(self):
        fixture = self.fixture()
        (fixture.stage / 'i2/male-d1.glb').write_bytes(b'TEST ONLY: a different body digest marker\n')
        self.rejected_without_writes(fixture, 'exact D1 body digest')

    def test_wrong_coverage_body_digest_rejects_after_coherent_repinning(self):
        fixture = self.fixture()
        fixture.change_coverage(ALIASES[0], bodySourceSHA256='0' * 64)
        self.rejected_without_writes(fixture, 'coverage D1 body digest')

    def test_wrong_coverage_identity_rejects_after_coherent_repinning(self):
        for changes in ({'asset': 'male_unrelated_fixture'}, {'sex': 'female'}):
            with self.subTest(changes=changes):
                fixture = self.fixture()
                fixture.change_coverage(ALIASES[0], **changes)
                self.rejected_without_writes(fixture, 'coverage identity')

    def test_template_policy_requires_explicit_intake_and_preserves_bytes(self):
        fixture = self.fixture()
        for alias in ALIASES:
            fixture.change_coverage(alias, coveragePolicy='template-inherited-upper-v1')
        self.rejected_without_writes(fixture, 'coverage policy')
        result = self.install(fixture, coverage_policy='template-inherited-upper-v1')
        for alias in ALIASES:
            name = 'coverage/' + alias + '-coverage.json'
            path = fixture.destination_for[name]
            self.assertEqual((fixture.stage / path).read_bytes(), fixture.payload[name])
            self.assertEqual(result[path], digest_row(fixture.payload[name]))

    def test_v2_only_allows_the_exact_eight_reviewed_ids(self):
        # Independent literal expected IDs, not sourced from the stager.
        expected = (
            'male_crewneck01', 'male_knit_grid01', 'male_knit_relaxed01',
            'male_knit_sage01', 'male_sweater01', 'male_tee_navy01',
            'male_tee_relaxed01', 'male_tee_stripe01',
        )
        for accepted, reason in (
            (list(expected[:-1]), 'accepted v2 batch size'),
            (list(expected) + ['male_unreviewed'], 'accepted v2 batch size'),
            (list(expected[:-1]) + ['male_unreviewed'], 'exact v2 runtime aliases'),
            (list(expected[:-1]) + [expected[0]], 'duplicate runtime alias'),
        ):
            with self.subTest(accepted=accepted):
                fixture = self.fixture()
                fixture.lock.update(package='cas-wardrobe-template-v2', accepted=accepted)
                fixture.write_lock()
                before = stage_snapshot(fixture.stage)
                with self.assertRaisesRegex(ValueError, reason):
                    self.install(fixture, coverage_policy='template-inherited-upper-v1')
                self.assertEqual(stage_snapshot(fixture.stage), before)
        fixture = self.fixture()
        fixture.lock.update(package='cas-wardrobe-template-v2', accepted=list(expected))
        fixture.write_lock()
        self.rejected_without_writes(fixture, 'v2 coverage policy')
        # An arbitrary package cannot gain the eight-item exception.
        fixture = self.fixture()
        fixture.lock['accepted'] = list(expected)
        fixture.write_lock()
        self.rejected_without_writes(fixture, 'accepted batch size')

    def test_v2_checked_manifest_retains_both_v1_assets_byte_pinned(self):
        v1 = ROOT / 'assets/cas-wardrobe-template-v1'
        v2 = ROOT / 'assets/cas-wardrobe-template-v2'
        manifest_raw = (v2 / 'manifest.json').read_bytes()
        manifest = json.loads(manifest_raw)
        lock = json.loads((v2 / 'lock.json').read_bytes())
        self.assertEqual(lock['manifest'], digest_row(manifest_raw))
        self.assertEqual(set(lock['accepted']), set(manifest['assets']))
        self.assertEqual(len(manifest['assets']), 8)
        self.assertEqual(len(manifest['files']), 18)
        previous = json.loads((v1 / 'manifest.json').read_bytes())
        for id, asset in previous['assets'].items():
            self.assertEqual(manifest['assets'][id], asset)
            for name in ('models/' + id + '-garment.glb', 'coverage/' + id + '-coverage.json'):
                self.assertEqual(manifest['files'][name], previous['files'][name])
        for name in ('licenses/CC0-1.0.md', 'licenses/NOTICE.md'):
            self.assertEqual(manifest['files'][name], digest_row((v2 / name).read_bytes()))
        self.assertEqual(manifest['files']['licenses/CC0-1.0.md'], previous['files']['licenses/CC0-1.0.md'])

    def test_v3_only_allows_the_exact_twelve_reviewed_ids(self):
        # Independent literal inventory; no broad acceptance of future IDs.
        expected = (
            'female_sport_graphite01', 'female_sport_teal01',
            'female_top_plum01', 'female_top_stripe01',
            'male_crewneck01', 'male_knit_grid01', 'male_knit_relaxed01',
            'male_knit_sage01', 'male_sweater01', 'male_tee_navy01',
            'male_tee_relaxed01', 'male_tee_stripe01',
        )
        for accepted, reason in (
            (list(expected[:-1]), 'accepted v3 batch size'),
            (list(expected) + ['female_unreviewed'], 'accepted v3 batch size'),
            (list(expected[:-1]) + ['female_unreviewed'], 'exact v3 runtime aliases'),
            (list(expected[:-1]) + [expected[0]], 'duplicate runtime alias'),
        ):
            with self.subTest(accepted=accepted):
                fixture = self.fixture()
                fixture.lock.update(package='cas-wardrobe-template-v3', accepted=accepted)
                fixture.write_lock()
                before = stage_snapshot(fixture.stage)
                with self.assertRaisesRegex(ValueError, reason):
                    self.install(fixture, coverage_policy='template-inherited-upper-v1')
                self.assertEqual(stage_snapshot(fixture.stage), before)
        fixture = self.fixture()
        fixture.lock.update(package='cas-wardrobe-template-v3', accepted=list(expected))
        fixture.write_lock()
        self.rejected_without_writes(fixture, 'v3 coverage policy')
        fixture = self.fixture()
        fixture.lock['accepted'] = list(expected)
        fixture.write_lock()
        self.rejected_without_writes(fixture, 'accepted batch size')
        fixture = self.fixture()
        fixture.lock.update(package='cas-wardrobe-template-v2', accepted=list(expected))
        fixture.write_lock()
        self.rejected_without_writes(fixture, 'accepted v2 batch size')

    def test_v3_checked_manifest_retains_all_eight_v2_assets_byte_pinned(self):
        v2 = ROOT / 'assets/cas-wardrobe-template-v2'
        v3 = ROOT / 'assets/cas-wardrobe-template-v3'
        manifest_raw = (v3 / 'manifest.json').read_bytes()
        manifest = json.loads(manifest_raw)
        lock = json.loads((v3 / 'lock.json').read_bytes())
        self.assertEqual(lock['manifest'], digest_row(manifest_raw))
        self.assertEqual(set(lock['accepted']), set(manifest['assets']))
        self.assertEqual(len(manifest['assets']), 12)
        self.assertEqual(len(manifest['files']), 26)
        previous = json.loads((v2 / 'manifest.json').read_bytes())
        for id, asset in previous['assets'].items():
            self.assertEqual(manifest['assets'][id], asset)
            for name in ('models/' + id + '-garment.glb', 'coverage/' + id + '-coverage.json'):
                self.assertEqual(manifest['files'][name], previous['files'][name])
        female_ids = {'female_sport_graphite01', 'female_sport_teal01',
                      'female_top_plum01', 'female_top_stripe01'}
        self.assertEqual(set(manifest['assets']) - set(previous['assets']), female_ids)
        for id in female_ids:
            self.assertEqual(manifest['assets'][id], {
                'sex': 'female', 'slot': 'upper',
                'bodySourceSHA256': 'de980437012b0eb38ad0bfda26018a15d46ddb0b46e302b652ef628c0c1ff7f6'})
        for name in ('licenses/CC0-1.0.md', 'licenses/NOTICE.md'):
            self.assertEqual(manifest['files'][name], digest_row((v3 / name).read_bytes()))
        self.assertEqual(manifest['files']['licenses/CC0-1.0.md'], previous['files']['licenses/CC0-1.0.md'])

    def v4_fixture(self):
        # Synthetic container headers only, independent literal inventory.
        expected = (
            'female_shorts_olive01', 'female_sport_graphite01',
            'female_sport_navy01', 'female_sport_teal01',
            'female_top_plum01', 'female_top_stripe01',
            'male_crewneck01', 'male_jeans_indigo01',
            'male_knit_grid01', 'male_knit_relaxed01', 'male_knit_sage01',
            'male_sweater01', 'male_tee_navy01', 'male_tee_relaxed01',
            'male_tee_stripe01', 'male_trousers_sand01',
        )
        lower = {'female_shorts_olive01', 'female_sport_navy01',
                 'male_jeans_indigo01', 'male_trousers_sand01'}
        temporary = tempfile.TemporaryDirectory(prefix='cas-wardrobe-v4-test-')
        self.addCleanup(temporary.cleanup)
        fixture = TransportFixture(pathlib.Path(temporary.name),
                                   package='cas-wardrobe-template-v4', aliases=expected)
        for id in expected:
            slot = 'lower' if id in lower else 'upper'
            fixture.assets[id]['slot'] = slot
            path = 'coverage/' + id + '-coverage.json'
            mask = json.loads(fixture.payload[path])
            mask['coveragePolicy'] = 'template-inherited-' + slot + '-v1'
            fixture.payload[path] = encoded(mask)
        fixture.write_bundle()
        return fixture

    def test_v4_exact_mixed_slot_inventory_preserves_every_byte(self):
        fixture = self.v4_fixture()
        self.rejected_without_writes(fixture, 'v4 coverage policy',
                                     coverage_policy='template-inherited-upper-v1')
        result = self.install(fixture, coverage_policy='template-inherited-slots-v1')
        for name, data in fixture.payload.items():
            dest = fixture.destination_for[name]
            self.assertEqual((fixture.stage / dest).read_bytes(), data)
            self.assertEqual(result[dest], digest_row(data))
        receipt = json.loads((fixture.stage / 'wardrobe-batch-assets.json').read_bytes())
        self.assertEqual(receipt['assets'], fixture.assets)

    def test_v4_rejects_unreviewed_ids_slot_and_policy_before_writes(self):
        policy = 'template-inherited-slots-v1'
        for change, reason in (
            ('missing', 'accepted v4 batch size'),
            ('extra', 'accepted v4 batch size'),
            ('unknown', 'exact v4 runtime aliases'),
            ('duplicate', 'duplicate runtime alias'),
            ('wrong-package', 'accepted v3 batch size'),
        ):
            with self.subTest(change=change):
                fixture = self.v4_fixture()
                ids = list(fixture.lock['accepted'])
                if change == 'missing':
                    ids.pop()
                elif change == 'extra':
                    ids.append('male_unreviewed')
                elif change == 'unknown':
                    ids[-1] = 'male_unreviewed'
                elif change == 'duplicate':
                    ids[-1] = ids[0]
                else:
                    fixture.lock['package'] = 'cas-wardrobe-template-v3'
                fixture.lock['accepted'] = ids
                fixture.write_lock()
                self.rejected_without_writes(fixture, reason, coverage_policy=policy)
        for id, slot in (('male_jeans_indigo01', 'upper'), ('male_crewneck01', 'lower')):
            fixture = self.v4_fixture()
            fixture.assets[id]['slot'] = slot
            fixture.write_bundle()
            self.rejected_without_writes(fixture, 'exact v4 slot ' + id, coverage_policy=policy)
        for id, wrong in (('male_jeans_indigo01', 'template-inherited-upper-v1'),
                          ('male_crewneck01', 'template-inherited-lower-v1')):
            fixture = self.v4_fixture()
            fixture.change_coverage(id, coveragePolicy=wrong)
            self.rejected_without_writes(fixture, 'coverage policy ' + id, coverage_policy=policy)
        self.rejected_without_writes(self.fixture(), 'mixed slot policy requires exact v4 package',
                                     coverage_policy=policy)

    def test_v4_checked_manifest_retains_all_twelve_v3_assets_byte_pinned(self):
        v3 = ROOT / 'assets/cas-wardrobe-template-v3'
        v4 = ROOT / 'assets/cas-wardrobe-template-v4'
        raw = (v4 / 'manifest.json').read_bytes()
        manifest = json.loads(raw)
        lock = json.loads((v4 / 'lock.json').read_bytes())
        self.assertEqual(lock['manifest'], digest_row(raw))
        self.assertEqual(set(lock['accepted']), set(manifest['assets']))
        self.assertEqual(len(manifest['assets']), 16)
        self.assertEqual(len(manifest['files']), 34)
        previous = json.loads((v3 / 'manifest.json').read_bytes())
        for id, asset in previous['assets'].items():
            self.assertEqual(manifest['assets'][id], asset)
            for name in ('models/' + id + '-garment.glb', 'coverage/' + id + '-coverage.json'):
                self.assertEqual(manifest['files'][name], previous['files'][name])
        lower_ids = {'female_shorts_olive01', 'female_sport_navy01',
                     'male_jeans_indigo01', 'male_trousers_sand01'}
        self.assertEqual(set(manifest['assets']) - set(previous['assets']), lower_ids)
        bodies = {'male': '64f179519c2a392695192fdc9af0dcc492969e1ec50a3f39709081547bf08c3e',
                  'female': 'de980437012b0eb38ad0bfda26018a15d46ddb0b46e302b652ef628c0c1ff7f6'}
        for id in lower_ids:
            sex = id.split('_', 1)[0]
            self.assertEqual(manifest['assets'][id],
                             {'sex': sex, 'slot': 'lower', 'bodySourceSHA256': bodies[sex]})
        for name in ('licenses/CC0-1.0.md', 'licenses/NOTICE.md'):
            self.assertEqual(manifest['files'][name], digest_row((v4 / name).read_bytes()))
        self.assertEqual(manifest['files']['licenses/CC0-1.0.md'], previous['files']['licenses/CC0-1.0.md'])

    def v5_fixture(self):
        # Synthetic container headers only, independent literal inventory.
        expected = (
            'female_shorts_olive01', 'female_sport_graphite01',
            'female_sport_navy01', 'female_sport_teal01',
            'female_top_plum01', 'female_top_stripe01',
            'male_crewneck01', 'male_jeans_indigo01',
            'male_knit_grid01', 'male_knit_relaxed01', 'male_knit_sage01',
            'male_sweater01', 'male_tee_navy01', 'male_tee_relaxed01',
            'male_tee_stripe01', 'male_trousers_sand01',
            'male_mid_sleeve_navy01', 'male_mid_sleeve_cream01', 'male_mid_sleeve_burgundy01',
        )
        lower = {'female_shorts_olive01', 'female_sport_navy01',
                 'male_jeans_indigo01', 'male_trousers_sand01'}
        temporary = tempfile.TemporaryDirectory(prefix='cas-wardrobe-v5-test-')
        self.addCleanup(temporary.cleanup)
        fixture = TransportFixture(pathlib.Path(temporary.name),
                                   package='cas-wardrobe-template-v5', aliases=expected)
        for id in expected:
            slot = 'lower' if id in lower else 'upper'
            fixture.assets[id]['slot'] = slot
            path = 'coverage/' + id + '-coverage.json'
            mask = json.loads(fixture.payload[path])
            mask['coveragePolicy'] = 'template-inherited-' + slot + '-v1'
            fixture.payload[path] = encoded(mask)
        fixture.write_bundle()
        return fixture

    def test_v5_exact_mixed_slot_inventory_preserves_every_byte(self):
        fixture = self.v5_fixture()
        self.rejected_without_writes(fixture, 'v5 coverage policy',
                                     coverage_policy='template-inherited-upper-v1')
        result = self.install(fixture, coverage_policy='template-inherited-slots-v1')
        for name, data in fixture.payload.items():
            dest = fixture.destination_for[name]
            self.assertEqual((fixture.stage / dest).read_bytes(), data)
            self.assertEqual(result[dest], digest_row(data))
        receipt = json.loads((fixture.stage / 'wardrobe-batch-assets.json').read_bytes())
        self.assertEqual(receipt['assets'], fixture.assets)

    def test_v5_rejects_unreviewed_ids_slot_and_policy_before_writes(self):
        policy = 'template-inherited-slots-v1'
        for change, reason in (
            ('missing', 'accepted v5 batch size'),
            ('extra', 'accepted v5 batch size'),
            ('unknown', 'exact v5 runtime aliases'),
            ('duplicate', 'duplicate runtime alias'),
            ('wrong-package', 'accepted v4 batch size'),
        ):
            with self.subTest(change=change):
                fixture = self.v5_fixture()
                ids = list(fixture.lock['accepted'])
                if change == 'missing':
                    ids.pop()
                elif change == 'extra':
                    ids.append('male_unreviewed')
                elif change == 'unknown':
                    ids[-1] = 'male_unreviewed'
                elif change == 'duplicate':
                    ids[-1] = ids[0]
                else:
                    fixture.lock['package'] = 'cas-wardrobe-template-v4'
                fixture.lock['accepted'] = ids
                fixture.write_lock()
                self.rejected_without_writes(fixture, reason, coverage_policy=policy)
        for id, slot in (('male_jeans_indigo01', 'upper'), ('male_mid_sleeve_navy01', 'lower')):
            fixture = self.v5_fixture()
            fixture.assets[id]['slot'] = slot
            fixture.write_bundle()
            self.rejected_without_writes(fixture, 'exact v5 slot ' + id, coverage_policy=policy)
        for id, wrong in (('male_jeans_indigo01', 'template-inherited-upper-v1'),
                          ('male_mid_sleeve_navy01', 'template-inherited-lower-v1')):
            fixture = self.v5_fixture()
            fixture.change_coverage(id, coveragePolicy=wrong)
            self.rejected_without_writes(fixture, 'coverage policy ' + id, coverage_policy=policy)
        self.rejected_without_writes(self.fixture(), 'mixed slot policy requires exact v4 package or exact v5 package',
                                     coverage_policy=policy)

    def test_v5_checked_manifest_retains_all_sixteen_v4_assets_byte_pinned(self):
        v4 = ROOT / 'assets/cas-wardrobe-template-v4'
        v5 = ROOT / 'assets/cas-wardrobe-template-v5'
        raw = (v5 / 'manifest.json').read_bytes()
        manifest = json.loads(raw)
        lock = json.loads((v5 / 'lock.json').read_bytes())
        self.assertEqual(lock['manifest'], digest_row(raw))
        self.assertEqual(set(lock['accepted']), set(manifest['assets']))
        self.assertEqual(len(manifest['assets']), 19)
        self.assertEqual(len(manifest['files']), 40)
        previous = json.loads((v4 / 'manifest.json').read_bytes())
        for id, asset in previous['assets'].items():
            self.assertEqual(manifest['assets'][id], asset)
            for name in ('models/' + id + '-garment.glb', 'coverage/' + id + '-coverage.json'):
                self.assertEqual(manifest['files'][name], previous['files'][name])
        new_ids = {'male_mid_sleeve_navy01', 'male_mid_sleeve_cream01', 'male_mid_sleeve_burgundy01'}
        self.assertEqual(set(manifest['assets']) - set(previous['assets']), new_ids)
        for id in new_ids:
            self.assertEqual(manifest['assets'][id], {'sex': 'male', 'slot': 'upper',
                'bodySourceSHA256': '64f179519c2a392695192fdc9af0dcc492969e1ec50a3f39709081547bf08c3e'})
        for name in ('licenses/CC0-1.0.md', 'licenses/NOTICE.md'):
            self.assertEqual(manifest['files'][name], digest_row((v5 / name).read_bytes()))
        self.assertEqual(manifest['files']['licenses/CC0-1.0.md'], previous['files']['licenses/CC0-1.0.md'])

    def test_unrecognized_coverage_policy_rejects_before_writes(self):
        fixture = self.fixture()
        fixture.change_coverage(ALIASES[0], coveragePolicy='unreviewed-policy')
        self.rejected_without_writes(fixture, 'coverage policy')

    def test_destination_collision_preflights_every_path_before_any_write(self):
        names = ('i2/' + ALIASES[0] + '-garment.glb', 'licenses/' + PACKAGE + '/NOTICE.md', 'wardrobe-batch-assets.json')
        for name in names:
            with self.subTest(collision=name):
                fixture = self.fixture()
                path = fixture.stage / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(b'TEST ONLY: existing destination must remain intact\n')
                # The receipt is the last planned write. Its collision must
                # still leave all earlier garment/license destinations absent.
                self.rejected_without_writes(fixture, 'destination collision')


if __name__ == '__main__':
    unittest.main(verbosity=2)
