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

$currentUser = getActiveSessionUser($pdo);
$isGuest = $currentUser === null;
$roleLower = $isGuest ? 'guest' : mb_strtolower(trim((string) ($currentUser['role'] ?? '')), 'UTF-8');
$isAdmin = !$isGuest && in_array($roleLower, ['admin', 'administrateur', 'responsable'], true);

if ($isGuest) {
    $viewMode = 'guest';
    $cards = [
        [
            'title' => 'Envoyer une réclamation',
            'desc' => 'Soumettre une nouvelle réclamation sans compte.',
            'href' => 'envoyer-reclamation.php',
            'cta' => 'Ouvrir le formulaire',
        ],
    ];
} elseif ($isAdmin) {
    $viewMode = 'admin';
    $cards = [
        [
            'title' => 'Gestion',
            'desc' => 'Consulter les réclamations, mettre à jour les statuts et gérer la liste.',
            'href' => 'details-reclamation.php',
            'cta' => 'Gérer les réclamations',
        ],
        [
            'title' => 'Répondre',
            'desc' => 'Traiter les réclamations et envoyer des réponses aux demandes.',
            'href' => 'repondre-reclamation.php',
            'cta' => 'Répondre aux réclamations',
        ],
        [
            'title' => 'Statistique',
            'desc' => 'Visualiser les indicateurs, répartitions par statut et résumés.',
            'href' => 'stats-reclamations.php',
            'cta' => 'Voir les statistiques',
        ],
    ];
} else {
    $viewMode = 'user';
    $cards = [
        [
            'title' => 'Envoyer une réclamation',
            'desc' => 'Créer et envoyer une nouvelle réclamation.',
            'href' => 'envoyer-reclamation.php',
            'cta' => 'Nouvelle réclamation',
        ],
        [
            'title' => 'Liste des réclamations',
            'desc' => 'Consulter vos réclamations et suivre leur avancement.',
            'href' => 'reclamations.php',
            'cta' => 'Voir la liste',
        ],
        [
            'title' => 'Modifier une réclamation',
            'desc' => 'Mettre à jour le texte d’une de vos réclamations.',
            'href' => 'modifier-reclamation.php',
            'cta' => 'Modifier',
        ],
        [
            'title' => 'Donner un avis',
            'desc' => 'Publier un commentaire sur vos réclamations résolues.',
            'href' => 'avis-reclamation.php',
            'cta' => 'Donner un avis',
        ],
    ];
}

$identityLabel = $isGuest
    ? 'Invité'
    : htmlspecialchars(trim((string) ($currentUser['prenom'] ?? '') . ' ' . (string) ($currentUser['nom'] ?? '')) . ' · ' . (string) ($currentUser['role'] ?? 'Utilisateur'), ENT_QUOTES, 'UTF-8');
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <title>Réclamation Hub – LabConnect</title>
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
    .session-pill {
      background: rgba(255, 255, 255, 0.14);
      border: 1px solid rgba(255, 255, 255, 0.25);
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 500;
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
    h1 {
      margin: 0 0 8px;
      font-size: 26px;
      color: var(--p);
    }
    .subtitle {
      margin: 0 0 26px;
      font-size: 14px;
      color: var(--mut);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 18px;
    }
    .action-card {
      background: var(--soft);
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 16px;
    }
    .action-title {
      margin: 0 0 8px;
      font-size: 17px;
      font-weight: 600;
      color: var(--p);
    }
    .action-desc {
      margin: 0;
      font-size: 13px;
      line-height: 1.5;
      color: var(--mut);
    }
    .action-link {
      display: inline-block;
      align-self: flex-start;
      text-decoration: none;
      background: var(--p);
      color: #ffffff;
      padding: 9px 16px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
    }
    .action-link:hover {
      background: var(--p2);
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">Lab<span>Connect</span></div>
    <div class="session-pill"><?php echo $identityLabel; ?></div>
  </header>

  <main class="wrap">
    <section class="panel">
      <?php if ($viewMode === 'guest'): ?>
        <h1>Réclamation Hub – Mode Invité</h1>
        <p class="subtitle">Sans compte actif, vous pouvez soumettre une réclamation. L’historique, la modification et l’avis nécessitent un compte utilisateur.</p>
      <?php elseif ($viewMode === 'admin'): ?>
        <h1>Réclamation Hub – Administration</h1>
        <p class="subtitle">Sélectionnez une action de gestion, de réponse ou de statistiques.</p>
      <?php else: ?>
        <h1>Réclamation Hub – Mon Espace</h1>
        <p class="subtitle">Choisissez l’action que vous souhaitez effectuer sur vos réclamations.</p>
      <?php endif; ?>

      <div class="grid">
        <?php foreach ($cards as $card): ?>
          <article class="action-card">
            <div>
              <h2 class="action-title"><?php echo htmlspecialchars($card['title'], ENT_QUOTES, 'UTF-8'); ?></h2>
              <p class="action-desc"><?php echo htmlspecialchars($card['desc'], ENT_QUOTES, 'UTF-8'); ?></p>
            </div>
            <a class="action-link" href="<?php echo htmlspecialchars($card['href'], ENT_QUOTES, 'UTF-8'); ?>">
              <?php echo htmlspecialchars($card['cta'], ENT_QUOTES, 'UTF-8'); ?>
            </a>
          </article>
        <?php endforeach; ?>
      </div>
    </section>
  </main>
</body>
</html>