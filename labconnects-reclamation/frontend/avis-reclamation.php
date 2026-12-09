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

function validerEtFormaterNom(string $valeur): ?string
{
    $clean = trim(preg_replace('/\s+/u', ' ', $valeur));

    if (!preg_match("/^[\p{L}]+(?:[ '-][\p{L}]+)*$/u", $clean) || mb_strlen($clean, 'UTF-8') < 2 || mb_strlen($clean, 'UTF-8') > 150) {
        return null;
    }

    return mb_convert_case(mb_strtolower($clean, 'UTF-8'), MB_CASE_TITLE, 'UTF-8');
}

$currentUser = getActiveSessionUser($pdo);
$isUserMode = $currentUser !== null;
$feedback = null;
$selectedId = isset($_GET['id']) ? (int) $_GET['id'] : 0;

if ($isUserMode) {
    $resolvedList = filterUserReclamations(
        $controller->getResolvedReclamations($currentUser['nom'], $currentUser['prenom']),
        $currentUser
    );
} else {
    $resolvedList = $controller->getResolvedReclamations();
}

$allowedIds = array_map(static fn(array $r): int => (int) $r['id'], $resolvedList);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $selectedId = (int) ($_POST['reclamation_id'] ?? 0);
    $commentaire = trim($_POST['commentaire'] ?? '');

    if (!in_array($selectedId, $allowedIds, true)) {
        $feedback = [
            'ok' => false,
            'message' => 'Cette réclamation ne correspond pas à votre session active.',
        ];
    } elseif ($isUserMode) {
        $auteurNom = trim($currentUser['prenom'] . ' ' . $currentUser['nom']);
        $feedback = $controller->addAvis($selectedId, $auteurNom, $commentaire);
        if ($feedback['ok']) {
            $_POST = [];
        }
    } else {
        $auteurValide = validerEtFormaterNom($_POST['auteur_nom'] ?? '');
        if ($auteurValide === null) {
            $feedback = [
                'ok' => false,
                'message' => 'Le nom est invalide (lettres uniquement, sans chiffres ni symboles, 2 à 150 caractères).',
            ];
        } else {
            $feedback = $controller->addAvis($selectedId, $auteurValide, $commentaire);
            if ($feedback['ok']) {
                $_POST = [];
            }
        }
    }
}

if ($selectedId <= 0 && !empty($resolvedList)) {
    $selectedId = (int) $resolvedList[0]['id'];
}

