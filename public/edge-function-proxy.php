<?php
/**
 * Edge Function Proxy for SB2B
 * Forwards Edge Function calls to Supabase bypassing the main proxy
 * Function name is read from the JSON body (_fn field)
 */

// CORS — Aberto temporariamente para cadastro posterior de domínio.
// Quando definir o domínio final, preencha $allowedOrigins abaixo para restringir o CORS:
// Ex: $allowedOrigins = ['https://seudominio.com.br', 'https://www.seudominio.com.br', 'http://localhost:5173'];
$allowedOrigins = [];
$origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
if (!empty($origin)) {
    if (empty($allowedOrigins) || in_array($origin, $allowedOrigins)) {
        header("Access-Control-Allow-Origin: $origin");
        header("Vary: Origin");
        header("Access-Control-Allow-Credentials: true");
    } else {
        http_response_code(403);
        echo json_encode(['error' => 'Forbidden']);
        exit;
    }
}

header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization, apikey, X-Client-Info");
header("Content-Type: application/json");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit;
}

$SUPABASE_URL = 'https://ppnjfawmeayynawqodkv.supabase.co';

// Read request body
$rawBody = file_get_contents('php://input');
$data = json_decode($rawBody, true);

if (!$data || !isset($data['_fn'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing function name (_fn) in request body']);
    exit;
}

$functionName = $data['_fn'];
unset($data['_fn']); // Remove proxy-specific field before forwarding
$forwardBody = json_encode($data);

// Forward authorization headers
$authHeader = '';
if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'];
} elseif (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
    $authHeader = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
}
$apikeyHeader = !empty($_SERVER['HTTP_APIKEY']) ? $_SERVER['HTTP_APIKEY'] : '';

$targetUrl = "$SUPABASE_URL/functions/v1/$functionName";

$ch = curl_init($targetUrl);
curl_setopt_array($ch, [
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => $forwardBody,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT        => 30,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_HTTPHEADER     => [
        "Content-Type: application/json",
        "Authorization: $authHeader",
        "apikey: $apikeyHeader",
        "Accept: application/json",
    ],
]);

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_errno($ch);
curl_close($ch);

if ($curlError) {
    http_response_code(502);
    echo json_encode(['error' => 'Proxy connection error']);
    exit;
}

http_response_code($httpCode);
echo $response;
