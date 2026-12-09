<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

require_once __DIR__ . '/../backend/controllers/ReclamationController.php';

$controller = new ReclamationController($pdo);

function getActiveSessionUser(PDO $pdo): ?array
{
    if (($_SESSION['session_mode'] ?? 'guest') !== 'user') {
        return null;
    }

    $userId = (int) ($_SESSION['user_slot'] ?? 0);
    if ($userId <= 0) {
        return null;
    }

    $stmt = $pdo->prepare("SELECT id, nom, prenom, role FROM users WHERE id = :id LIMIT 1");
    $stmt->execute([':id' => $userId]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$user) {
        unset($_SESSION['user_slot']);
        $_SESSION['session_mode'] = 'guest';
        return null;
    }

    return $user;
}

function filterUserReclamations(array $rows, array $currentUser): array
{
    $userId = (int) ($currentUser['id'] ?? 0);
    $targetNom = mb_strtolower(trim((string) ($currentUser['nom'] ?? '')), 'UTF-8');
    $targetPrenom = mb_strtolower(trim((string) ($currentUser['prenom'] ?? '')), 'UTF-8');

    return array_values(array_filter(
        $rows,
        static function (array $row) use ($userId, $targetNom, $targetPrenom): bool {
            if ($userId > 0 && isset($row['user_id']) && (int) $row['user_id'] > 0) {
                return (int) $row['user_id'] === $userId;
            }
            $rowNom = mb_strtolower(trim((string) ($row['nom'] ?? '')), 'UTF-8');
            $rowPrenom = mb_strtolower(trim((string) ($row['prenom'] ?? '')), 'UTF-8');
            return $rowNom === $targetNom && $rowPrenom === $targetPrenom;
        }
    ));
}

$currentUser = getActiveSessionUser($pdo);
$allReclamations = $controller->getReclamations('all');
$myReclamations = $currentUser !== null ? filterUserReclamations($allReclamations, $currentUser) : [];
$selectedStatut = $_GET['statut'] ?? 'all';
$reclamations = $selectedStatut === 'all'
    ? $myReclamations
    : array_values(array_filter(
        $myReclamations,
        static fn(array $row): bool => (string) ($row['statut'] ?? '') === $selectedStatut
    ));

function statutClass(string $statut): string
{
    if ($statut === 'En attente') {
        return 'attente';
    }
    if ($statut === 'En cours') {
        return 'cours';
    }
    return 'resolue';
}
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <title>Liste des réclamations – LabConnect</title>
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
      --warn: #c87d00;
      --warn-bg: #fff4db;
      --info: #1f6feb;
      --info-bg: #e6f0ff;
      --ok: #2e8b57;
      --ok-bg: #e3f5eb;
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
    .wrap {
      max-width: 920px;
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
    .panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 24px;
      flex-wrap: wrap;
    }
    h1 {
      margin: 0;
      font-size: 26px;
      color: var(--p);
    }
    .filter-box {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .filter-box label {
      font-size: 14px;
      font-weight: 500;
      color: var(--mut);
    }
    #status-filter {
      padding: 10px 14px;
      border: 1px solid var(--line);
      border-radius: 8px;
      font-family: inherit;
      font-size: 14px;
      color: var(--txt);
      background: #ffffff;
      cursor: pointer;
    }
    #status-filter:focus {
      outline: 2px solid var(--p2);
      border-color: transparent;
    }
    .rec-list {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .rec-card {
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 20px 22px;
      background: #ffffff;
      transition: border-color 0.2s, box-shadow 0.2s;
    }
    .rec-card:hover {
      border-color: var(--p2);
      box-shadow: 0 6px 18px rgba(74, 30, 86, 0.06);
    }
    .rec-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 10px;
      flex-wrap: wrap;
    }
    .rec-author {
      font-size: 16px;
      font-weight: 600;
      color: var(--txt);
    }
    .rec-date {
      font-size: 13px;
      font-weight: 400;
      color: var(--mut);
      margin-left: 8px;
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 600;
    }
    .badge.attente {
      background: var(--warn-bg);
      color: var(--warn);
    }
    .badge.cours {
      background: var(--info-bg);
      color: var(--info);
    }
    .badge.resolue {
      background: var(--ok-bg);
      color: var(--ok);
    }
    .rec-text {
      margin: 0;
      font-size: 14px;
      line-height: 1.6;
      color: #3d3d3d;
    }
    .empty-msg {
      text-align: center;
      padding: 32px 16px;
      color: var(--mut);
      font-size: 14px;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">Lab<span>Connect</span></div>
    <div>Module Réclamations</div>
  </header>

  <main class="wrap">
    <section class="panel">
      <div class="panel-head">
        <h1>Liste des réclamations</h1>

        <form method="get" action="reclamations.php" class="filter-box">
          <label for="status-filter">Statut :</label>
          <select id="status-filter" name="statut" onchange="this.form.submit()">
            <option value="all" <?php echo $selectedStatut === 'all' ? 'selected' : ''; ?>>Tous les statuts</option>
            <option value="En attente" <?php echo $selectedStatut === 'En attente' ? 'selected' : ''; ?>>En attente</option>
            <option value="En cours" <?php echo $selectedStatut === 'En cours' ? 'selected' : ''; ?>>En cours</option>
            <option value="Résolue" <?php echo $selectedStatut === 'Résolue' ? 'selected' : ''; ?>>Résolue</option>
          </select>
        </form>
      </div>

      <?php if (count($reclamations) === 0): ?>
        <div class="empty-msg">Aucune réclamation pour ce statut.</div>
      <?php else: ?>
        <div class="rec-list">
          <?php foreach ($reclamations as $rec): ?>
            <?php
              $fullName = htmlspecialchars($rec['prenom'] . ' ' . $rec['nom'], ENT_QUOTES, 'UTF-8');
              $dateShort = htmlspecialchars(substr((string) $rec['date_creation'], 0, 10), ENT_QUOTES, 'UTF-8');
              $statut = (string) $rec['statut'];
              $cls = statutClass($statut);
            ?>
            <article class="rec-card">
              <div class="rec-top">
                <div>
                  <span class="rec-author"><?php echo $fullName; ?></span>
                  <span class="rec-date">• <?php echo $dateShort; ?></span>
                </div>
                <span class="badge <?php echo $cls; ?>"><?php echo htmlspecialchars($statut, ENT_QUOTES, 'UTF-8'); ?></span>
              </div>
              <p class="rec-text"><?php echo htmlspecialchars($rec['texte'], ENT_QUOTES, 'UTF-8'); ?></p>
            </article>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
    </section>
  </main>
</body>
</html>