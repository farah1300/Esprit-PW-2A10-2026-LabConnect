<?php
require_once __DIR__ . '/../backend/controllers/ReclamationController.php';

$controller = new ReclamationController($pdo);
$feedback = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    $id = (int) ($_POST['id'] ?? 0);

    if ($action === 'update_statut') {
        $statut = (string) ($_POST['statut'] ?? '');
        $feedback = $controller->updateReclamationStatut($id, $statut);
    } elseif ($action === 'delete') {
        $feedback = $controller->deleteReclamation($id);
    }
}

$selectedStatut = $_GET['statut'] ?? 'all';
$reclamations = $controller->getReclamations($selectedStatut);
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <title>Gestion des réclamations – LabConnect</title>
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
      --ok: #2e8b57;
      --ok-bg: #e3f5eb;
      --ko: #c0392b;
      --ko-bg: #fdeae8;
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
    .feedback {
      margin-bottom: 18px;
      padding: 11px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 500;
    }
    .feedback.ok {
      background: var(--ok-bg);
      color: var(--ok);
      border: 1px solid #b8e0c8;
    }
    .feedback.err {
      background: var(--ko-bg);
      color: var(--ko);
      border: 1px solid #f2b8b2;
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
    .rec-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .inline-form {
      display: inline-flex;
      align-items: center;
      margin: 0;
    }
    .status-select {
      padding: 6px 12px;
      border: 1px solid var(--line);
      border-radius: 8px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 500;
      color: var(--txt);
      background: #ffffff;
      cursor: pointer;
    }
    .status-select:focus {
      outline: 2px solid var(--p2);
      border-color: transparent;
    }
    .btn-delete {
      background: var(--ko-bg);
      color: var(--ko);
      border: 1px solid #f2b8b2;
      padding: 6px 14px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-delete:hover {
      background: var(--ko);
      color: #ffffff;
      border-color: var(--ko);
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
        <h1>Gestion des réclamations</h1>

        <form method="get" action="details-reclamation.php" class="filter-box">
          <label for="status-filter">Statut :</label>
          <select id="status-filter" name="statut" onchange="this.form.submit()">
            <option value="all" <?php echo $selectedStatut === 'all' ? 'selected' : ''; ?>>Tous les statuts</option>
            <option value="En attente" <?php echo $selectedStatut === 'En attente' ? 'selected' : ''; ?>>En attente</option>
            <option value="En cours" <?php echo $selectedStatut === 'En cours' ? 'selected' : ''; ?>>En cours</option>
            <option value="Résolue" <?php echo $selectedStatut === 'Résolue' ? 'selected' : ''; ?>>Résolue</option>
          </select>
        </form>
      </div>

      <?php if ($feedback !== null): ?>
        <div class="feedback <?php echo $feedback['ok'] ? 'ok' : 'err'; ?>" role="status" aria-live="polite">
          <?php echo htmlspecialchars($feedback['message'], ENT_QUOTES, 'UTF-8'); ?>
        </div>
      <?php endif; ?>

      <?php if (count($reclamations) === 0): ?>
        <div class="empty-msg">Aucune réclamation pour ce statut.</div>
      <?php else: ?>
        <div class="rec-list">
          <?php foreach ($reclamations as $rec): ?>
            <?php
              $id = (int) $rec['id'];
              $fullName = htmlspecialchars($rec['prenom'] . ' ' . $rec['nom'], ENT_QUOTES, 'UTF-8');
              $dateShort = htmlspecialchars(substr((string) $rec['date_creation'], 0, 10), ENT_QUOTES, 'UTF-8');
              $currentStatut = (string) $rec['statut'];
            ?>
            <article class="rec-card">
              <div class="rec-top">
                <div>
                  <span class="rec-author"><?php echo $fullName; ?></span>
                  <span class="rec-date">• <?php echo $dateShort; ?></span>
                </div>
                <div class="rec-actions">
                  <form method="post" action="details-reclamation.php<?php echo $selectedStatut !== 'all' ? '?statut=' . urlencode($selectedStatut) : ''; ?>" class="inline-form">
                    <input type="hidden" name="action" value="update_statut">
                    <input type="hidden" name="id" value="<?php echo $id; ?>">
                    <select class="status-select" name="statut" aria-label="Changer le statut" onchange="this.form.submit()">
                      <option value="En attente" <?php echo $currentStatut === 'En attente' ? 'selected' : ''; ?>>En attente</option>
                      <option value="En cours" <?php echo $currentStatut === 'En cours' ? 'selected' : ''; ?>>En cours</option>
                      <option value="Résolue" <?php echo $currentStatut === 'Résolue' ? 'selected' : ''; ?>>Résolue</option>
                    </select>
                  </form>

                  <form method="post" action="details-reclamation.php<?php echo $selectedStatut !== 'all' ? '?statut=' . urlencode($selectedStatut) : ''; ?>" class="inline-form">
                    <input type="hidden" name="action" value="delete">
                    <input type="hidden" name="id" value="<?php echo $id; ?>">
                    <button type="submit" class="btn-delete">Supprimer</button>
                  </form>
                </div>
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