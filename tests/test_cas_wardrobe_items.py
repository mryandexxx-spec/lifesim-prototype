"""Small descriptor-boundary fixtures; no fitting, production asset or build.

Actual source hashes, old descriptor parity and final composed GLBs are qualified
separately by the existing staged wardrobe qualification.
"""
import copy
import hashlib
import importlib.util
import pathlib
import struct
import tempfile
import unittest
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parents[1]


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts' / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


items = load('wardrobe_items_under_test', 'cas-wardrobe-items.py')
legacy = load('wardrobe_legacy_oracle', 'cas-wardrobe-derive.py')
stager = load('wardrobe_stage_under_test', 'stage-cas-wardrobe.py')


def geometry():
    # Triangle zero is a disconnected authored detail; the main component owns
    # triangles one and two. A size-based split would lose that first detail.
    positions = (0., 1., 0., 1., 1., 0., 0., 2., 0., 1., 2., 0.,
                 0., .5, 1., 1., .5, 1., 0., .75, 1.)
    indices = (4, 5, 6, 0, 1, 2, 2, 1, 3)
    binary = struct.pack('<21f', *positions) + struct.pack('<9H', *indices)
    document = {
        'asset': {'version': '2.0'}, 'buffers': [{'byteLength': len(binary)}],
        'bufferViews': [{'buffer': 0, 'byteOffset': 0, 'byteLength': 84},
                        {'buffer': 0, 'byteOffset': 84, 'byteLength': 18}],
        'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': 7, 'type': 'VEC3'},
                      {'bufferView': 1, 'componentType': 5123, 'count': 9, 'type': 'SCALAR'}],
        'meshes': [{'primitives': [{'mode': 4, 'attributes': {'POSITION': 0}, 'indices': 1}]}],
    }
    return legacy.parse(legacy.pack(document, binary)), indices


def whole(slot='upper', triangles=3):
    return {'partition': {'kind': 'whole-slot-v1', 'slot': slot},
            'parts': {slot: {'label': 'Authored fixture', 'triangles': triangles}}}


def original_partition():
    return {'partition': {'kind': 'legacy-components-v1'},
            'parts': {'upper': {'label': 'Upper fixture', 'triangles': 2},
                      'lower': {'label': 'Lower fixture', 'triangles': 1}}}


BODY_TRIANGLES = [[(0, 1, 2), (2, 1, 3)], [(4, 5, 6)]]
BODY_SHA256 = hashlib.sha256(repr(BODY_TRIANGLES).encode()).hexdigest()


def coverage():
    return {'asset': 'male_fixture_upper', 'sex': 'male',
            'bodySourceSHA256': BODY_SHA256, 'axes': [0, 0, 0],
            'indices': [[0, 1, 2], [4, 5, 6]]}


