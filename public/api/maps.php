<?php
// Campaign Mapper - map storage API
// Stores each map as a JSON file in DATA_DIR (outside the web root).

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

const DATA_DIR = '/var/lib/hexmap-maps';
const MAX_MAP_BYTES = 100 * 1024 * 1024; // 100 MB

function json_response($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function sanitize_id(string $id): ?string {
    $id = preg_replace('/[^A-Za-z0-9_-]/', '', $id);
    return $id !== '' ? $id : null;
}

function map_path(string $id): ?string {
    $safe = sanitize_id($id);
    if ($safe === null) return null;
    return DATA_DIR . '/' . $safe . '.json';
}

function ensure_data_dir(): bool {
    if (!is_dir(DATA_DIR)) {
        return mkdir(DATA_DIR, 0750, true);
    }
    return is_writable(DATA_DIR);
}

$method = $_SERVER['REQUEST_METHOD'];

// GET ?id= -> single map; GET -> list of map references
if ($method === 'GET') {
    $id = $_GET['id'] ?? null;
    if ($id !== null) {
        $path = map_path($id);
        if ($path === null || !is_file($path)) {
            json_response(['error' => 'Map not found'], 404);
        }
        $raw = file_get_contents($path);
        if ($raw === false) {
            json_response(['error' => 'Failed to read map'], 500);
        }
        $map = json_decode($raw, true);
        if ($map === null) {
            json_response(['error' => 'Corrupt map file'], 500);
        }
        json_response($map);
    }

    if (!is_dir(DATA_DIR)) {
        json_response([]);
    }
    $refs = [];
    foreach (glob(DATA_DIR . '/*.json') ?: [] as $file) {
        $raw = @file_get_contents($file);
        if ($raw === false) continue;
        $map = json_decode($raw, true);
        if (!is_array($map) || !isset($map['id'], $map['name'], $map['hexes'])) continue;
        $refs[] = [
            'id' => $map['id'],
            'name' => $map['name'],
            'updatedAt' => $map['updatedAt'] ?? '',
            'mode' => $map['mode'] ?? 'grid',
            'hexCount' => is_array($map['hexes']) ? count($map['hexes']) : 0,
        ];
    }
    usort($refs, fn($a, $b) => strcmp($b['updatedAt'], $a['updatedAt']));
    json_response($refs);
}

// POST -> save map (body is the full map JSON)
if ($method === 'POST') {
    if (!ensure_data_dir()) {
        json_response(['error' => 'Storage directory not writable'], 500);
    }
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > MAX_MAP_BYTES) {
        json_response(['error' => 'Map too large or empty body'], 413);
    }
    $map = json_decode($raw, true);
    if (!is_array($map) || !isset($map['id'], $map['name'], $map['hexes'], $map['gridConfig'])) {
        json_response(['error' => 'Invalid map data'], 400);
    }
    $path = map_path($map['id']);
    if ($path === null) {
        json_response(['error' => 'Invalid map id'], 400);
    }
    $tmp = $path . '.tmp';
    if (file_put_contents($tmp, $raw) === false || !rename($tmp, $path)) {
        json_response(['error' => 'Failed to write map'], 500);
    }
    json_response(['ok' => true]);
}

// DELETE ?id= -> delete map
if ($method === 'DELETE') {
    $id = $_GET['id'] ?? null;
    $path = $id !== null ? map_path($id) : null;
    if ($path !== null && is_file($path)) {
        unlink($path);
    }
    json_response(['ok' => true]);
}

json_response(['error' => 'Method not allowed'], 405);