$auteurInputVal = htmlspecialchars(
    $isUserMode ? ($currentUser['prenom'] . ' ' . $currentUser['nom']) : ($_POST['auteur_nom'] ?? ''),
    ENT_QUOTES,
    'UTF-8'
);
$commentaireVal = htmlspecialchars($_POST['commentaire'] ?? '', ENT_QUOTES, 'UTF-8');
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <title>Avis sur les réclamations – LabConnect</title>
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
      max-width: 820px;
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
      margin: 0 0 24px;
      font-size: 26px;
      color: var(--p);
    }
    h2 {
      margin: 30px 0 14px;
      font-size: 18px;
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
    .field {
      margin-bottom: 18px;
    }
    label {
      display: block;
      margin-bottom: 6px;
      font-size: 14px;
      font-weight: 500;
      color: var(--txt);
    }
    select,
    input[type="text"],
    textarea {
      width: 100%;
      padding: 11px 14px;
      border: 1px solid var(--line);
      border-radius: 8px;
      font-family: inherit;
      font-size: 14px;
      color: var(--txt);
      background: #ffffff;
    }
    input[readonly] {
      background: #f4f1f6;
      color: var(--mut);
    }
    textarea {
      min-height: 110px;
      resize: vertical;
    }
    select:focus,
    input:focus,
    textarea:focus {
      outline: 2px solid var(--p2);
      border-color: transparent;
    }
    .btn-submit {
      background: var(--p);
      color: #ffffff;
      border: none;
      padding: 11px 22px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-submit:hover {
      background: var(--p2);
    }
    .empty {
      padding: 18px;
      border-radius: 8px;
      background: #f9f7fb;
      border: 1px dashed var(--line);
      color: var(--mut);
      font-size: 14px;
    }
    .rec-card {
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 18px 20px;
      margin-bottom: 16px;
      background: #ffffff;
    }
    .rec-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      margin-bottom: 8px;
      flex-wrap: wrap;
    }
    .rec-title {
      font-weight: 600;
      color: var(--p);
      font-size: 15px;
    }
    .rec-date {
      font-size: 12px;
      color: var(--mut);
    }
    .rec-text {
      margin: 0 0 12px;
      font-size: 14px;
      line-height: 1.55;
      white-space: pre-wrap;
    }
    .avis-list {
      border-top: 1px solid var(--line);
      padding-top: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .avis-item {
      background: #f9f7fb;
      border-left: 3px solid var(--p);
      border-radius: 6px;
      padding: 10px 12px;
      font-size: 13px;
    }
    .avis-meta {
      font-weight: 600;
      color: var(--p);
      margin-bottom: 4px;
      font-size: 12px;
    }
    .avis-meta span {
      font-weight: 400;
      color: var(--mut);
      margin-left: 6px;
    }
    .avis-body {
      margin: 0;
      white-space: pre-wrap;
    }
    .no-avis {
      font-size: 13px;
      color: var(--mut);
      margin: 0;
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
      <h1>Donner un avis sur une réclamation</h1>

      <?php if ($feedback !== null): ?>
        <div class="feedback <?php echo $feedback['ok'] ? 'ok' : 'err'; ?>" role="status" aria-live="polite">
          <?php echo htmlspecialchars($feedback['message'], ENT_QUOTES, 'UTF-8'); ?>
        </div>
      <?php endif; ?>

      <?php if (empty($resolvedList)): ?>
        <div class="empty">
          <?php if ($isUserMode): ?>
            Aucune réclamation résolue ne correspond à cet utilisateur pour le moment.
          <?php else: ?>
            Aucune réclamation résolue n’est disponible pour recevoir un avis pour le moment.
          <?php endif; ?>
        </div>
      <?php else: ?>
        <form method="post" action="avis-reclamation.php">
          <div class="field">
            <label for="reclamation_id">Réclamation résolue</label>
            <select id="reclamation_id" name="reclamation_id" required>
              <?php foreach ($resolvedList as $rec): ?>
                <?php
                  $recId = (int) $rec['id'];
                  $excerpt = mb_substr($rec['texte'], 0, 70, 'UTF-8');
                  if (mb_strlen($rec['texte'], 'UTF-8') > 70) {
                      $excerpt .= '...';
                  }
                ?>
                <option value="<?php echo $recId; ?>" <?php echo $selectedId === $recId ? 'selected' : ''; ?>>
                  #<?php echo $recId; ?> — <?php echo htmlspecialchars($rec['prenom'] . ' ' . $rec['nom'] . ' : ' . $excerpt, ENT_QUOTES, 'UTF-8'); ?>
                </option>
              <?php endforeach; ?>
            </select>
          </div>

          <div class="field">
            <label for="auteur_nom">Votre nom</label>
            <input
              type="text"
              id="auteur_nom"
              name="auteur_nom"
              value="<?php echo $auteurInputVal; ?>"
              <?php if (!$isUserMode): ?>
                pattern="[A-Za-zÀ-ÖØ-öø-ÿ]+([ '-][A-Za-zÀ-ÖØ-öø-ÿ]+)*"
                minlength="2"
                maxlength="150"
                required
              <?php else: ?>
                readonly
              <?php endif; ?>
            >
          </div>

          <div class="field">
            <label for="commentaire">Votre avis / commentaire</label>
            <textarea id="commentaire" name="commentaire" required><?php echo $commentaireVal; ?></textarea>
          </div>

          <button type="submit" class="btn-submit">Publier l’avis</button>
        </form>

        <h2>Avis publiés sur les réclamations résolues</h2>

        <?php foreach ($resolvedList as $rec): ?>
          <article class="rec-card">
            <div class="rec-head">
              <div class="rec-title">#<?php echo (int) $rec['id']; ?> — <?php echo htmlspecialchars($rec['prenom'] . ' ' . $rec['nom'], ENT_QUOTES, 'UTF-8'); ?></div>
              <div class="rec-date"><?php echo htmlspecialchars($rec['date_creation'], ENT_QUOTES, 'UTF-8'); ?></div>
            </div>
            <p class="rec-text"><?php echo htmlspecialchars($rec['texte'], ENT_QUOTES, 'UTF-8'); ?></p>

            <div class="avis-list">
              <?php if (empty($rec['avis'])): ?>
                <p class="no-avis">Aucun avis publié pour cette réclamation.</p>
              <?php else: ?>
                <?php foreach ($rec['avis'] as $avis): ?>
                  <div class="avis-item">
                    <div class="avis-meta">
                      <?php echo htmlspecialchars($avis['auteur_nom'], ENT_QUOTES, 'UTF-8'); ?>
                      <span><?php echo htmlspecialchars($avis['date_avis'], ENT_QUOTES, 'UTF-8'); ?></span>
                    </div>
                    <p class="avis-body"><?php echo htmlspecialchars($avis['commentaire'], ENT_QUOTES, 'UTF-8'); ?></p>
                  </div>
                <?php endforeach; ?>
              <?php endif; ?>
            </div>
          </article>
        <?php endforeach; ?>
      <?php endif; ?>
    </section>
  </main>

  <?php if (!$isUserMode): ?>
  <script>
    var auteurInput = document.getElementById('auteur_nom');
    if (auteurInput) {
      auteurInput.addEventListener('input', function () {
        auteurInput.value = auteurInput.value.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ '-]/g, '');
      });

      auteurInput.addEventListener('blur', function () {
        auteurInput.value = auteurInput.value
          .trim()
          .replace(/\s+/g, ' ')
          .toLowerCase()
          .replace(/(^|[ '-])([a-zà-öø-ÿ])/g, function (_, sep, char) {
            return sep + char.toUpperCase();
          });
      });
    }
  </script>
  <?php endif; ?>
</body>
</html>