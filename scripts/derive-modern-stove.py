#!/usr/bin/env python3
"""Deterministic B2.2 modern-stove draft authoring; Python standard library only.

Retain the exact source body/BIN/material/UV and add an authored uniform node
transform plus four grounded inset feet. This builds geometry, not an ART or
runtime qualification. Original asset provenance remains authoritative.

python scripts/derive-modern-stove.py --source SOURCE.glb --output-dir DIR
python scripts/derive-modern-stove.py --source SOURCE.glb --output-dir DIR --check
"""
import argparse
import copy
import hashlib
import json
import math
from pathlib import Path
import struct

SOURCE_SHA256 = 'c50e1b125b3a6c44bc1b4466ba8194324ce401e1ec7fc007960a65314973477c'
SOURCE_REPO_PATH = 'assets/furniture/meshy-room-v2/kitchen_stove.glb'
MANIFEST_FILE = 'stove-modern-proportions-manifest.json'
UNIFORM_SCALE = .944
BODY_CENTER_X = .100
BODY_CENTER_Z = 0.0
BODY_FLOOR_RAISE = .04469426750183109
FOOT_WIDTH = .050
FOOT_DEPTH = .050
FOOT_EMBED = .008
FOOT_CENTERS = [
    ('foot_front_left', -.11, -.28),
    ('foot_front_right', .31, -.28),
    ('foot_rear_left', -.11, .30),
    ('foot_rear_right', .31, .30),
]


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def json_bytes(doc):
    return (json.dumps(doc, ensure_ascii=True, sort_keys=True, indent=2,
                       allow_nan=False) + '\n').encode('utf-8')


def read_glb(data):
    assert data[:4] == b'glTF' and struct.unpack_from('<I', data, 4)[0] == 2
    assert struct.unpack_from('<I', data, 8)[0] == len(data)
    cursor, chunks = 12, []
    while cursor < len(data):
        length, kind = struct.unpack_from('<II', data, cursor)
        chunk = data[cursor + 8:cursor + 8 + length]
        assert len(chunk) == length and length % 4 == 0
        chunks.append((kind, chunk))
        cursor += 8 + length
    assert cursor == len(data) and [v[0] for v in chunks] == [0x4e4f534a, 0x004e4942]
    return json.loads(chunks[0][1]), chunks[1][1]


def write_glb(doc, binary):
    encoded = json.dumps(doc, ensure_ascii=True, sort_keys=True,
                         separators=(',', ':'), allow_nan=False).encode('utf-8')
    encoded += b' ' * (-len(encoded) % 4)
    binary += b'\0' * (-len(binary) % 4)
    length = 12 + 8 + len(encoded) + 8 + len(binary)
    return (struct.pack('<4sII', b'glTF', 2, length)
            + struct.pack('<II', len(encoded), 0x4e4f534a) + encoded
            + struct.pack('<II', len(binary), 0x004e4942) + binary)


def accessor(doc, binary, index):
    entry = doc['accessors'][index]
    view = doc['bufferViews'][entry['bufferView']]
    assert not entry.get('sparse') and not entry.get('normalized')
    count = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[entry['type']]
    code = {5123: 'H', 5125: 'I', 5126: 'f'}[entry['componentType']]
    fmt = '<' + code * count
    width = struct.calcsize(fmt)
    stride = view.get('byteStride', width)
    offset = view.get('byteOffset', 0) + entry.get('byteOffset', 0)
    return [struct.unpack_from(fmt, binary, offset + i * stride)
            for i in range(entry['count'])]


def bounds(points):
    return {'min': [min(p[k] for p in points) for k in range(3)],
            'max': [max(p[k] for p in points) for k in range(3)]}


def transform_point(point, node):
    scale = node.get('scale', [1, 1, 1])
    translation = node.get('translation', [0, 0, 0])
    rotation = node.get('rotation', [0, 0, 0, 1])
    assert rotation in ([0, 0, 0, 1], [0, 1, 0, 0])
    signs = [-1, 1, -1] if rotation == [0, 1, 0, 0] else [1, 1, 1]
    return tuple(signs[k] * point[k] * scale[k] + translation[k] for k in range(3))


