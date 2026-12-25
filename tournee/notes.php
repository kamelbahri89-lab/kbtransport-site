<?php
// Commentaires partagés d'un groupe de livreurs. L'adresse n'arrive jamais ici en clair : seulement une empreinte.
header('Content-Type: application/json'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
function sortie($x, $code = 200) { http_response_code($code); echo json_encode($x, JSON_UNESCAPED_UNICODE); exit; }
$c = $_GET['c'] ?? ''; if (!is_string($c) || !preg_match('/^[A-Za-z0-9]{6,20}$/', $c) || $_SERVER['REQUEST_METHOD'] !== 'POST') sortie(['erreur' => 'code'], 400);
$o = json_decode(file_get_contents('php://input', false, null, 0, 40000), true); $op = is_array($o) ? ($o['op'] ?? '') : ''; $cle = fn($k) => is_string($k) && preg_match('/^[a-f0-9]{32}$/', $k);
if (!in_array($op, ['lit', 'met', 'fin'], true)) sortie(['erreur' => 'contenu'], 400);
$dir = __DIR__ . '/alertes'; if (!is_dir($dir)) { @mkdir($dir, 0700); } if (!is_file("$dir/.htaccess")) @file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n");
$f = @fopen($dir . '/n-' . hash('sha256', 'drop' . $c) . '.json', 'c+'); if (!$f) sortie(['erreur' => 'dossier'], 500);
flock($f, LOCK_EX); $N = json_decode(stream_get_contents($f), true) ?: []; $t = time();
foreach ($N as $k => $L) { $N[$k] = array_values(array_filter($L, fn($s) => $t - $s['t'] < 180 * 86400)); if (!$N[$k]) unset($N[$k]); } // effacé après 6 mois sans confirmation
$r = ['ok' => true];
if ($op === 'lit') { $r = new stdClass; foreach (array_slice((array) ($o['k'] ?? []), 0, 400) as $k) if ($cle($k) && isset($N[$k])) $r->$k = array_map(fn($s) => ['id' => $s['id'], 'x' => $s['x'], 'n' => $s['n']], $N[$k]); }
elseif (!$cle($o['k'] ?? null) || !is_string($o['id'] ?? null) || !preg_match('/^\w{4,40}$/', $o['id'])) $r = null;
elseif ($op === 'met') {
  $x = trim(preg_replace('/\s+/u', ' ', (string) ($o['x'] ?? ''))); $x = mb_substr($x, 0, 120);
  if ($x === '' || preg_match('/\d{3,}|\d+[a-z]\d+|\bcode|digicode|badge|mot de passe|@|(\d[ .-]?){8,}/iu', $x)) $r = null; // ni code d'accès, ni téléphone
  else { $L = $N[$o['k']] ?? []; $deja = false; foreach ($L as $i => $s) if (mb_strtolower($s['x']) === mb_strtolower($x)) { $L[$i]['n'] = min(99, $s['n'] + 1); $L[$i]['t'] = $t; $deja = true; } if (!$deja) $L[] = ['id' => $o['id'], 'x' => $x, 't' => $t, 'n' => 1]; $N[$o['k']] = array_slice($L, -3); if (count($N) > 20000) array_shift($N); }
} else { foreach ($N[$o['k']] ?? [] as $i => $s) if ($s['id'] === $o['id']) { if (--$N[$o['k']][$i]['n'] < 1) unset($N[$o['k']][$i]); } $N[$o['k']] = array_values($N[$o['k']] ?? []); if (!$N[$o['k']]) unset($N[$o['k']]); }
if ($r !== null) { ftruncate($f, 0); rewind($f); fwrite($f, json_encode($N, JSON_UNESCAPED_UNICODE)); fflush($f); } flock($f, LOCK_UN); fclose($f);
$r === null ? sortie(['erreur' => 'contenu'], 400) : sortie($r);
