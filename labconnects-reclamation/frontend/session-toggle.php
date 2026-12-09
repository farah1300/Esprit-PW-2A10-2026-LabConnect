<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

require_once __DIR__ . '/../backend/controllers/ReclamationController.php';

$controller = new ReclamationController($pdo);

$stmt = $pdo->query("SELECT id, nom, prenom, role FROM users ORDER BY id ASC");
$users = $stmt->fetchAll(PDO::FETCH_ASSOC);
$validIds = array_map(static fn(array $u): int => (int) ($u['id'] ?? 0), $users);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $mode = (string) ($_POST['session_mode'] ?? 'guest');
    if ($mode === 'guest') {
        $_SESSION['session_mode'] = 'guest';
        unset($_SESSION['user_slot']);
    } elseif ($mode === 'user') {
        $selectedUserId = (int) ($_POST['user_id'] ?? 0);
        if (in_array($selectedUserId, $validIds, true)) {
            $_SESSION['session_mode'] = 'user';
            $_SESSION['user_slot'] = $selectedUserId;
        }
    }
    header('Location: ' . $_SERVER['PHP_SELF']);
    exit;
}

$activeMode = $_SESSION['session_mode'] ?? 'guest';
$activeUserId = (int) ($_SESSION['user_slot'] ?? 0);
if ($activeMode === 'user' && !in_array($activeUserId, $validIds, true)) {
    $activeMode = 'guest';
    $activeUserId = 0;
    $_SESSION['session_mode'] = 'guest';
    unset($_SESSION['user_slot']);
}
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <title>Session Toggle – LabConnect</title>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --p: #4A1E56;
      --p2: #6b3a7a;
      --bg: #f4f1f6;
      --card: #ffffff;
      --txt: #2b2b2b;
      --mut: #666666;
      --line: #dcd4e2;
      --soft: #f9f7fb;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      font-family: 'Poppins', system-ui, sans-serif;
      background: var(--bg);
      color: var(--txt);
    }
    .topbar {
      background: var(--p);
      color: #ffffff;
      padding: 16px 28px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .brand {
      font-size: 20px;
      font-weight: 700;
      letter-spacing: 0.3px;
    }
    .brand span {
      font-weight: 400;
      opacity: 0.85;
    }
    .hub-link {
      color: #ffffff;
      text-decoration: none;
      font-size: 13px;
      font-weight: 500;
    }
    .wrap {
      max-width: 780px;
      margin: 40px auto;
      padding: 0 20px;
    }
    .panel {
      background: var(--card);
      border-radius: 12px;
      padding: 32px;
      box-shadow: 0 10px 30px rgba(74, 30, 86, 0.08);
      border-top: 5px solid var(--p);
    }
    h1 {
      margin: 0 0 20px;
      font-size: 26px;
      color: var(--p);
    }
    .user-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-top: 16px;
    }
    .user-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 18px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--soft);
      flex-wrap: wrap;
    }
    .user-row.active {
      border-color: var(--p);
      background: #f2eaf7;
    }
    .user-meta {
      font-size: 14px;
      font-weight: 600;
    }
    .user-role {
      font-size: 12px;
      color: var(--mut);
      font-weight: 500;
      margin-left: 8px;
    }
    button {
      background: var(--p);
      color: #ffffff;
      border: none;
      border-radius: 8px;
      padding: 8px 15px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover {
      background: var(--p2);
    }
    .btn-guest {
      background: #ebe7ee;
      color: var(--txt);
    }
    .btn-guest:hover {
      background: #ded7e3;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">Lab<span>Connect</span></div>
    <a class="hub-link" href="reclamation-hub.php">Aller au Hub</a>
  </header>

  <main class="wrap">
    <section class="panel">
      <h1>Session Toggle</h1>

      <form method="post" action="session-toggle.php">
        <input type="hidden" name="session_mode" value="guest">
        <button type="submit" class="btn-guest">Passer en Invité</button>
      </form>

      <div class="user-list">
        <?php foreach ($users as $user): ?>
          <?php
            $uid = (int) ($user['id'] ?? 0);
            $isActive = ($activeMode === 'user' && $activeUserId === $uid);
            $fullName = htmlspecialchars(trim((string) ($user['prenom'] ?? '') . ' ' . (string) ($user['nom'] ?? '')), ENT_QUOTES, 'UTF-8');
            $role = htmlspecialchars((string) ($user['role'] ?? 'Utilisateur'), ENT_QUOTES, 'UTF-8');
          ?>
          <div class="user-row <?php echo $isActive ? 'active' : ''; ?>">
            <div>
              <span class="user-meta">#<?php echo $uid; ?> · <?php echo $fullName; ?></span>
              <span class="user-role"><?php echo $role; ?></span>
            </div>
            <form method="post" action="session-toggle.php">
              <input type="hidden" name="session_mode" value="user">
              <input type="hidden" name="user_id" value="<?php echo $uid; ?>">
              <button type="submit"><?php echo $isActive ? 'Actif' : 'Utiliser ce compte'; ?></button>
            </form>
          </div>
        <?php endforeach; ?>
      </div>
    </section>
  </main>
</body>
</html>