def lowest_vertical_hit(triangles, x, z):
    hits = []
    for index, (a, b, c) in enumerate(triangles):
        ex, ez, fx, fz = b[0] - a[0], b[2] - a[2], c[0] - a[0], c[2] - a[2]
        determinant = ex * fz - ez * fx
        if abs(determinant) <= 1e-14:
            continue
        qx, qz = x - a[0], z - a[2]
        u, v = (qx * fz - qz * fx) / determinant, (ex * qz - ez * qx) / determinant
        if u >= -1e-8 and v >= -1e-8 and u + v <= 1 + 1e-8:
            y = a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1])
            hits.append((y, index))
    assert hits, 'A foot sample has no source underside hit'
    y, triangle = min(hits)
    assert math.isfinite(y) and y >= BODY_FLOOR_RAISE - 1e-9
    return {'x': x, 'z': z, 'lowestY': y, 'bodyTriangle': triangle}


def cube_geometry():
    faces = [
        ([1, 0, 0], [[.5, -.5, -.5], [.5, .5, -.5], [.5, .5, .5], [.5, -.5, .5]]),
        ([-1, 0, 0], [[-.5, -.5, .5], [-.5, .5, .5], [-.5, .5, -.5], [-.5, -.5, -.5]]),
        ([0, 1, 0], [[-.5, .5, -.5], [-.5, .5, .5], [.5, .5, .5], [.5, .5, -.5]]),
        ([0, -1, 0], [[-.5, -.5, .5], [-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5]]),
        ([0, 0, 1], [[.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5], [-.5, -.5, .5]]),
        ([0, 0, -1], [[-.5, -.5, -.5], [-.5, .5, -.5], [.5, .5, -.5], [.5, -.5, -.5]]),
    ]
    positions, normals, indices = [], [], []
    for normal, points in faces:
        start = len(positions)
        positions.extend(points)
        normals.extend([normal] * 4)
        indices.extend(start + i for i in [0, 1, 2, 0, 2, 3])
    for i in range(0, len(indices), 3):
        a, b, c = [positions[k] for k in indices[i:i + 3]]
        e, f = [b[k] - a[k] for k in range(3)], [c[k] - a[k] for k in range(3)]
        cross = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
        assert sum(cross[k] * normals[indices[i]][k] for k in range(3)) > 0
    return positions, normals, indices