class StandaloneDescriptorContract(unittest.TestCase):
    def test_whole_source_keeps_disconnected_detail_and_original_index_order(self):
        garment, indices = geometry()
        before = copy.deepcopy(garment)
        for slot in ('upper', 'lower'):
            with self.subTest(slot=slot), patch.object(legacy, 'groups', side_effect=AssertionError('whole source must not call the legacy component extractor')):
                parts, actual = items.source_parts(legacy, garment, whole(slot), 'male_fixture_' + slot)
                self.assertEqual(parts, {slot: [0, 1, 2]})
                self.assertEqual(actual, indices)
                self.assertEqual(garment, before)

    def test_legacy_components_keep_original_order_and_are_not_available_to_new_ids(self):
        garment, indices = geometry()
        parts, actual = items.source_parts(legacy, garment, original_partition(), 'male_casualsuit02')
        self.assertEqual(parts, {'upper': [1, 2], 'lower': [0]})
        self.assertEqual(actual, indices)
        with self.assertRaises(ValueError):
            items.source_parts(legacy, garment, original_partition(), 'male_fixture_upper')
        with self.assertRaises(ValueError):
            items.source_parts(legacy, garment, whole(), 'male_casualsuit02')

    def test_partial_partition_requires_explicit_one_slot_and_complete_count(self):
        garment, _ = geometry()
        bad = [
            {'parts': whole()['parts']},
            {'partition': {'kind': 'guess-by-height'}, 'parts': whole()['parts']},
            whole('outfit'), whole(triangles=0), whole(triangles=2), whole(triangles=True),
        ]
        extra_slot = whole()
        extra_slot['parts']['lower'] = {'label': 'Invented lower', 'triangles': 1}
        bad.append(extra_slot)
        wrong_slot = whole()
        wrong_slot['partition']['slot'] = 'lower'
        bad.append(wrong_slot)
        for entry in bad:
            with self.subTest(entry=entry), self.assertRaises(ValueError):
                items.source_parts(legacy, garment, entry, 'male_fixture_upper')
        extra_primitive = copy.deepcopy(garment)
        extra_primitive[0]['meshes'][0]['primitives'].append(copy.deepcopy(extra_primitive[0]['meshes'][0]['primitives'][0]))
        with self.assertRaises(ValueError):
            items.source_parts(legacy, extra_primitive, whole(), 'male_fixture_upper')
        incomplete = copy.deepcopy(garment)
        incomplete[0]['accessors'][1]['count'] = 8
        with self.assertRaises(ValueError):
            items.source_parts(legacy, incomplete, whole(), 'male_fixture_upper')
        strip = copy.deepcopy(garment)
        strip[0]['meshes'][0]['primitives'][0]['mode'] = 5
        with self.assertRaises(ValueError):
            items.source_parts(legacy, strip, whole(), 'male_fixture_upper')

    def test_mask_retains_exact_original_triangle_identities_and_never_mutates_input(self):
        mask = coverage()
        before = copy.deepcopy(mask)
        kept = items.source_mask_kept(mask, whole(), mask['asset'], 'male', BODY_SHA256, BODY_TRIANGLES)
        self.assertEqual(kept, [{(0, 1, 2)}, {(4, 5, 6)}])
        self.assertEqual(mask, before)
        # No source delete intent means all body triangles remain visible; an
        # absent mask or an empty primitive list is not that valid representation.
        mask['indices'] = [[0, 1, 2, 2, 1, 3], [4, 5, 6]]
        self.assertEqual(items.source_mask_kept(mask, whole(), mask['asset'], 'male', BODY_SHA256, BODY_TRIANGLES),
                         [set(part) for part in BODY_TRIANGLES])

    def test_whole_mask_fails_closed_on_missing_wrong_or_foreign_receipts(self):
        bad = [None, {}, {**coverage(), 'asset': 'male_other'}, {**coverage(), 'sex': 'female'},
               {**coverage(), 'bodySourceSHA256': 'wrong-body'}, {**coverage(), 'axes': [1, 0, 0]},
               {**coverage(), 'indices': []}, {**coverage(), 'indices': [[0, 1], [4, 5, 6]]},
               {**coverage(), 'indices': [[0, 1, 99], [4, 5, 6]]},
               {**coverage(), 'indices': [[2, 1, 0], [4, 5, 6]]},
               {**coverage(), 'indices': [[False, 1, 2], [4, 5, 6]]}]
        for key in ('bodySourceSHA256', 'axes', 'indices'):
            value = coverage()
            del value[key]
            bad.append(value)
        for mask in bad:
            with self.subTest(mask=mask), self.assertRaises(ValueError):
                items.source_mask_kept(mask, whole(), 'male_fixture_upper', 'male', BODY_SHA256, BODY_TRIANGLES)

    def test_template_preserves_exact_slot_specific_mask_and_rejects_widening(self):
        policy = 'template-inherited-upper-v1'
        entry = {**whole(), 'sex': 'male', 'bodyFamily': 'test-male',
                 'interface': 'waist-v1', 'coveragePolicy': policy,
                 'templateSource': 'male_casualsuit02'}
        parent = {'sex': 'male', 'bodyFamily': 'test-male', 'interface': 'waist-v1',
                  'items': {'upper': {'hiddenTriangleIds': [[1], []]}}}
        prior = {'male_casualsuit02': parent}
        mask = {**coverage(), 'coveragePolicy': policy}
        kept = items.source_mask_kept(mask, entry, mask['asset'], 'male', BODY_SHA256, BODY_TRIANGLES)
        before = copy.deepcopy((entry, mask, prior))
        self.assertEqual(items.inherited_upper_hidden(entry, mask, BODY_TRIANGLES, kept, prior), [[1], []])
        self.assertEqual((entry, mask, prior), before)
        exposed = {**mask, 'indices': [[0, 1, 2, 2, 1, 3], [4, 5, 6]]}
        exposed_kept = items.source_mask_kept(exposed, entry, exposed['asset'], 'male', BODY_SHA256, BODY_TRIANGLES)
        self.assertEqual(items.inherited_upper_hidden(entry, exposed, BODY_TRIANGLES, exposed_kept, prior), [[], []])
        for bad_entry, bad_mask, bad_prior in [
            ({**entry, 'templateSource': 'missing'}, mask, prior),
            ({**entry, 'bodyFamily': 'different'}, mask, prior),
            ({**entry, 'partition': {'kind':'whole-slot-v1','slot':'lower'}}, mask, prior),
            ({**entry, 'coveragePolicy': None}, mask, prior),
            (entry, {**mask, 'coveragePolicy': 'source-delete-rays-3profile-v1'}, prior),
            (entry, {**mask, 'indices': [[0,1,2,0,1,2],[4,5,6]]}, prior),
            (entry, mask, {'male_casualsuit02': {**parent, 'items': {'upper': {'hiddenTriangleIds': [[],[]]}}}}),
        ]:
            with self.subTest(entry=bad_entry,mask=bad_mask), self.assertRaises(ValueError):
                bad_kept = items.source_mask_kept(bad_mask, bad_entry, bad_mask['asset'], 'male', BODY_SHA256, BODY_TRIANGLES)
                items.inherited_upper_hidden(bad_entry, bad_mask, BODY_TRIANGLES, bad_kept, bad_prior)

    def test_lower_template_requires_exact_original_base_and_mask(self):
        policy = 'template-inherited-lower-v1'
        entry = {**whole('lower', 1), 'sex': 'male', 'bodyFamily': 'test-male',
                 'interface': 'waist-v1', 'coveragePolicy': policy,
                 'templateSource': 'male_casualsuit02', 'baseSource': 'male_casualsuit02'}
        parent = {'sex': 'male', 'bodyFamily': 'test-male', 'interface': 'waist-v1',
                  'partition': {'kind': 'legacy-components-v1'},
                  'items': {'lower': {'triangleIds': [0], 'hiddenTriangleIds': [[1], []]}}}
        prior = {'male_casualsuit02': parent}
        mask = {**coverage(), 'asset': 'male_fixture_lower', 'coveragePolicy': policy}
        kept = items.source_mask_kept(mask, entry, mask['asset'], 'male', BODY_SHA256, BODY_TRIANGLES)
        before = copy.deepcopy((entry, mask, prior))
        self.assertEqual(items.inherited_lower_hidden(entry, mask, BODY_TRIANGLES, kept, prior), [[1], []])
        self.assertEqual((entry, mask, prior), before)
        for bad_entry, bad_mask, bad_prior in (
            ({**entry, 'baseSource': 'male_unqualified'}, mask, prior),
            ({**entry, 'templateSource': 'missing', 'baseSource': 'missing'}, mask, prior),
            ({**entry, 'sex': 'female'}, mask, prior),
            ({**entry, 'bodyFamily': 'wrong'}, mask, prior),
            ({**entry, 'partition': {'kind': 'whole-slot-v1', 'slot': 'upper'}}, mask, prior),
            ({**entry, 'parts': whole('lower', 2)['parts']}, mask, prior),
            (entry, {**mask, 'coveragePolicy': 'template-inherited-upper-v1'}, prior),
            (entry, {**mask, 'indices': [[0, 1, 2, 2, 1, 3], [4, 5, 6]]}, prior),
            (entry, {**mask, 'indices': [[], [4, 5, 6]]}, prior),
            (entry, {**mask, 'indices': [[0, 1, 2, 0, 1, 2], [4, 5, 6]]}, prior),
            (entry, mask, {'male_casualsuit02': {**parent, 'partition': {'kind': 'whole-slot-v1', 'slot': 'lower'}}}),
        ):
            with self.subTest(entry=bad_entry, mask=bad_mask), self.assertRaises(ValueError):
                bad_kept = items.source_mask_kept(bad_mask, bad_entry, bad_mask['asset'], 'male', BODY_SHA256, BODY_TRIANGLES)
                items.inherited_lower_hidden(bad_entry, bad_mask, BODY_TRIANGLES, bad_kept, bad_prior)

    def test_frozen_legacy_mask_body_receipt_exception_stays_scoped(self):
        mask = coverage()
        mask['asset'] = 'male_casualsuit02'
        del mask['bodySourceSHA256']
        del mask['axes']
        expected = [{(0, 1, 2)}, {(4, 5, 6)}]
        self.assertEqual(items.source_mask_kept(mask, original_partition(), mask['asset'], 'male', BODY_SHA256, BODY_TRIANGLES), expected)
        mask['bodySourceSHA256'] = 'wrong-body'
        with self.assertRaises(ValueError):
            items.source_mask_kept(mask, original_partition(), mask['asset'], 'male', BODY_SHA256, BODY_TRIANGLES)


