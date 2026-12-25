<?php
// Alertes partagées d'un groupe de livreurs. Aucun nom, aucune position de livreur : seulement le type, le lieu et l'heure.
header('Content-Type: application/json'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
$DUREE = ['police' => 60, 'bouchon' => 45, 'accident' => 90, 'danger' => 120, 'travaux' => 1440, 'ferme' => 720, 'acces' => 240, 'parking' => 45, 'relais' => 180];
function sortie($x, $code = 200) { http_response_code($code); echo json_encode($x); exit; }
$c = $_GET['c'] ?? ''; if (!is_string($c) || !preg_match('/^[A-Za-z0-9]{6,20}$/', $c)) sortie(['erreur' => 'code'], 400);
$post = $_SERVER['REQUEST_METHOD'] === 'POST'; $o = null;
if ($post) { $o = json_decode(file_get_contents('php://input', false, null, 0, 2000), true); if (!is_array($o) || !is_string($o['id'] ?? null) || !preg_match('/^[\w-]{4,40}$/', $o['id'])) sortie(['erreur' => 'contenu'], 400); }
$dir = __DIR__ . '/alertes'; if (!is_dir($dir)) { @mkdir($dir, 0700); } if (!is_file("$dir/.htaccess")) @file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n");
$f = @fopen($dir . '/' . hash('sha256', 'drop' . $c) . '.json', 'c+'); if (!$f) sortie(['erreur' => 'dossier'], 500);
flock($f, LOCK_EX); $L = json_decode(stream_get_contents($f), true) ?: []; $t = (int) round(microtime(true) * 1000);
$L = array_values(array_filter($L, fn($s) => isset($DUREE[$s['k']]) && $t - $s['t'] < $DUREE[$s['k']] * 60000));
function metres($a, $b) { $x = deg2rad($b['lon'] - $a['lon']) * cos(deg2rad($a['lat'])); $y = deg2rad($b['lat'] - $a['lat']); return 6371000 * sqrt($x * $x + $y * $y); }
if ($post) {
  if (!empty($o['ok']) || !empty($o['fin'])) { foreach ($L as $i => $s) if ($s['id'] === $o['id']) { if (!empty($o['ok'])) { $L[$i]['t'] = $t; $L[$i]['n'] = min(99, $s['n'] + 1); $L[$i]['non'] = 0; } else { $L[$i]['non'] = ($s['non'] ?? 0) + 1; if ($L[$i]['non'] >= min(2, $s['n'])) unset($L[$i]); } } $L = array_values($L); }
  elseif (isset($DUREE[$o['k'] ?? '']) && is_numeric($o['lat'] ?? null) && is_numeric($o['lon'] ?? null) && abs($o['lat']) <= 90 && abs($o['lon']) <= 180) {
    $n = ['id' => $o['id'], 'k' => $o['k'], 'lat' => round((float) $o['lat'], 5), 'lon' => round((float) $o['lon'], 5), 't' => $t, 'n' => 1]; $deja = false;
    foreach ($L as $i => $s) if ($s['k'] === $n['k'] && metres($s, $n) < 150) { $L[$i]['t'] = $t; if ($s['id'] !== $n['id']) $L[$i]['n'] = min(99, $s['n'] + 1); $L[$i]['non'] = 0; $deja = true; break; } // même chose au même endroit : une seule alerte, confirmée
    if (!$deja) $L[] = $n; $L = array_slice($L, -300);
  } else { flock($f, LOCK_UN); sortie(['erreur' => 'contenu'], 400); }
}
ftruncate($f, 0); rewind($f); fwrite($f, json_encode($L)); fflush($f); flock($f, LOCK_UN); fclose($f);
sortie(array_map(fn($s) => ['id' => $s['id'], 'k' => $s['k'], 'lat' => $s['lat'], 'lon' => $s['lon'], 't' => $s['t'], 'n' => $s['n']], $L));
