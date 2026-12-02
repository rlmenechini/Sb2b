<?php
/**
 * Supabase Reverse Proxy for SB2B
 * Purpose: Bypass ISP domain blocking by proxying Supabase requests.
 */

// 1. CONFIGURATION
$SUPABASE_URL = 'https://ppnjfawmeayynawqodkv.supabase.co';

// 2. CORS HEADERS — Aberto temporariamente para cadastro posterior de domínio.
// Quando definir o domínio final, preencha $allowedOrigins abaixo para restringir o CORS:
// Ex: $allowedOrigins = ['https://seudominio.com.br', 'https://www.seudominio.com.br', 'http://localhost:5173'];
$allowedOrigins = [];
$origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
if (!empty($origin)) {
    if (empty($allowedOrigins) || in_array($origin, $allowedOrigins)) {
        header("Access-Control-Allow-Origin: $origin");
        header("Vary: Origin");
    } else {
        // Block unknown origins silently
        http_response_code(403);
        echo json_encode(['error' => 'Forbidden']);
        exit;
    }
}

header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, PATCH, OPTIONS");
header("Access-Control-Allow-Credentials: true");
header("Access-Control-Max-Age: 86400");

// Fixed allowed headers — do NOT reflect client-supplied headers (MED-02 fix)
header("Access-Control-Allow-Headers: Content-Type, Authorization, apikey, X-Client-Info, Prefer, accept-profile, x-supabase-api-version, x-tenant-id");

if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    exit;
}

// 3. CAPTURE REQUEST DETAILS
$method = $_SERVER['REQUEST_METHOD'];

// Suporte a _path query parameter (para Edge Functions, evita dependência de PATH_INFO)
// Chamada: /supabase-proxy.php?_path=/functions/v1/nome-da-funcao
if (isset($_GET['_path']) && !empty($_GET['_path'])) {
    $path = '/' . ltrim($_GET['_path'], '/');
} else {
    $path = isset($_SERVER['PATH_INFO']) ? $_SERVER['PATH_INFO'] : (isset($_SERVER['ORIG_PATH_INFO']) ? $_SERVER['ORIG_PATH_INFO'] : '');
    if (!$path) {
        $uri_parts = explode('?', $_SERVER['REQUEST_URI'], 2);
        $path = str_replace('/supabase-proxy.php', '', $uri_parts[0]);
    }
}

$queryString = '';
if ($_SERVER['QUERY_STRING']) {
    // Remove o nosso param _path do query string antes de repassar
    $params = [];
    parse_str($_SERVER['QUERY_STRING'], $params);
    unset($params['_path']);
    $queryString = count($params) > 0 ? '?' . http_build_query($params) : '';
}

$targetUrl = $SUPABASE_URL . $path . $queryString;
$inputBody = file_get_contents('php://input');

// 4. PREPARE FORWARDING HEADERS
$forwardHeaders = [];
$incomingHeaders = function_exists('getallheaders') ? getallheaders() : [];

if (empty($incomingHeaders)) {
    foreach ($_SERVER as $name => $value) {
        if (substr($name, 0, 5) == 'HTTP_') {
            $incomingHeaders[str_replace(' ', '-', ucwords(strtolower(str_replace('_', ' ', substr($name, 5)))))] = $value;
        }
    }
}

if (!isset($incomingHeaders['Authorization']) && !isset($incomingHeaders['authorization'])) {
    if (isset($_SERVER['HTTP_AUTHORIZATION'])) {
        $incomingHeaders['Authorization'] = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $incomingHeaders['Authorization'] = $_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    }
}

$headersToForward = ['Authorization', 'apikey', 'Content-Type', 'Prefer', 'Accept', 'X-Client-Info', 'accept-profile', 'x-supabase-api-version', 'x-tenant-id'];

foreach ($incomingHeaders as $name => $value) {
    $lowerName = strtolower($name);
    $shouldForward = false;
    foreach ($headersToForward as $whiteName) {
        if (strtolower($whiteName) === $lowerName) { $shouldForward = true; break; }
    }
    if (strpos($lowerName, 'x-supabase-') === 0 || $shouldForward) {
        $forwardHeaders[] = "$name: $value";
    }
}

// 5. SHIP IT VIA CURL
$ch = curl_init($targetUrl);
$ch_options = [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CUSTOMREQUEST => $method,
    CURLOPT_HTTPHEADER => $forwardHeaders,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_HEADER => true,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_TIMEOUT => 30
];
curl_setopt_array($ch, $ch_options);

if ($method !== 'GET' && $method !== 'OPTIONS' && !empty($inputBody)) {
    curl_setopt($ch, CURLOPT_POSTFIELDS, $inputBody);
}

$response = curl_exec($ch);
$headerSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);

if (curl_errno($ch)) {
    http_response_code(502);
    echo json_encode(['error' => 'Proxy Error']);
} else {
    $responseHeaders = substr($response, 0, $headerSize);
    $responseBody = substr($response, $headerSize);
    http_response_code($httpCode);
    
    $headersLines = explode("\r\n", $responseHeaders);
    foreach ($headersLines as $line) {
        $lowerLine = strtolower($line);
        if (stripos($lowerLine, 'content-type:') === 0 || 
            stripos($lowerLine, 'content-range:') === 0 ||
            stripos($lowerLine, 'cache-control:') === 0 ||
            stripos($lowerLine, 'x-supabase-') === 0) {
            header($line);
        }
    }
    echo $responseBody;
}
curl_close($ch);