class EditorRecipeRelocationContract(unittest.TestCase):
    def test_current_canonical_recipe_is_relocated_once_without_semantic_changes(self):
        canonical = (ROOT / 'src/appearance-recipe.mjs').read_text()
        old = "'./cas-wardrobe-catalog.mjs'"
        new = "'../src/cas-wardrobe-catalog.mjs?v=wardrobe-template4'"
        self.assertEqual(canonical.count(old), 1)
        self.assertIn('r.base.outfitId!==wardrobeBaseSource(r.base.sex,l.model)', canonical)
        with tempfile.TemporaryDirectory() as tmp:
            stage = pathlib.Path(tmp)
            recipe = stage / 'editor-recipe.mjs'
            recipe.write_text(canonical)
            stager.relocate_editor_recipe(stage)
            actual = recipe.read_text()
            self.assertEqual(actual, canonical.replace(old, new))
            self.assertEqual(actual.replace(new, old), canonical)
            with self.assertRaisesRegex(ValueError, 'match canonical source'):
                stager.relocate_editor_recipe(stage)
            self.assertEqual(recipe.read_text(), actual)

    def test_stale_or_altered_editor_recipe_fails_before_writes(self):
        canonical = (ROOT / 'src/appearance-recipe.mjs').read_text()
        stale = canonical.replace('r.base.outfitId!==wardrobeBaseSource(r.base.sex,l.model)',
                                  'r.base.outfitId!==l.model')
        self.assertNotEqual(stale, canonical)
        with tempfile.TemporaryDirectory() as tmp:
            stage = pathlib.Path(tmp)
            recipe = stage / 'editor-recipe.mjs'
            for value in (stale, canonical + '\n// unexpected editor-only change\n'):
                with self.subTest(value=value[-64:]):
                    recipe.write_text(value)
                    with self.assertRaisesRegex(ValueError, 'match canonical source'):
                        stager.relocate_editor_recipe(stage)
                    self.assertEqual(recipe.read_text(), value)


if __name__ == '__main__':
    unittest.main(verbosity=2)
