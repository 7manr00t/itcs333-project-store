<?php
declare(strict_types=1);

$rest = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();

function m3_current_user(): int
{
    if (empty($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    return (int) $_SESSION['user_id'];
}

function m3_read_qty(array $body): int
{
    $raw = $body['qty'] ?? null;
    if (is_int($raw)) {
        $qty = $raw;
    } elseif (is_string($raw) && preg_match('/^\d+$/', $raw)) {
        $qty = (int) $raw;
    } elseif (is_float($raw) && floor($raw) === $raw) {
        $qty = (int) $raw;
    } else {
        $qty = 0;
    }
    if ($qty < 1) {
        send_error(422, 'VALIDATION', ['fields' => ['qty' => 'must be >= 1']]);
    }
    return $qty;
}

function m3_format_line(array $row): array
{
    $unit = round((float) $row['price'], 2);
    $qty = (int) $row['qty'];
    return [
        'id' => (int) $row['id'],
        'product_id' => (int) $row['product_id'],
        'qty' => $qty,
        'unit_price' => $unit,
        'subtotal' => round($unit * $qty, 2),
    ];
}

function m3_find_line(PDO $pdo, int $lineId, int $userId): ?array
{
    $stmt = $pdo->prepare(
        'SELECT c.id, c.product_id, c.qty, p.price
         FROM cart_items c
         JOIN products p ON p.id = c.product_id
         WHERE c.id = ? AND c.user_id = ?'
    );
    $stmt->execute([$lineId, $userId]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function m3_list(PDO $pdo, int $userId): void
{
    $stmt = $pdo->prepare(
        'SELECT c.id, c.product_id, c.qty, p.price
         FROM cart_items c
         JOIN products p ON p.id = c.product_id
         WHERE c.user_id = ?
         ORDER BY c.id'
    );
    $stmt->execute([$userId]);
    $lines = array_map('m3_format_line', $stmt->fetchAll());
    $total = round(array_sum(array_column($lines, 'subtotal')), 2);
    send_json(200, ['data' => $lines, 'total' => $total]);
}

function m3_add(PDO $pdo, int $userId): void
{
    $body = json_body();
    $productId = param_id(isset($body['product_id']) ? (string) $body['product_id'] : null);
    if ($productId === null) {
        send_error(422, 'VALIDATION', ['fields' => ['product_id' => 'required']]);
    }
    $qty = m3_read_qty($body);

    $stmt = $pdo->prepare('SELECT id, price FROM products WHERE id = ?');
    $stmt->execute([$productId]);
    $product = $stmt->fetch();
    if (!$product) {
        send_error(404, 'PRODUCT_NOT_FOUND');
    }

    $stmt = $pdo->prepare('SELECT id, qty FROM cart_items WHERE user_id = ? AND product_id = ?');
    $stmt->execute([$userId, $productId]);
    $existing = $stmt->fetch();

    if ($existing) {
        $lineId = (int) $existing['id'];
        $qty += (int) $existing['qty'];
        $pdo->prepare('UPDATE cart_items SET qty = ? WHERE id = ?')->execute([$qty, $lineId]);
    } else {
        $lineId = db_insert_and_get_id($pdo, 'cart_items', [
            'user_id' => $userId,
            'product_id' => $productId,
            'qty' => $qty,
        ]);
    }

    send_json(201, m3_format_line([
        'id' => $lineId,
        'product_id' => $productId,
        'qty' => $qty,
        'price' => $product['price'],
    ]));
}

function m3_update(PDO $pdo, int $userId, int $lineId): void
{
    $line = m3_find_line($pdo, $lineId, $userId);
    if ($line === null) {
        send_error(404, 'NOT_FOUND');
    }
    $qty = m3_read_qty(json_body());
    $pdo->prepare('UPDATE cart_items SET qty = ? WHERE id = ? AND user_id = ?')
        ->execute([$qty, $lineId, $userId]);
    $line['qty'] = $qty;
    send_json(200, m3_format_line($line));
}

function m3_remove(PDO $pdo, int $userId, int $lineId): void
{
    $stmt = $pdo->prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?');
    $stmt->execute([$lineId, $userId]);
    if ($stmt->rowCount() === 0) {
        send_error(404, 'NOT_FOUND');
    }
    send_json(200, ['deleted' => true]);
}

$path = rtrim($rest, '/');
$lineId = null;
if (preg_match('#^/(\d+)$#', $path, $match)) {
    $lineId = (int) $match[1];
} elseif ($path !== '') {
    send_error(404, 'NOT_FOUND');
}

$userId = m3_current_user();
$pdo = db();

if ($lineId === null) {
    if ($method === 'GET') {
        m3_list($pdo, $userId);
    }
    if ($method === 'POST') {
        m3_add($pdo, $userId);
    }
} else {
    if ($method === 'PATCH') {
        m3_update($pdo, $userId, $lineId);
    }
    if ($method === 'DELETE') {
        m3_remove($pdo, $userId, $lineId);
    }
}

send_error(405, 'METHOD_NOT_ALLOWED');
