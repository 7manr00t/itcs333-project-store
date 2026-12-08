<?php
declare(strict_types=1);

/**
 * ITCS333 Project starter — m2_catalog handler (module under construction).
 * Implement the endpoints in contracts/ for your module.
 * The routing context is in $GLOBALS['__route'] ('area', 'rest', 'uri').
 * Use db() from src/db.php and the helpers in src/http.php.
 */

$rest = $GLOBALS['__route']['rest'] ?? '';


function catalog_product($row)
{
    return [
        'id' => (int) $row['id'],
        'category_id' => (int) $row['category_id'],
        'name' => $row['name'],
        'price' => (float) $row['price'],
        'stock' => (int) $row['stock']
    ];
}

if (http_method() !== 'GET') {
    send_error(404, 'NOT_FOUND');
}

$pdo = db();

if ($rest === '/categories') {

    $stmt = $pdo->prepare(
        'SELECT id, name FROM categories ORDER BY id'
    );

    $stmt->execute();

    $categories = [];

    while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
        $categories[] = [
            'id' => (int) $row['id'],
            'name' => $row['name']
        ];
    }

    send_json(200, ['data' => $categories]);
}

if ($rest === '/products') {

    $sql = 'SELECT id, category_id, name, price, stock
            FROM products WHERE 1 = 1';

    $params = [];

    if (isset($_GET['category_id']) &&
        $_GET['category_id'] !== '') {

        $sql .= ' AND category_id = ?';
        $params[] = (int) $_GET['category_id'];
    }

    if (isset($_GET['q']) && $_GET['q'] !== '') {

        $sql .= ' AND LOWER(name) LIKE LOWER(?)';
        $params[] = '%' . $_GET['q'] . '%';
    }

    $sql .= ' ORDER BY id';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    $products = [];

    while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
        $products[] = catalog_product($row);
    }

    send_json(200, ['data' => $products]);
}

if (preg_match('#^/products/([0-9]+)$#', $rest, $matches)) {

    $id = (int) $matches[1];

    $stmt = $pdo->prepare(
        'SELECT id, category_id, name, price, stock
         FROM products WHERE id = ?'
    );

    $stmt->execute([$id]);

    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$row) {
        send_error(404, 'NOT_FOUND');
    }

    send_json(200, catalog_product($row));
}

send_error(404, 'NOT_FOUND');

send_error(501, 'NOT_IMPLEMENTED', ['module' => 'm2_catalog', 'rest' => $rest]);
