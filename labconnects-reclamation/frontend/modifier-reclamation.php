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
$allRows = $controller->getReclamations('all');
$myRows = $currentUser !== null ? filterUserReclamations($allRows, $currentUser) : [];
$ownedIds = array_map(static fn(array $r): int => (int) ($r['id'] ?? 0), $myRows);
$feedback = null;
$editingId = 0;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $id = (int) ($_POST['id'] ?? 0);
    $texte = (string) ($_POST['texte'] ?? '');
    if ($currentUser === null || !in_array($id, $ownedIds, true)) {
        $feedback = ['ok' => false, 'message' => 'Réclamation non autorisée pour cet utilisateur.'];
        $editingId = $id;
    } else {
        $feedback = $controller->updateReclamationTexte($id, $texte);
        if (!$feedback['ok']) {
            $editingId = $id;
        } else {
            $allRows = $controller->getReclamations('all');
            $myRows = filterUserReclamations($allRows, $currentUser);
            $ownedIds = array_map(static fn(array $r): int => (int) ($r['id'] ?? 0), $myRows);
        }
    }
}

$reclamations = $myRows;
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <title>Modifier une réclamation – LabConnect</title>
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
    .card-right {
      display: flex;
      align-items: center;
      gap: 10px;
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
    .btn-edit {
      background: #f0e8f4;
      color: var(--p);
      border: 1px solid #d5c2df;
      padding: 6px 14px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-edit:hover {
      background: var(--p);
      color: #ffffff;
      border-color: var(--p);
    }
    .rec-text {
      margin: 0;
      font-size: 14px;
      line-height: 1.6;
      color: #3d3d3d;
    }
    .edit-box {
      display: none;
      margin-top: 14px;
    }
    .edit-box.active {
      display: block;
    }
    .edit-box textarea {
      width: 100%;
      min-height: 110px;
      padding: 12px;
      border: 1px solid var(--line);
      border-radius: 8px;
      font-family: inherit;
      font-size: 14px;
      line-height: 1.5;
      color: var(--txt);
      resize: vertical;
    }
    .edit-box textarea:focus {
      outline: 2px solid var(--p2);
      border-color: transparent;
    }
    .edit-actions {
      display: flex;
      gap: 10px;
      margin-top: 10px;
    }
    .btn-save {
      background: var(--p);
      color: #ffffff;
      border: none;
      padding: 8px 16px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-save:hover {
      background: var(--p2);
    }
    .btn-cancel {
      background: #ebe7ee;
      color: var(--txt);
      border: none;
      padding: 8px 16px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
    }
    .btn-cancel:hover {
      background: #ded7e3;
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
        <h1>Modifier une réclamation</h1>
      </div>

      <?php if ($feedback !== null): ?>
        <div class="feedback <?php echo $feedback['ok'] ? 'ok' : 'err'; ?>" role="status" aria-live="polite">
          <?php echo htmlspecialchars($feedback['message'], ENT_QUOTES, 'UTF-8'); ?>
        </div>
      <?php endif; ?>

      <div class="rec-list">
        <?php foreach ($reclamations as $rec): ?>
          <?php
            $id = (int) $rec['id'];
            $fullName = htmlspecialchars($rec['prenom'] . ' ' . $rec['nom'], ENT_QUOTES, 'UTF-8');
            $dateShort = htmlspecialchars(substr((string) $rec['date_creation'], 0, 10), ENT_QUOTES, 'UTF-8');
            $statut = (string) $rec['statut'];
            $cls = $statut === 'En attente' ? 'attente' : ($statut === 'En cours' ? 'cours' : 'resolue');
            $isOpen = ($editingId === $id);
            $texteValue = htmlspecialchars((string) $rec['texte'], ENT_QUOTES, 'UTF-8');
          ?>
          <article class="rec-card" data-original="<?php echo $texteValue; ?>">
            <div class="rec-top">
              <div>
                <span class="rec-author"><?php echo $fullName; ?></span>
                <span class="rec-date">• <?php echo $dateShort; ?></span>
              </div>
              <div class="card-right">
                <span class="badge <?php echo $cls; ?>"><?php echo htmlspecialchars($statut, ENT_QUOTES, 'UTF-8'); ?></span>
                <button type="button" class="btn-edit" style="<?php echo $isOpen ? 'display:none;' : ''; ?>" onclick="openEdit(this)">Modifier</button>
              </div>
            </div>
            <p class="rec-text" style="<?php echo $isOpen ? 'display:none;' : ''; ?>"><?php echo $texteValue; ?></p>

            <form method="post" action="modifier-reclamation.php" class="edit-box <?php echo $isOpen ? 'active' : ''; ?>">
              <input type="hidden" name="id" value="<?php echo $id; ?>">
              <textarea name="texte" aria-label="Texte de la réclamation"><?php echo $texteValue; ?></textarea>
              <div class="edit-actions">
                <button type="submit" class="btn-save">Enregistrer</button>
                <button type="button" class="btn-cancel" onclick="cancelEdit(this)">Annuler</button>
              </div>
            </form>
          </article>
        <?php endforeach; ?>
      </div>
    </section>
  </main>

  <script>
    function openEdit(btnEl) {
      var card = btnEl.closest('.rec-card');
      var textEl = card.querySelector('.rec-text');
      var editBox = card.querySelector('.edit-box');
      var textarea = editBox.querySelector('textarea');

      textarea.value = card.getAttribute('data-original');
      textEl.style.display = 'none';
      btnEl.style.display = 'none';
      editBox.classList.add('active');
      textarea.focus();
    }

    function cancelEdit(btnEl) {
      var card = btnEl.closest('.rec-card');
      var textEl = card.querySelector('.rec-text');
      var editBox = card.querySelector('.edit-box');
      var textarea = editBox.querySelector('textarea');
      var editBtn = card.querySelector('.btn-edit');

      textarea.value = card.getAttribute('data-original');
      editBox.classList.remove('active');
      textEl.style.display = 'block';
      editBtn.style.display = 'inline-block';
    }
  </script>
</body>
</html>