def build(source_data):
    assert sha256(source_data) == SOURCE_SHA256, 'Unexpected source GLB'
    original, source_bin = read_glb(source_data)
    assert original['nodes'] == [{'name': 'geometry_0', 'mesh': 0}]
    assert original['scenes'] == [{'nodes': [0]}] and original.get('scene', 0) == 0
    assert len(original['meshes']) == len(original['materials']) == len(original['images']) == 1
    assert len(original['buffers']) == 1 and original['buffers'][0]['byteLength'] == len(source_bin)
    primitive = original['meshes'][0]['primitives'][0]
    positions = accessor(original, source_bin, primitive['attributes']['POSITION'])
    indices = [v[0] for v in accessor(original, source_bin, primitive['indices'])]
    assert len(positions) == 2717 and len(indices) == 8238
    source_bounds = bounds(positions)
    raw_center = [(source_bounds['min'][k] + source_bounds['max'][k]) / 2 for k in range(3)]
    body = copy.deepcopy(original['nodes'][0])
    body.update({'rotation': [0, 1, 0, 0], 'scale': [UNIFORM_SCALE] * 3,
                 'translation': [BODY_CENTER_X + UNIFORM_SCALE * raw_center[0],
                                 BODY_FLOOR_RAISE - UNIFORM_SCALE * source_bounds['min'][1],
                                 BODY_CENTER_Z + UNIFORM_SCALE * raw_center[2]]})
    body_points = [transform_point(p, body) for p in positions]
    body_triangles = [[body_points[k] for k in indices[i:i + 3]] for i in range(0, len(indices), 3)]
    foot_nodes, feet = [], []
    for name, x, z in FOOT_CENTERS:
        samples = [lowest_vertical_hit(body_triangles, x + dx, z + dz)
                   for dx in [-FOOT_WIDTH / 2, 0, FOOT_WIDTH / 2]
                   for dz in [-FOOT_DEPTH / 2, 0, FOOT_DEPTH / 2]]
        top = max(s['lowestY'] for s in samples) + FOOT_EMBED
        embeddings = [top - s['lowestY'] for s in samples]
        assert min(embeddings) >= .008 - 1e-12 and max(embeddings) < .010
        assert top < .080, 'Inset feet should remain small'
        node = {'name': name, 'mesh': 1,
                'translation': [x, top / 2, z], 'scale': [FOOT_WIDTH, top, FOOT_DEPTH]}
        foot_nodes.append(node)
        feet.append({'name': name, 'centerXZ': [x, z], 'width': FOOT_WIDTH, 'depth': FOOT_DEPTH,
                     'floorY': 0, 'topY': top, 'embedMin': min(embeddings), 'embedMax': max(embeddings),
                     'lowestVerticalSamples': samples,
                     'visibleBelowGlobalBodyMin': BODY_FLOOR_RAISE,
                     'note': 'The source underside is recessed above its lowest rim; full foot height includes this recess and its attached cap.'})
    cube_positions, cube_normals, cube_indices = cube_geometry()
    doc = copy.deepcopy(original)
    binary = bytearray(source_bin)

    def add_buffer(raw, target):
        binary.extend(b'\0' * (-len(binary) % 4))
        view = len(doc['bufferViews'])
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(raw), 'target': target})
        binary.extend(raw)
        return view

    def add_accessor(view, component_type, kind, count, minimum, maximum):
        index = len(doc['accessors'])
        doc['accessors'].append({'bufferView': view, 'byteOffset': 0, 'componentType': component_type,
                                 'type': kind, 'count': count, 'min': minimum, 'max': maximum})
        return index

    ci = add_accessor(add_buffer(struct.pack('<36H', *cube_indices), 34963), 5123, 'SCALAR', 36, [0], [23])
    cp = add_accessor(add_buffer(struct.pack('<72f', *(v for p in cube_positions for v in p)), 34962),
                      5126, 'VEC3', 24, [-.5] * 3, [.5] * 3)
    cn = add_accessor(add_buffer(struct.pack('<72f', *(v for n in cube_normals for v in n)), 34962),
                      5126, 'VEC3', 24, [-1] * 3, [1] * 3)
    doc['meshes'].append({'name': 'inset_foot_cube', 'primitives': [
        {'attributes': {'POSITION': cp, 'NORMAL': cn}, 'indices': ci, 'material': 1, 'mode': 4}]})
    doc['materials'].append({'name': 'matte_charcoal_feet', 'pbrMetallicRoughness': {
        'baseColorFactor': [.055, .060, .065, 1], 'metallicFactor': 0, 'roughnessFactor': .92},
        'doubleSided': False})
    doc['nodes'] = [body] + foot_nodes
    doc['scenes'] = [{'nodes': list(range(5))}]
    doc['buffers'][0]['byteLength'] = len(binary)
    doc['asset']['generator'] = 'LifeSim B2.2 proportion-preserving derivative; source body: ' + original['asset'].get('generator', 'unspecified')
    doc.setdefault('extras', {})['lifesimDerived'] = {
        'kind': 'modern-stove-proportions-r1', 'sourceSha256': SOURCE_SHA256,
        'sourcePath': SOURCE_REPO_PATH, 'originalBodyBinaryPreserved': True,
        'bodyUniformScale': UNIFORM_SCALE, 'bodyYawDegrees': 180,
        'sourceProvenance': 'Retain the existing source provenance and notices; four feet authored for this derivative.'}
    output = write_glb(doc, bytes(binary))
    verified, verified_bin = read_glb(output)
    assert verified_bin[:len(source_bin)] == source_bin
    assert verified['meshes'][0] == original['meshes'][0]
    assert verified['accessors'][:len(original['accessors'])] == original['accessors']
    assert verified['bufferViews'][:len(original['bufferViews'])] == original['bufferViews']
    for key in ['images', 'textures']:
        assert verified[key] == original[key]
    assert verified['materials'][0] == original['materials'][0]
    assert verified['nodes'][0]['scale'] == [UNIFORM_SCALE] * 3
    assert accessor(verified, verified_bin, primitive['attributes']['POSITION']) == positions
    assert [v[0] for v in accessor(verified, verified_bin, primitive['indices'])] == indices
    all_points = body_points + [transform_point(p, node) for node in foot_nodes for p in cube_positions]
    scene_bounds = bounds(all_points)
    assert scene_bounds['min'][1] == 0
    assert scene_bounds['min'][0] >= -.59 and scene_bounds['max'][0] <= .59
    assert scene_bounds['min'][2] >= -.44 and scene_bounds['max'][2] <= .44
    image_view = original['bufferViews'][original['images'][0]['bufferView']]
    image_start, image_size = image_view.get('byteOffset', 0), image_view['byteLength']
    image = source_bin[image_start:image_start + image_size]
    assert verified_bin[image_start:image_start + image_size] == image
    source_streams = {}
    for name, index in [('indices', primitive['indices']), *primitive['attributes'].items()]:
        entry = original['accessors'][index]
        view = original['bufferViews'][entry['bufferView']]
        start, length = view.get('byteOffset', 0), view['byteLength']
        raw = source_bin[start:start + length]
        assert verified_bin[start:start + length] == raw
        source_streams[name] = {'accessor': index, 'bufferView': entry['bufferView'], 'bytes': length,
                                'sha256': sha256(raw), 'unchanged': True}
    digest = sha256(output)
    asset_file = 'stove.modern.b2-proportions-' + digest[:8] + '.glb'
    manifest = {
        'schemaVersion': 1, 'assetFile': asset_file, 'sha256': digest, 'bytes': len(output),
        'bounds': scene_bounds, 'nodes': 5, 'meshes': 2, 'materials': 2, 'triangles': 2794,
        'uniqueMeshVertices': 2741, 'instancedVertices': 2813,
        'sourceSha256': SOURCE_SHA256, 'sourceFile': SOURCE_REPO_PATH, 'sourceBytes': len(source_data),
        'body': {'node': 0, 'nodeTransform': body, 'bounds': bounds(body_points), 'triangles': 2746,
                 'vertices': 2717, 'uniformScale': UNIFORM_SCALE, 'yawDegrees': 180,
                 'floorRaise': BODY_FLOOR_RAISE, 'fixtureCenterXZ': [BODY_CENTER_X, BODY_CENTER_Z]},
        'feet': feet, 'footMesh': {'mesh': 1, 'sharedInstances': 4, 'vertices': 24,
                                  'trianglesPerInstance': 12, 'trianglesTotal': 48,
                                  'outwardWindingAndNormalsVerified': True},
        'preservation': {'sourceBinaryBytes': len(source_bin), 'sourceBinarySha256': sha256(source_bin),
                         'sourceBinaryExactPrefix': True, 'sourceMesh0Unchanged': True,
                         'sourceAccessorsUnchanged': True, 'sourceBufferViewsUnchanged': True,
                         'sourceMaterial0Unchanged': True, 'sourceImageBytes': image_size,
                         'sourceImageSha256': sha256(image), 'sourceImageBytesUnchanged': True,
                         'sourceTextureDescriptorsUnchanged': True, 'sourceStreams': source_streams},
        'canonicalEnvelope': {'x': [-.59, .59], 'z': [-.44, .44], 'unchanged': True},
        'limits': ['Geometry authoring receipt, not ART/runtime qualification.',
                   'The original body retains one uniform scale; its source positions, normals, indices, UV and image bytes are unchanged.',
                   'Feet attachment is sampled at centre and all four corners plus edge midpoints against the exact lowest body triangle hit.',
                   'Some foot height occupies the recessed underside above the source lower rim; full foot height is not an all-angle visibility claim.',
                   'The finished derived GLB and all 2794 scene triangles require actual renderer and contact qualification.']}
    return output, json_bytes(manifest), manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', required=True, type=Path)
    parser.add_argument('--output-dir', required=True, type=Path)
    parser.add_argument('--check', action='store_true', help='Verify exact existing GLB and manifest bytes; write nothing.')
    args = parser.parse_args()
    output, manifest_bytes, manifest = build(args.source.read_bytes())
    asset_path = args.output_dir / manifest['assetFile']
    manifest_path = args.output_dir / MANIFEST_FILE
    if args.check:
        assert asset_path.read_bytes() == output, 'Derived GLB is not reproducible'
        assert manifest_path.read_bytes() == manifest_bytes, 'Derived manifest is not reproducible'
    else:
        args.output_dir.mkdir(parents=True, exist_ok=True)
        asset_path.write_bytes(output)
        manifest_path.write_bytes(manifest_bytes)
    print(json.dumps({'ok': True, 'mode': 'check' if args.check else 'write',
                      'assetFile': manifest['assetFile'], 'sha256': manifest['sha256'],
                      'bytes': manifest['bytes'], 'triangles': manifest['triangles'],
                      'manifestFile': MANIFEST_FILE, 'manifestSha256': sha256(manifest_bytes)}))


if __name__ == '__main__':
    main()
